"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { BeloEstado } from "@/components/control/BeloEstado";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import type { Propuesta } from "@/lib/contrato/types";

type Resumen = { saldos: Array<{ moneda: string; disponible: number }>; gastoSemanal: number; suscripciones: number };

export function InicioControl({ propuesta, resumen }: { propuesta: Propuesta; resumen: Resumen }) {
  const [resumenActual, setResumenActual] = useState(resumen);
  const [mensaje, setMensaje] = useState("");
  const [respuesta, setRespuesta] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/resumen", { cache: "no-store" })
      .then(async (request) => {
        if (!request.ok) return null;
        return (await request.json()) as Resumen;
      })
      .then((datos) => datos && setResumenActual(datos))
      .catch(() => undefined);
  }, []);

  async function consultarChat(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mensaje.trim()) return;
    try {
      const request = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mensaje }),
      });
      const datos = (await request.json().catch(() => ({}))) as { respuesta?: string };
      setRespuesta(datos.respuesta ?? "La propuesta sigue esperando tu control antes de mover dinero.");
    } catch {
      setRespuesta("La propuesta sigue esperando tu control antes de mover dinero.");
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">Belo Permisos</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Tu dinero, con una decisión visible</h1>
        </div>
        <BeloEstado />
      </header>

      <nav aria-label="Navegación de la demo" className="mt-6 flex flex-wrap gap-2 text-sm font-semibold">
        <Link className="rounded-lg bg-slate-900 px-3 py-2 text-white" href="/">Inicio</Link>
        <Link className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800" href="/onboarding">Dilemas</Link>
        <Link className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800" href="/nucleo">Simulador</Link>
        <Link className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800" href="/control">Recibos</Link>
      </nav>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <section aria-labelledby="resumen-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-semibold text-emerald-700">Resumen</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950" id="resumen-title">Así está tu demo hoy</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {resumenActual.saldos.map((saldo) => <div className="rounded-xl bg-slate-100 p-3" key={saldo.moneda}><p className="text-xs text-slate-500">{saldo.moneda}</p><p className="mt-1 font-bold text-slate-950">{saldo.disponible}</p></div>)}
          </div>
          <p className="mt-4 text-sm text-slate-700">Gasto semanal: <strong>{resumenActual.gastoSemanal} USD</strong> · Suscripciones: <strong>{resumenActual.suscripciones} USD</strong></p>
        </section>

        <PropuestaCard propuestaInicial={propuesta} />
      </div>

      <section aria-labelledby="chat-title" className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <p className="text-sm font-semibold text-emerald-700">Analista</p>
        <h2 className="mt-1 text-xl font-bold text-slate-950" id="chat-title">Pregunta por tu operación</h2>
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={consultarChat}>
          <label className="sr-only" htmlFor="consulta">Consulta para el analista</label>
          <input className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-slate-900" id="consulta" onChange={(event) => setMensaje(event.target.value)} placeholder="¿Por qué necesito confirmar?" value={mensaje} />
          <button className="min-h-11 rounded-xl bg-slate-900 px-4 font-semibold text-white" type="submit">Preguntar</button>
        </form>
        {respuesta && <p className="mt-3 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{respuesta}</p>}
      </section>
    </main>
  );
}
