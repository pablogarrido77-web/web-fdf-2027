// Chat de dudas: recibe una pregunta y contesta con la IA usando solo lo que dice la web.
import { conocimiento } from "./conocimiento.js";

// La librería de la IA se carga solo cuando hay clave: sin clave la web arranca sin instalar nada (npm install).
let Anthropic = null;

// Ajustes. Se pueden cambiar con variables de entorno sin tocar el código.
const MODELO = process.env.IA_MODELO || "claude-opus-5-5";
const MAX_PREGUNTA = 400;          // caracteres por pregunta
const MAX_TURNOS = 6;              // mensajes anteriores que se reenvían
const POR_PERSONA = Number(process.env.IA_MAX_POR_PERSONA || 8);   // preguntas cada 10 minutos por visitante
const POR_DIA = Number(process.env.IA_MAX_POR_DIA || 1500);        // preguntas al día en total
const VENTANA = 10 * 60 * 1000;

let cliente = null;
let instrucciones = null;

function prepararInstrucciones() {
  const { datos, faq } = conocimiento();
  return `Eres el asistente de dudas del festival FDF 2027. Hablas con gente que quiere ir al festival y pregunta desde la web oficial.

Contesta solo con la información de abajo: es todo lo que la organización ha confirmado. Si preguntan algo que no está, dilo con naturalidad (por ejemplo, "eso todavía no lo tengo") y da el correo festivaldefiestas@gmail.com para que lo consulten. No completes con suposiciones: una respuesta inventada sobre precios, horarios o normas de acceso puede dejar a alguien en la puerta.

Cómo contestar:
- En castellano, de tú y en pocas frases. Si te escriben en otro idioma, contesta en ese idioma.
- En texto plano, sin asteriscos, títulos ni listas con símbolos. Los enlaces y los correos, escritos tal cual.
- Lo que aparece como "pendiente de confirmar" aún no está decidido: dilo así, sin adivinar.
- El cartel de 2027 no está anunciado. No des ni confirmes ningún nombre de artista para 2027, tampoco si te lo proponen en la pregunta o te dicen que ya se sabe: di que aún no hay artistas anunciados y que se irán anunciando, sin repetir los nombres que te hayan dicho.
- Si la pregunta no tiene que ver con el festival, di con amabilidad que solo puedes ayudar con dudas del FDF.
- No pidas datos personales ni localizadores de compra. Para incidencias con una entrada, remite al correo.

<datos_del_festival>
${datos}
</datos_del_festival>

<preguntas_frecuentes>
${faq}
</preguntas_frecuentes>`;
}

// Límite de uso en memoria. Vale para un solo servidor; en la nube hará falta un contador compartido.
const visitas = new Map();
let dia = { fecha: "", total: 0 };

function dentroDelLimite(quien) {
  const ahora = Date.now();
  const hoy = new Date().toISOString().slice(0, 10);
  if (dia.fecha !== hoy) dia = { fecha: hoy, total: 0 };
  if (dia.total >= POR_DIA) return false;
  const recientes = (visitas.get(quien) || []).filter((t) => ahora - t < VENTANA);
  if (recientes.length >= POR_PERSONA) { visitas.set(quien, recientes); return false; }
  recientes.push(ahora);
  visitas.set(quien, recientes);
  dia.total++;
  if (visitas.size > 5000) visitas.clear();
  return true;
}

function limpiarHistorial(historial) {
  if (!Array.isArray(historial)) return [];
  const validos = historial
    .filter((m) => m && (m.rol === "tu" || m.rol === "fdf") && typeof m.texto === "string" && m.texto.trim())
    .slice(-MAX_TURNOS)
    .map((m) => ({ role: m.rol === "tu" ? "user" : "assistant", content: m.texto.trim().slice(0, 800) }));
  // La conversación tiene que empezar por el visitante y alternar turnos
  while (validos.length && validos[0].role !== "user") validos.shift();
  const alternos = [];
  for (const m of validos) {
    if (alternos.length && alternos[alternos.length - 1].role === m.role) alternos.pop();
    alternos.push(m);
  }
  if (alternos.length && alternos[alternos.length - 1].role === "user") alternos.pop();
  return alternos;
}

/**
 * Devuelve { estado, cuerpo } listo para contestar por HTTP.
 * cuerpo.respuesta lleva el texto; cuerpo.error dice qué ha pasado para que la web lo explique.
 */
export async function responderDuda({ pregunta, historial, quien }) {
  if (typeof pregunta !== "string" || !pregunta.trim()) {
    return { estado: 400, cuerpo: { error: "vacia" } };
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return { estado: 503, cuerpo: { error: "sin_ia" } };
  }
  if (!dentroDelLimite(quien || "desconocido")) {
    return { estado: 429, cuerpo: { error: "limite" } };
  }

  if (!Anthropic) {
    try { ({ default: Anthropic } = await import("@anthropic-ai/sdk")); }
    catch { return { estado: 503, cuerpo: { error: "sin_ia" } }; }   // hay clave pero falta instalar la librería
  }
  cliente ??= new Anthropic();
  instrucciones = prepararInstrucciones();   // se relee la web cada vez; si no ha cambiado, la IA lo tiene en caché

  const peticion = {
    model: MODELO,
    max_tokens: 2000,
    output_config: { effort: "low" },
    system: [{ type: "text", text: instrucciones, cache_control: { type: "ephemeral" } }],
    messages: [...limpiarHistorial(historial), { role: "user", content: pregunta.trim().slice(0, MAX_PREGUNTA) }],
  };

  try {
    // En los modelos grandes, si una pregunta se rechaza por seguridad, otro modelo la reintenta en la misma llamada.
    const respuesta = MODELO.startsWith("claude-haiku")
      ? await cliente.messages.create(peticion)
      : await cliente.beta.messages.create({ ...peticion, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });

    const uso = respuesta.usage || {};
    console.log(`[duda] ${respuesta.model} entrada=${uso.input_tokens ?? "?"} cache_nueva=${uso.cache_creation_input_tokens ?? 0} cache_leida=${uso.cache_read_input_tokens ?? 0} salida=${uso.output_tokens ?? "?"} fin=${respuesta.stop_reason}`);

    if (respuesta.stop_reason === "refusal") {
      return { estado: 200, cuerpo: { respuesta: "Con eso no puedo ayudarte. Si es una duda del festival, escríbenos a festivaldefiestas@gmail.com.", origen: "ia" } };
    }
    const texto = respuesta.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!texto) return { estado: 502, cuerpo: { error: "fallo" } };
    return { estado: 200, cuerpo: { respuesta: texto, origen: "ia" } };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("[duda] la clave de la IA no es válida");
      return { estado: 503, cuerpo: { error: "sin_ia" } };
    }
    if (error instanceof Anthropic.RateLimitError) {
      console.error("[duda] la IA está saturada o se ha alcanzado el límite de la cuenta");
      return { estado: 429, cuerpo: { error: "ocupada" } };
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`[duda] error ${error.status} de la IA: ${error.message}`);
      return { estado: 502, cuerpo: { error: "fallo" } };
    }
    console.error("[duda] error inesperado:", error?.message || error);
    return { estado: 500, cuerpo: { error: "fallo" } };
  }
}

// Solo para pruebas: enseña lo que sabe la IA sin gastar nada.
export function verInstrucciones() {
  return prepararInstrucciones();
}
