// Copia los datos de este PC (carpeta data/) a la base Upstash Redis.
//   npm run subir-datos                 no toca lo que ya exista en línea
//   npm run subir-datos -- --reemplazar  sustituye lo que haya en línea
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
if (!url || !token) {
  console.error("Faltan KV_REST_API_URL y KV_REST_API_TOKEN en .env.local. Cópialas desde Vercel (Storage).");
  process.exit(1);
}
const replace = process.argv.includes("--reemplazar");
const DIR = path.join(process.cwd(), "data");
// el modelo elegido es de cada equipo, y la cola de lecciones es temporal
const SKIP = /^(ai-provider|course-jobs\/.*)$/;

const files = (await readdir(DIR, { recursive: true }).catch(() => []))
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .filter((name) => !SKIP.test(name));
if (!files.length) {
  console.log("No hay datos que subir en la carpeta data.");
  process.exit(0);
}

let kept = 0;
for (const name of files) {
  const text = await readFile(path.join(DIR, `${name}.json`), "utf8");
  JSON.parse(text); // un archivo dañado se detecta aquí y no se sube
  const command = ["SET", `tubeiq:${name}`, gzipSync(text).toString("base64"), ...(replace ? [] : ["NX"])];
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    console.error(`✗ ${name}: ${json.error ?? res.status}`);
    process.exit(1);
  }
  if (json.result === "OK") console.log(`✓ ${name}`);
  else {
    kept++;
    console.log(`– ${name}: ya estaba en línea, no se ha tocado`);
  }
}
console.log(`\nListo. ${files.length - kept} subidos${kept ? `, ${kept} sin tocar` : ""}. Los archivos de tu PC siguen donde estaban.`);
