// Punto de entrada del chat de dudas en la nube (Vercel). En local lo usa servidor.js.
import { responderDuda } from "../lib/duda.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "metodo" });
  }
  const cuerpo = typeof req.body === "string" ? seguro(req.body) : req.body || {};
  const quien = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const { estado, cuerpo: salida } = await responderDuda({ pregunta: cuerpo.pregunta, historial: cuerpo.historial, quien });
  res.setHeader("Cache-Control", "no-store");
  return res.status(estado).json(salida);
}

function seguro(texto) {
  try { return JSON.parse(texto); } catch { return {}; }
}
