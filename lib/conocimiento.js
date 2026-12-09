// Saca de las propias páginas de la web lo que la IA puede contar.
// Así hay una sola fuente: lo que se cambia en la web lo sabe el chat sin tocar nada más.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

function texto(html) {
  return html
    .replace(/<a [^>]*href="mailto:([^"]+)"[^>]*>.*?<\/a>/gs, "$1")
    .replace(/<a [^>]*href="(?:\.\.)?\/?(docs\/[^"]+\.pdf)"[^>]*>(.*?)<\/a>/gs, "$2: /$1")
    .replace(/<svg.*?<\/svg>/gs, "")
    .replace(/<a [^>]*href="(https?:\/\/[^"]+)"[^>]*>(.*?)<\/a>/gs, "$2: $1")
    .replace(/<li>/g, "\n- ")
    .replace(/<\/p>\s*<p[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/g, (e) => ENTIDADES[e] ?? e)
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function preguntasFrecuentes() {
  // Las preguntas frecuentes van en la portada, en el módulo de info y dudas
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const temas = [];
  const grupos = html.split('<section class="faq__grupo"').slice(1);
  for (const grupo of grupos) {
    const titulo = texto((grupo.match(/<h2[^>]*>(.*?)<span class="faq__grupo-n"/s) || [])[1] || "");
    const filas = [];
    const patron = /<span class="pregunta__texto">(.*?)<\/span><span class="pregunta__mas".*?<div class="pregunta__respuesta">(.*?)<\/div>\s*<\/details>/gs;
    let m;
    while ((m = patron.exec(grupo))) {
      const pendiente = m[1].includes('class="estado"');
      const pregunta = texto(m[1].replace(/<span class="estado">.*?<\/span>/s, ""));
      filas.push(`P: ${pregunta}\nR: ${pendiente ? "Pendiente de confirmar por la organización." : texto(m[2])}`);
    }
    if (filas.length) temas.push(`## ${titulo}\n${filas.join("\n\n")}`);
  }
  return temas.join("\n\n");
}

function datosDeLaPortada() {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const anteriores = [...html.matchAll(/<span class="muro__nombre">(.*?)<\/span><span class="muro__ano">(.*?)<\/span>/g)]
    .map((m) => `${texto(m[1])} (${texto(m[2])})`);
  const instagram = (html.match(/href="(https:\/\/www\.instagram\.com\/[^"]+)"/) || [])[1] || "";
  return { anteriores, instagram };
}

export function conocimiento() {
  const { anteriores, instagram } = datosDeLaPortada();
  const datos = [
    "Nombre: FDF 2027.",
    "Fechas: 30 y 31 de julio de 2027.",
    "Lugar: Villalpardo (Cuenca).",
    "Entradas: salen a la venta el lunes 14 de diciembre de 2026 a las 19:00 h (hora peninsular), en la web oficial del festival, esta misma, en el apartado Entradas. Hasta entonces no se puede comprar. No hay otra dirección de compra: no des ninguna. Los precios todavía no están publicados: no des ningún precio ni lo calcules; se verán en la web cuando abra la venta.",
    "Cartel de 2027: todavía no hay ningún artista anunciado. Se irán anunciando más adelante.",
    `Artistas de ediciones anteriores: ${anteriores.join(", ") || "pendiente"}.`,
    "Correo de la organización: festivaldefiestas@gmail.com.",
    instagram ? `Instagram oficial: ${instagram}` : "",
  ].filter(Boolean).join("\n");
  return { datos, faq: preguntasFrecuentes() };
}
