"use client";

import { use, useState } from "react";

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = use(searchParams);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enter(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudo entrar");
      // solo se vuelve a páginas de TubeIQ
      const next = new URL(typeof sp.next === "string" ? sp.next : "/", window.location.origin);
      window.location.assign(next.origin === window.location.origin ? next.href : "/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-sm flex-col justify-center">
      <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">TubeIQ</h1>
      <form onSubmit={enter} className="mt-6">
        <label htmlFor="password" className="text-sm text-ink-300">Contraseña</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={error ? "login-error" : undefined}
          className="mt-2 w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-3 text-white"
        />
        <button disabled={busy || !password} className="mt-4 w-full rounded-lg bg-brand-600 px-4 py-3 font-medium text-white hover:bg-brand-500 disabled:opacity-50">
          {busy ? "Entrando…" : "Entrar"}
        </button>
        {error && <p id="login-error" role="alert" className="mt-4 text-sm text-rose-400">{error}</p>}
      </form>
    </div>
  );
}
