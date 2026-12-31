import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";

// Dónde se guardan los datos (cursos, calendario, competidores…):
//  - con una base Upstash Redis configurada, en línea: PC y web comparten datos;
//  - sin ella, en archivos JSON dentro de data/, en tu PC.
// Un dato que no existe es null; cualquier otro fallo es un error. Así un
// corte de conexión nunca se confunde con «vacío» y no se pisa lo guardado.

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const online = Boolean(url && token);

const DIR = path.join(process.cwd(), "data");
const PREFIX = "tubeiq:";
const zip = promisify(gzip);
const unzip = promisify(gunzip);

async function redis<T>(...command: (string | number)[]): Promise<T> {
  const res = await fetch(url!, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
  if (!res.ok || json.error) throw new Error(`La base de datos devolvió ${res.status}: ${json.error ?? "sin detalle"}`);
  return json.result as T;
}

function checkPlace() {
  if (!online && process.env.VERCEL) {
    throw new Error("Falta conectar la base de datos Upstash Redis en Vercel (KV_REST_API_URL y KV_REST_API_TOKEN).");
  }
}

const fileFor = (name: string) => path.join(DIR, `${name}.json`);

/** `name` es un nombre fijo del código, p. ej. "planner" o "course-packs/<uuid>". */
export async function readData<T>(name: string): Promise<T | null> {
  checkPlace();
  if (online) {
    const raw = await redis<string | null>("GET", PREFIX + name);
    return raw === null ? null : (JSON.parse((await unzip(Buffer.from(raw, "base64"))).toString("utf8")) as T);
  }
  try {
    return JSON.parse(await readFile(fileFor(name), "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function writeData(name: string, value: unknown): Promise<void> {
  checkPlace();
  if (online) {
    // comprimido: ocupa menos y cabe de sobra en el límite por petición (10 MB)
    await redis("SET", PREFIX + name, (await zip(JSON.stringify(value))).toString("base64"));
    return;
  }
  const file = fileFor(name);
  await mkdir(path.dirname(file), { recursive: true });
  // se escribe aparte y se cambia de golpe: un corte no deja el archivo a medias
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 1), "utf8");
  for (let i = 0; ; i++) {
    try {
      return await rename(tmp, file);
    } catch (err) {
      // en Windows falla si otro proceso lo está leyendo en ese instante
      if (i >= 5) {
        await rm(tmp, { force: true });
        throw err;
      }
      await sleep(40 * (i + 1));
    }
  }
}

export async function removeData(name: string): Promise<void> {
  checkPlace();
  if (online) await redis("DEL", PREFIX + name);
  else await rm(fileFor(name), { force: true });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Bloqueos ────────────────────────────────────────────────────────────

export interface Lock {
  extend(): Promise<void>;
  release(): Promise<void>;
}

const g = globalThis as typeof globalThis & {
  __tubeiqLocks?: Map<string, { owner: string; until: number }>;
  __tubeiqHits?: Map<string, { n: number; until: number }>;
  __tubeiqChains?: Map<string, Promise<unknown>>;
};
const locks = (g.__tubeiqLocks ??= new Map());
const hits = (g.__tubeiqHits ??= new Map());
const chains = (g.__tubeiqChains ??= new Map());

/** Reserva `name` durante `seconds`; null si ya lo tiene otro. */
export async function acquireLock(name: string, seconds: number): Promise<Lock | null> {
  checkPlace();
  const owner = crypto.randomUUID();
  if (online) {
    const key = `${PREFIX}lock:${name}`;
    if ((await redis<string | null>("SET", key, owner, "NX", "EX", seconds)) !== "OK") return null;
    // solo quien lo reservó puede alargarlo o soltarlo
    const mine = (action: string) =>
      redis("EVAL", `if redis.call('GET',KEYS[1])==ARGV[1] then return ${action} else return 0 end`, 1, key, owner, seconds);
    return {
      extend: async () => void (await mine("redis.call('EXPIRE',KEYS[1],ARGV[2])")),
      release: async () => void (await mine("redis.call('DEL',KEYS[1])")),
    };
  }
  const held = locks.get(name);
  if (held && held.until > Date.now()) return null;
  locks.set(name, { owner, until: Date.now() + seconds * 1000 });
  return {
    extend: async () => {
      const l = locks.get(name);
      if (l?.owner === owner) l.until = Date.now() + seconds * 1000;
    },
    release: async () => {
      if (locks.get(name)?.owner === owner) locks.delete(name);
    },
  };
}

/** Lee, cambia y guarda sin que otro cambio a la vez se pierda. */
export function updateData<T, R>(name: string, empty: () => T, fn: (value: T) => R): Promise<R> {
  const job = async () => {
    let lock: Lock | null = null;
    if (online) {
      for (let i = 0; !lock; i++) {
        lock = await acquireLock(`write:${name}`, 30);
        if (!lock && i >= 40) throw new Error(`Otro cambio está ocupando «${name}». Inténtalo de nuevo.`);
        if (!lock) await sleep(150);
      }
    }
    try {
      const value = (await readData<T>(name)) ?? empty();
      const result = fn(value);
      await writeData(name, value);
      return result;
    } finally {
      await lock?.release().catch(() => {});
    }
  };
  const next = (chains.get(name) ?? Promise.resolve()).then(job);
  chains.set(name, next.catch(() => {}));
  return next;
}

/** Cuenta usos en una ventana de tiempo (para frenar intentos de contraseña). */
export async function countHit(name: string, seconds: number): Promise<number> {
  if (online) {
    const key = `${PREFIX}hits:${name}`;
    const n = await redis<number>("INCR", key);
    if (n === 1) await redis("EXPIRE", key, seconds);
    return n;
  }
  const now = Date.now();
  const h = hits.get(name);
  const next = h && h.until > now ? { n: h.n + 1, until: h.until } : { n: 1, until: now + seconds * 1000 };
  hits.set(name, next);
  return next.n;
}
