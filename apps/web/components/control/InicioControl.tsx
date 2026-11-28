"use client";

import Link from "next/link";
import { ChevronRight, FileText, MessageCircle, SlidersHorizontal, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";

import { BeloEstado } from "@/components/control/BeloEstado";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import type { Propuesta } from "@/lib/contrato/types";

type Resumen = { saldos: Array<{ moneda: string; disponible: number }>; gastoSemanal: number; suscripciones: number };

function dinero(monto: number, moneda: string) {
  if (moneda === "USDC") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(monto)} USDC`;
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

function EnlaceInicio({ href, icono, titulo, bajada }: { href: string; icono: typeof FileText; titulo: string; bajada: string }) {
  return (
    <Link className="flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition hover:bg-violeta-50" href={href}>
      <IconoCirculo icono={icono} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-slate-900">{titulo}</span>
        <span className="block truncate text-[13px] text-slate-500">{bajada}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-violeta" />
    </Link>
  );
}

export function InicioControl({ propuesta, resumen }: { propuesta: Propuesta; resumen: Resumen }) {
  const [resumenActual, setResumenActual] = useState(resumen);
  const [mensaje, setMensaje] = useState("");
  const [respuesta, setRespuesta] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/resumen", { cache: "no-store" })
      .then(async (request) => request.ok ? (await request.json()) as Resumen : null)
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
    <Pantalla>
      <div className="flex items-start justify-between gap-3">
        <Titulo bajada="Tus permisos y operaciones, en un solo lugar." titulo="Hola, ¿qué querés revisar?" />
        <BeloEstado />
      </div>

      <section aria-labelledby="resumen-title" className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-3">
          <IconoCirculo icono={WalletCards} />
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900" id="resumen-title">Tu resumen</h2>
            <p className="text-[13px] text-slate-500">Así está la demo hoy.</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {resumenActual.saldos.slice(0, 2).map((saldo) => (
            <div className="rounded-xl bg-violeta-50 p-3" key={saldo.moneda}>
              <p className="text-[13px] text-slate-500">{saldo.moneda}</p>
              <p className="mt-1 text-[15px] font-bold tabular-nums text-slate-900">{dinero(saldo.disponible, saldo.moneda)}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13px] leading-5 text-slate-500">
          Semana: <span className="font-semibold tabular-nums text-slate-900">{dinero(resumenActual.gastoSemanal, "USD")}</span>
          {" · "}Suscripciones: <span className="font-semibold tabular-nums text-slate-900">{dinero(resumenActual.suscripciones, "USD")}</span>
        </p>
      </section>

      <section className="mt-5" aria-labelledby="propuesta-title">
        <h2 className="mb-2 text-[15px] font-semibold text-slate-900" id="propuesta-title">Para vos</h2>
        <PropuestaCard propuestaInicial={propuesta} />
      </section>

      <section className="mt-5 space-y-2" aria-label="Más opciones">
        <EnlaceInicio bajada="Reglas que cuidan tus movimientos" href="/onboarding" icono={SlidersHorizontal} titulo="Configurar permisos" />
        <EnlaceInicio bajada="Comprobá cómo actuarían tus reglas" href="/nucleo" icono={FileText} titulo="Probar una operación" />
        <EnlaceInicio bajada="Decisiones y comprobantes guardados" href="/control" icono={FileText} titulo="Ver recibos" />
      </section>

      <section aria-labelledby="chat-title" className="mt-5 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-3">
          <IconoCirculo icono={MessageCircle} />
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900" id="chat-title">Preguntale a tu analista</h2>
            <p className="text-[13px] text-slate-500">Te explica antes de decidir.</p>
          </div>
        </div>
        <form className="mt-4 flex items-center gap-2" onSubmit={consultarChat}>
          <label className="sr-only" htmlFor="consulta">Consulta para el analista</label>
          <input className="min-h-11 min-w-0 flex-1 rounded-full bg-slate-100 px-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-violeta/20" id="consulta" onChange={(event) => setMensaje(event.target.value)} placeholder="¿Por qué confirmo esto?" value={mensaje} />
          <button aria-label="Preguntar" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violeta text-white shadow-lg shadow-violeta/20 disabled:opacity-60" disabled={!mensaje.trim()} type="submit">
            <ChevronRight className="h-5 w-5" />
          </button>
        </form>
        {respuesta && <p className="mt-3 rounded-xl bg-violeta-50 p-3 text-[13px] leading-5 text-slate-700">{respuesta}</p>}
      </section>
    </Pantalla>
  );
}
