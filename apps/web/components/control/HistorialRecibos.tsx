"use client";

import { useEffect, useState } from "react";

import { mockRecibo } from "@/lib/contrato/mocks";
import type { Recibo } from "@/lib/contrato/types";

const clasesEstado: Record<Recibo["estado"], string> = {
  ejecutado: "bg-emerald-100 text-emerald-800",
  bloqueado: "bg-rose-100 text-rose-800",
  rechazado: "bg-amber-100 text-amber-800",
  expirado: "bg-slate-200 text-slate-700",
};

export function HistorialRecibos() {
  const [recibos, setRecibos] = useState<Recibo[]>([mockRecibo]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/recibos", { cache: "no-store" })
      .then(async (respuesta) => {
        const datos = (await respuesta.json()) as { recibos?: Recibo[]; error?: string };
        if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo cargar el historial.");
        setRecibos(datos.recibos ?? []);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No se pudo cargar el historial."));
  }, []);

  return (
    <section aria-labelledby="recibos-title" className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Auditoría de demo</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950" id="recibos-title">Historial de recibos</h1>
      {error && <p className="mt-4 rounded-xl bg-rose-50 p-4 text-rose-700">{error}</p>}
      <div className="mt-5 space-y-3">
        {recibos.map((recibo) => (
          <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={recibo.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${clasesEstado[recibo.estado]}`}>{recibo.estado}</span>
              <span className="font-semibold text-slate-900">{recibo.monto} {recibo.moneda}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-700">{recibo.texto}</p>
            <p className="mt-2 text-xs text-slate-500">{new Date(recibo.creadoEn).toLocaleString("es-EC")}</p>
          </article>
        ))}
        {!error && recibos.length === 0 && <p className="rounded-xl bg-slate-100 p-4 text-slate-600">Aún no hay recibos.</p>}
      </div>
    </section>
  );
}
