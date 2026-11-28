"use client";

import { useState } from "react";

import type { Decision, Propuesta, ResultadoEvaluacion } from "@/lib/contrato/types";

type EvaluacionRespuesta = { propuesta: Propuesta; resultado: ResultadoEvaluacion; decision: Decision };

function nombreRegla(id: string) {
  return id.replace(/^regla[-_]?/i, "").replaceAll("_", " ").replaceAll("-", " ");
}

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

async function cuerpoJson(response: Response) {
  const cuerpo = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(cuerpo.error ?? "No se pudo completar la acción.");
  return cuerpo;
}

export function PropuestaCard({ propuestaInicial }: { propuestaInicial: Propuesta }) {
  const [propuesta, setPropuesta] = useState(propuestaInicial);
  const [evaluacion, setEvaluacion] = useState<EvaluacionRespuesta | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function revisar() {
    setCargando(true);
    setMensaje(null);
    try {
      const datos = (await cuerpoJson(
        await fetch(`/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
      )) as EvaluacionRespuesta;
      setPropuesta(datos.propuesta);
      setEvaluacion(datos);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo revisar la propuesta.");
    } finally {
      setCargando(false);
    }
  }

  async function aprobar() {
    setCargando(true);
    setMensaje(null);
    try {
      let datos = evaluacion;
      if (!datos) {
        datos = (await cuerpoJson(
          await fetch(`/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
        )) as EvaluacionRespuesta;
        setPropuesta(datos.propuesta);
        setEvaluacion(datos);
      }
      if (datos.decision.decision === "bloquear") {
        setMensaje("La propuesta quedó bloqueada y su recibo ya está disponible.");
        return;
      }

      const inicio = (await cuerpoJson(
        await fetch(`/api/aprobaciones/${propuesta.id}/iniciar`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ aprobadoPor: "Persona demo" }),
        }),
      )) as { cotizacion: { approvalUrl: string } };
      window.location.assign(inicio.cotizacion.approvalUrl);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo iniciar la aprobación.");
    } finally {
      setCargando(false);
    }
  }

  const decision = evaluacion?.decision;

  return (
    <article className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Requiere control humano</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">{propuesta.tipo.replace("_", " ")}</h2>
        </div>
        <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-slate-800">{dinero(propuesta.monto, propuesta.moneda)}</span>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-slate-500">Destino</dt><dd className="font-medium text-slate-900">{propuesta.destino}</dd></div>
        <div><dt className="text-slate-500">Motivo</dt><dd className="font-medium text-slate-900">{propuesta.motivo}</dd></div>
      </dl>

      {decision && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-white p-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-950">Por qué pide confirmación</p>
          <p className="mt-1">{decision.explicacion}</p>
          <p className="mt-2 text-slate-600">
            Regla aplicada: {decision.reglasAplicadas.length ? decision.reglasAplicadas.map(nombreRegla).join(", ") : "sin regla adicional"}.
          </p>
        </div>
      )}

      {mensaje && <p className="mt-3 rounded-lg bg-white p-3 text-sm text-rose-700">{mensaje}</p>}

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 disabled:opacity-50" disabled={cargando} onClick={revisar} type="button">
          {cargando ? "Revisando…" : "Revisar"}
        </button>
        <button className="min-h-11 rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50" disabled={cargando} onClick={aprobar} type="button">
          Aprobar
        </button>
      </div>
    </article>
  );
}
