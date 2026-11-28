"use client";

import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { useState } from "react";

import { BotonPrincipal, IconoCirculo } from "@/components/onboarding/ui";
import { TimelineAprobacion } from "@/components/control/TimelineAprobacion";
import type { Decision, Propuesta, ResultadoEvaluacion } from "@/lib/contrato/types";

type EvaluacionRespuesta = { propuesta: Propuesta; resultado: ResultadoEvaluacion; decision: Decision };

function nombreRegla(id: string) {
  return id.replace(/^regla[-_]?/i, "").replaceAll("_", " ").replaceAll("-", " ");
}

function dinero(monto: number, moneda: string) {
  if (moneda === "USDC") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(monto)} USDC`;
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

const etiquetaTipo: Record<Propuesta["tipo"], string> = {
  pago: "Pago",
  transferencia: "Transferencia",
  conversion: "Conversión",
  inversion: "Ahorro",
  congelar_tarjeta: "Congelar tarjeta",
};

async function cuerpoJson(response: Response) {
  const cuerpo = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(cuerpo.error ?? "No pudimos completar la acción.");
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
      setMensaje(error instanceof Error ? error.message : "No pudimos revisar la propuesta.");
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
        setMensaje("Esta propuesta quedó bloqueada. Ya podés ver el recibo en el historial.");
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
      setMensaje(error instanceof Error ? error.message : "No pudimos iniciar la aprobación.");
    } finally {
      setCargando(false);
    }
  }

  async function pedirNuevaCotizacion() {
    setCargando(true);
    setMensaje(null);
    try {
      const datos = (await cuerpoJson(
        await fetch(`/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
      )) as EvaluacionRespuesta;
      setPropuesta(datos.propuesta);
      setEvaluacion(datos);
      if (datos.decision.decision === "bloquear") {
        setMensaje("La propuesta quedó bloqueada al revisarla. Ya podés ver el recibo en el historial.");
        return;
      }

      const inicio = (await cuerpoJson(
        await fetch(`/api/aprobaciones/${datos.propuesta.id}/iniciar`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ aprobadoPor: "Persona demo" }),
        }),
      )) as { cotizacion: { approvalUrl: string } };
      window.location.assign(inicio.cotizacion.approvalUrl);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos crear una nueva cotización.");
    } finally {
      setCargando(false);
    }
  }

  const decision = evaluacion?.decision;
  const requiereRevision = decision?.decision !== "permitir";
  const expirada = propuesta.estado === "expirada";
  const estadoTimeline = expirada ? "expirada" : decision?.decision === "bloquear" ? "bloqueada" : "evaluada";

  return (
    <article className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
      <div className="flex items-start gap-3">
        <IconoCirculo icono={ArrowLeftRight} tono="ambar" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-semibold text-slate-900">{expirada ? "Cotización vencida" : requiereRevision ? "Necesita tu revisión" : "Listo para confirmar"}</p>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${expirada ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-700"}`}>{expirada ? "Expirada" : decision ? "Revisado" : "Pendiente"}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-violeta-50 px-2 py-0.5 text-[11px] font-semibold text-violeta">{etiquetaTipo[propuesta.tipo]}</span>
            <p className="min-w-0 truncate text-[13px] text-slate-500">{propuesta.destino}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-slate-500">Monto a mover</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">{dinero(propuesta.monto, propuesta.moneda)}</p>
        </div>
        <p className="max-w-[11rem] text-right text-[13px] leading-5 text-slate-500">{propuesta.motivo}</p>
      </div>

      {decision && (
        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-[13px] leading-5 text-slate-700">
          <p className="font-semibold text-slate-900">{decision.explicacion}</p>
          <p className="mt-1 text-slate-500">
            Regla aplicada: {decision.reglasAplicadas.length ? decision.reglasAplicadas.map(nombreRegla).join(", ") : "sin regla adicional"}.
          </p>
        </div>
      )}

      {(decision || expirada) && <TimelineAprobacion estado={estadoTimeline} />}

      {mensaje && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-600">{mensaje}</p>}

      <div className="mt-4 space-y-2">
        <BotonPrincipal disabled={cargando} onClick={() => void (expirada ? pedirNuevaCotizacion() : aprobar())}>
          {cargando ? "Preparando…" : expirada ? "Pedir nueva cotización" : "Aprobar"}
        </BotonPrincipal>
        <button className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-violeta disabled:opacity-60" disabled={cargando} onClick={() => void revisar()} type="button">
          {cargando ? "Revisando…" : decision || expirada ? "Actualizar revisión" : "Revisar detalle"}
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}
