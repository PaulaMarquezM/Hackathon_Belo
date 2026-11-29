"use client";

import { ArrowLeftRight, Check, ChevronDown, CircleHelp, Hand, RotateCcw } from "lucide-react";
import { ExplicacionConsejo } from "@/components/operaciones/ConsejoAgentes";
import { useState } from "react";

import { BotonPrincipal, IconoCirculo } from "@/components/onboarding/ui";
import { decisionCopy, nombreRegla } from "@/components/control/decisionCopy";
import { TimelineAprobacion } from "@/components/control/TimelineAprobacion";
import type { Decision, Propuesta, ResultadoEvaluacion } from "@/lib/contrato/types";

type EvaluacionRespuesta = { propuesta: Propuesta; resultado: ResultadoEvaluacion; decision: Decision };

/** Igual que en la app de Belo: la moneda adelante, sin el signo $ ambiguo. */
function dinero(monto: number, moneda: string) {
  return `${moneda} ${monto.toLocaleString("es-AR", { minimumFractionDigits: Number.isInteger(monto) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

const tonoDecision = {
  permitir: { caja: "bg-menta-50", icono: Check, color: "text-menta-800" },
  preguntar: { caja: "bg-amber-50", icono: CircleHelp, color: "text-amber-700" },
  bloquear: { caja: "bg-rose-50", icono: Hand, color: "text-rose-600" },
} as const;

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

export function PropuestaCard({
  propuestaInicial,
  decisionInicial,
  onNuevaPropuestaDemo,
}: {
  propuestaInicial: Propuesta;
  decisionInicial: Decision | null;
  onNuevaPropuestaDemo?: () => void;
}) {
  const [propuesta, setPropuesta] = useState(propuestaInicial);
  const [evaluacion, setEvaluacion] = useState<EvaluacionRespuesta | null>(
    decisionInicial
      ? {
          propuesta: propuestaInicial,
          resultado: {
            decision: decisionInicial.decision,
            reglasAplicadas: decisionInicial.reglasAplicadas,
            explicacion: decisionInicial.explicacion,
            evaluadoEn: decisionInicial.creadaEn,
          },
          decision: decisionInicial,
        }
      : null,
  );
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [accion, setAccion] = useState<null | "revisar" | "aprobar">(null);
  const cargando = accion !== null;
  const conCotizacion = propuesta.estado === "cotizada" || propuesta.estado === "aprobada_externamente";
  const [abierto, setAbierto] = useState(false);

  async function revisar() {
    if (cargando) return;
    setAccion("revisar");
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
      setAccion(null);
    }
  }

  async function aprobar() {
    if (cargando) return;
    setAccion("aprobar");
    setMensaje(null);
    try {
      let datos = evaluacion;
      if (!datos && !conCotizacion) {
        datos = (await cuerpoJson(
          await fetch(`/api/propuestas/${propuesta.id}/evaluar`, { method: "POST" }),
        )) as EvaluacionRespuesta;
        setPropuesta(datos.propuesta);
        setEvaluacion(datos);
      }
      if (datos?.decision.decision === "bloquear") {
        setMensaje("Esta propuesta quedó bloqueada. Ya podés ver el recibo en el historial.");
        return;
      }

      const inicio = (await cuerpoJson(
        await fetch(`/api/aprobaciones/${propuesta.id}/iniciar`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ aprobadoPor: "Vos" }),
        }),
      )) as { cotizacion: { approvalUrl: string } };
      window.location.assign(inicio.cotizacion.approvalUrl);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos iniciar la aprobación.");
    } finally {
      setAccion(null);
    }
  }

  async function pedirNuevaCotizacion() {
    if (cargando) return;
    setAccion("aprobar");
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
          body: JSON.stringify({ aprobadoPor: "Vos" }),
        }),
      )) as { cotizacion: { approvalUrl: string } };
      window.location.assign(inicio.cotizacion.approvalUrl);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos crear una nueva cotización.");
    } finally {
      setAccion(null);
    }
  }

  const decision = evaluacion?.decision;
  const requiereRevision = decision?.decision !== "permitir";
  const expirada = propuesta.estado === "expirada";
  const estadoTimeline = expirada
    ? "expirada"
    : propuesta.estado === "ejecutada"
      ? "ejecutada"
      : propuesta.estado === "rechazada"
        ? "rechazada"
        : propuesta.estado === "bloqueada" || decision?.decision === "bloquear"
          ? "bloqueada"
          : "evaluada";
  const terminal = ["ejecutada", "rechazada", "bloqueada", "cancelada"].includes(propuesta.estado);
  const estadoVisible: Record<Propuesta["estado"], { texto: string; clase: string }> = {
    borrador: { texto: "Borrador", clase: "bg-slate-100 text-slate-500" },
    pendiente_evaluacion: { texto: "Pendiente", clase: "bg-amber-50 text-amber-700" },
    bloqueada: { texto: "No pago", clase: "bg-rose-50 text-rose-600" },
    requiere_revision: { texto: "Te pregunto", clase: "bg-amber-50 text-amber-700" },
    apta_para_cotizar: { texto: "Pago directo", clase: "bg-menta-50 text-menta-800" },
    cotizada: { texto: "Esperando tu OK", clase: "bg-amber-50 text-amber-700" },
    aprobada_externamente: { texto: "Confirmada", clase: "bg-menta-50 text-menta-800" },
    rechazada: { texto: "Rechazada", clase: "bg-rose-50 text-rose-600" },
    expirada: { texto: "Expirada", clase: "bg-slate-100 text-slate-500" },
    ejecutada: { texto: "Pagada", clase: "bg-menta-50 text-menta-800" },
    cancelada: { texto: "Cancelada", clase: "bg-slate-100 text-slate-500" },
  };
  const titulo = propuesta.tipo === "conversion" || propuesta.tipo === "inversion"
    ? `${etiquetaTipo[propuesta.tipo]} a ${propuesta.destino}`
    : `${etiquetaTipo[propuesta.tipo]} · ${propuesta.destino}`;
  const etiquetaDecision = decision ? decisionCopy[decision.decision] : null;

  const chip = terminal || expirada
    ? estadoVisible[propuesta.estado]
    : etiquetaDecision
      ? { texto: etiquetaDecision.etiqueta, clase: etiquetaDecision.clase }
      : estadoVisible[propuesta.estado];
  const tono = decision ? tonoDecision[decision.decision] : null;
  const IconoTono = tono?.icono;

  return (
    <article className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
      <div className="flex items-start gap-3">
        <IconoCirculo icono={ArrowLeftRight} tono="violeta" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[15px] font-semibold leading-snug text-slate-900">{titulo}</p>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${chip.clase}`}>{chip.texto}</span>
          </div>
          <p className="mt-1 text-[28px] font-bold leading-tight tabular-nums text-slate-900">{dinero(propuesta.monto, propuesta.moneda)}</p>
        </div>
      </div>

      {decision && tono && IconoTono && (
        <div className={`mt-4 flex gap-2.5 rounded-xl p-3 ${tono.caja}`}>
          <IconoTono aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${tono.color}`} />
          <p className="text-sm leading-5 text-slate-800">{decision.explicacion}</p>
        </div>
      )}
      {!decision && <p className="mt-3 text-sm leading-5 text-slate-500">{propuesta.motivo}</p>}
      <ExplicacionConsejo propuestaId={propuesta.id} />

      {mensaje && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm leading-5 text-rose-600">{mensaje}</p>}

      {abierto && (
        <div id={`detalle-${propuesta.id}`} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          {(decision || expirada || terminal) && <TimelineAprobacion decision={decision?.decision} estado={estadoTimeline} />}
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-medium text-slate-500">Por qué te la propongo</dt>
              <dd className="mt-0.5 leading-5 text-slate-800">{propuesta.motivo}</dd>
            </div>
            {decision && (
              <div>
                <dt className="text-xs font-medium text-slate-500">{decision.reglasAplicadas.length > 1 ? "Reglas que se aplicaron" : "Regla que se aplicó"}</dt>
                <dd className="mt-0.5 leading-5 text-slate-800">{decision.reglasAplicadas.length ? decision.reglasAplicadas.map(nombreRegla).join(", ") : "Ninguna"}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3">
        {!terminal && (
          <BotonPrincipal disabled={accion === "aprobar"} onClick={() => void (expirada ? pedirNuevaCotizacion() : aprobar())}>
            {accion === "aprobar" ? "Preparando…" : expirada ? "Pedir nueva cotización" : conCotizacion ? "Continuar aprobación" : "Aprobar"}
          </BotonPrincipal>
        )}
        {decision || expirada || terminal ? (
          // Solo muestra u oculta información: no evalúa ni aprueba nada.
          <button
            aria-controls={`detalle-${propuesta.id}`}
            aria-expanded={abierto}
            className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-violeta transition-opacity active:opacity-60 [@media(hover:hover)]:hover:bg-violeta-50"
            onClick={() => setAbierto((valor) => !valor)}
            type="button"
          >
            {abierto ? "Ocultar detalle" : "Ver detalle"}
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
          </button>
        ) : (
          <button
            className="flex min-h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-violeta transition-opacity active:opacity-60 [@media(hover:hover)]:hover:bg-violeta-50 disabled:opacity-50"
            disabled={accion === "revisar"}
            onClick={() => void revisar()}
            type="button"
          >
            {accion === "revisar" ? "Revisando…" : "Revisar con mis reglas"}
          </button>
        )}
        {terminal && onNuevaPropuestaDemo && (
          <button className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-violeta transition-opacity active:opacity-60 [@media(hover:hover)]:hover:bg-violeta-50" onClick={onNuevaPropuestaDemo} type="button">
            <RotateCcw className="h-4 w-4" />
            Probar otra propuesta
          </button>
        )}
      </div>
    </article>
  );
}
