// Servidor local de la web FDF: sirve la carpeta public y atiende el chat de dudas.
// Se arranca con "node servidor.js" (o "npm run dev"). Puerto fijo del proyecto: 4310.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const publico = path.join(aqui, "public");
const PUERTO = Number(process.env.PORT || 4310);

// Lee el .env sin dependencias. Las claves nunca salen de este proceso.
const rutaEnv = path.join(aqui, ".env");
if (fs.existsSync(rutaEnv)) {
  for (const linea of fs.readFileSync(rutaEnv, "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !linea.trim().startsWith("#") && m[2] && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const { default: duda } = await import("./api/duda.js");

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".mp4": "video/mp4", ".pdf": "application/pdf", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

function leerCuerpo(req, maximo = 8000) {
  return new Promise((resolver, rechazar) => {
    let datos = "";
    req.on("data", (trozo) => {
      datos += trozo;
      if (datos.length > maximo) { rechazar(new Error("demasiado largo")); req.destroy(); }
    });
    req.on("end", () => resolver(datos));
    req.on("error", rechazar);
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  // Chat de dudas
  if (url.pathname === "/api/duda") {
    res.status = (codigo) => { res.statusCode = codigo; return res; };
    res.json = (objeto) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(objeto)); };
    try {
      req.body = req.method === "POST" ? await leerCuerpo(req) : "";
      await duda(req, res);
    } catch {
      res.status(400).json({ error: "fallo" });
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405); return res.end();
  }

  // Archivos de la web: nunca fuera de public ni archivos ocultos
  let ruta;
  try { ruta = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (ruta.split("/").some((parte) => parte.startsWith("."))) { res.writeHead(404); return res.end("No encontrado"); }
  let archivo = path.join(publico, path.normalize(ruta));
  if (!archivo.startsWith(publico)) { res.writeHead(404); return res.end("No encontrado"); }

  fs.stat(archivo, (error, info) => {
    if (!error && info.isDirectory()) {
      if (!ruta.endsWith("/")) { res.writeHead(301, { Location: ruta + "/" + url.search }); return res.end(); }
      archivo = path.join(archivo, "index.html");
      try { info = fs.statSync(archivo); } catch { error = true; }
    }
    if (error || !info.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("No encontrado");
    }
    const cabeceras = {
      "Content-Type": TIPOS[path.extname(archivo).toLowerCase()] || "application/octet-stream",
      "Last-Modified": info.mtime.toUTCString(),
      "Cache-Control": "no-cache",
      "Accept-Ranges": "bytes",
    };

    // Peticiones por trozos: Safari y el iPhone no reproducen un vídeo si el servidor no las atiende
    const trozo = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (trozo && (trozo[1] || trozo[2])) {
      let desde = trozo[1] ? Number(trozo[1]) : Math.max(info.size - Number(trozo[2]), 0);
      let hasta = trozo[1] && trozo[2] ? Math.min(Number(trozo[2]), info.size - 1) : info.size - 1;
      if (desde > hasta || desde >= info.size) {
        res.writeHead(416, { "Content-Range": `bytes */${info.size}` });
        return res.end();
      }
      res.writeHead(206, { ...cabeceras, "Content-Range": `bytes ${desde}-${hasta}/${info.size}`, "Content-Length": hasta - desde + 1 });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(archivo, { start: desde, end: hasta }).pipe(res);
    }

    res.writeHead(200, { ...cabeceras, "Content-Length": info.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(archivo).pipe(res);
  });
});

servidor.listen(PUERTO, "0.0.0.0", () => {
  console.log(`Web FDF en http://localhost:${PUERTO}  (chat de dudas: ${process.env.ANTHROPIC_API_KEY ? "con IA" : "sin clave, solo preguntas frecuentes"})`);
});
