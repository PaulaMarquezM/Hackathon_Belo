"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, Landmark, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { BotonPrincipal, IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import { decisionCopy, nombreRegla } from "@/components/control/decisionCopy";
import { TimelineAprobacion } from "@/components/control/TimelineAprobacion";
import type { CotizacionOperacion, Decision, Propuesta } from "@/lib/contrato/types";

type EstadoAprobacion = { cotizacion: CotizacionOperacion; propuesta: Propuesta; decision: Decision | null };

function dinero(monto: number, moneda: string) {
  if (moneda === "USDC") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(monto)} USDC`;
  // Igual que en la app de Belo: la moneda adelante, sin el signo $ ambiguo.
  return `${moneda} ${monto.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
}

function textoEstado(estado: CotizacionOperacion["estado"]) {
  return ({ pendiente: "Esperando tu decisión", confirmada: "Confirmada", rechazada: "Rechazada", expirada: "Vencida", ejecutada: "Ejecutada" })[estado];
}

function claseEstado(estado: CotizacionOperacion["estado"]) {
  return ({
    pendiente: "bg-amber-50 text-amber-700",
    confirmada: "bg-menta-50 text-menta-800",
    rechazada: "bg-rose-50 text-rose-600",
    expirada: "bg-slate-100 text-slate-500",
    ejecutada: "bg-menta-50 text-menta-800",
  })[estado];
}

function segundosRestantes(expiraEn: string, ahora: number) {
  return Math.max(0, Math.ceil((new Date(expiraEn).getTime() - ahora) / 1_000));
}

function tiempoRestante(segundos: number) {
  const minutos = Math.floor(segundos / 60);
  return `${String(minutos).padStart(2, "0")}:${String(segundos % 60).padStart(2, "0")}`;
}

async function cargarEstado(id: string) {
  const respuesta = await fetch(`/api/aprobaciones/${id}`, { cache: "no-store" });
  const datos = (await respuesta.json().catch(() => ({}))) as EstadoAprobacion & { error?: string };
  if (!respuesta.ok) throw new Error(datos.error ?? "No pudimos cargar la aprobación.");
  return datos;
}

export function AprobacionTemporal({ cotizacionId }: { cotizacionId: string }) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoAprobacion | null>(null);
  const [mensaje, setMensaje] = useState("Cargando cotización…");
  const [ocupado, setOcupado] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  const refrescar = useCallback(async () => {
    try {
      const datos = await cargarEstado(cotizacionId);
      setEstado(datos);
      setMensaje("");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos cargar la aprobación.");
    }
  }, [cotizacionId]);

  useEffect(() => { void refrescar(); }, [refrescar]);

  useEffect(() => {
    if (estado?.cotizacion.origen !== "belo" || estado.cotizacion.estado !== "pendiente") return;
    const timer = window.setInterval(() => void refrescar(), 4_000);
    return () => window.clearInterval(timer);
  }, [estado?.cotizacion.estado, estado?.cotizacion.origen, refrescar]);

  const estaPendiente = estado?.cotizacion.estado === "pendiente";
  const restantes = estado ? segundosRestantes(estado.cotizacion.expiraEn, ahora) : 0;
  const vencidaPorTiempo = Boolean(estaPendiente && restantes === 0);

  useEffect(() => {
    if (!estaPendiente) return;
    const timer = window.setInterval(() => setAhora(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [estaPendiente]);

  useEffect(() => {
    if (vencidaPorTiempo) void refrescar();
  }, [refrescar, vencidaPorTiempo]);

  async function enviar(accion: "confirmar" | "rechazar" | "ejecutar") {
    setOcupado(true);
    setMensaje("");
    try {
      const ruta = accion === "ejecutar" ? "ejecutar" : "confirmar";
      const cuerpo = accion === "ejecutar"
        ? { aprobadoPor: "Vos" }
        : { accion, aprobadoPor: "Vos" };
      const respuesta = await fetch(`/api/aprobaciones/${cotizacionId}/${ruta}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { cotizacion?: CotizacionOperacion; recibo?: { id: string }; error?: string };
      if (!respuesta.ok) throw new Error(datos.error ?? "No pudimos completar la acción.");
      if (datos.cotizacion && estado) setEstado({ ...estado, cotizacion: datos.cotizacion });
      // La fuente de verdad del token sigue siendo Belo: se relee para ocultar el botón usado.
      await refrescar();
      // El aviso va después de releer, porque refrescar() limpia el mensaje.
      if (datos.recibo) setMensaje("Listo. Guardamos el recibo de esta operación.");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos completar la acción.");
    } finally {
      setOcupado(false);
    }
  }

  async function pedirNuevaCotizacion() {
    if (!estado) return;
    setOcupado(true);
    setMensaje("");
    try {
      // La lectura marca la cotización vencida en el servidor antes de reabrir
      // la propuesta. Nunca reutilizamos el token ni la cotización original.
      const actual = await cargarEstado(cotizacionId);
      setEstado(actual);
      if (actual.cotizacion.estado !== "expirada") {
        throw new Error("Esta cotización todavía sigue vigente.");
      }

      const evaluacion = await fetch(`/api/propuestas/${actual.propuesta.id}/evaluar`, { method: "POST" });
      const datosEvaluacion = (await evaluacion.json().catch(() => ({}))) as {
        decision?: { decision?: string };
        error?: string;
      };
      if (!evaluacion.ok) throw new Error(datosEvaluacion.error ?? "No pudimos revisar la propuesta.");
      if (datosEvaluacion.decision?.decision === "bloquear") {
        setMensaje("La propuesta quedó bloqueada al revisarla. Guardamos el recibo en tu historial.");
        return;
      }

      const inicio = await fetch(`/api/aprobaciones/${actual.propuesta.id}/iniciar`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aprobadoPor: "Vos" }),
      });
      const datosInicio = (await inicio.json().catch(() => ({}))) as {
        cotizacion?: { approvalUrl?: string };
        error?: string;
      };
      if (!inicio.ok || !datosInicio.cotizacion?.approvalUrl) {
        throw new Error(datosInicio.error ?? "No pudimos crear una nueva cotización.");
      }
      window.location.assign(datosInicio.cotizacion.approvalUrl);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos crear una nueva cotización.");
    } finally {
      setOcupado(false);
    }
  }

  if (!estado) {
    return (
      <Pantalla>
        <Titulo bajada="Esto puede tardar unos segundos." titulo="Estamos preparando tu operación" />
        <div className="rounded-2xl bg-white p-4 text-[15px] text-slate-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">{mensaje}</div>
        <Link className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-violeta" href="/panel">Volver al inicio</Link>
      </Pantalla>
    );
  }

  const { cotizacion, propuesta } = estado;
  const pendiente = cotizacion.estado === "pendiente";
  const confirmada = cotizacion.estado === "confirmada";
  const vencida = cotizacion.estado === "expirada" || vencidaPorTiempo;
  const esBeloReal = cotizacion.origen === "belo";
  // Ejecutada, rechazada o fallida: ya hay recibo y no queda nada por hacer acá.
  const terminada = !pendiente && !confirmada && !vencida;
  const IconoEstado = cotizacion.estado === "ejecutada" || confirmada ? CheckCircle2 : cotizacion.estado === "rechazada" ? XCircle : vencida ? Clock3 : Landmark;

  const pie = vencida ? (
    <BotonPrincipal disabled={ocupado} onClick={() => void pedirNuevaCotizacion()}>
      {ocupado ? "Preparando…" : "Pedir nueva cotización"}
    </BotonPrincipal>
  ) : pendiente ? (
    <div className="space-y-2">
      <BotonPrincipal disabled={ocupado} onClick={() => void enviar("confirmar")}>
        {ocupado ? "Preparando…" : esBeloReal ? "Aprobar en Belo" : "Confirmar operación"}
      </BotonPrincipal>
      {!esBeloReal && (
        <button className="flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold text-violeta active:bg-violeta-50 disabled:opacity-60 [@media(hover:hover)]:hover:bg-violeta-50" disabled={ocupado} onClick={() => void enviar("rechazar")} type="button">
          Rechazar operación
        </button>
      )}
    </div>
  ) : confirmada && !esBeloReal ? (
    <BotonPrincipal disabled={ocupado} onClick={() => void enviar("ejecutar")}>
      {ocupado ? "Ejecutando…" : "Ejecutar operación"}
    </BotonPrincipal>
  ) : terminada ? (
    <div className="space-y-2">
      <Link className="grid h-14 w-full place-items-center rounded-full bg-violeta font-semibold text-white" href="/control">Ver tu recibo</Link>
      <Link className="grid h-12 w-full place-items-center rounded-full text-[15px] font-semibold text-violeta" href="/panel">Volver al inicio</Link>
    </div>
  ) : undefined;

  return (
    <Pantalla onAtras={() => router.push("/panel")} pie={pie}>
      <Titulo bajada="Confirmá los datos antes de que se ejecute." titulo="Revisá tu operación" />
      <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="flex items-start gap-3">
          <IconoCirculo icono={IconoEstado} tono={cotizacion.estado === "rechazada" ? "rosa" : pendiente && !vencida ? "ambar" : "menta"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-slate-900">{cotizacion.destino}</p>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${claseEstado(vencida ? "expirada" : cotizacion.estado)}`}>{textoEstado(vencida ? "expirada" : cotizacion.estado)}</span>
            </div>
            <p className="mt-1 text-[13px] text-slate-500">{propuesta.motivo}</p>
          </div>
        </div>

        <dl className="mt-5 space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Monto</dt><dd className="text-[15px] font-bold tabular-nums text-slate-900">{dinero(cotizacion.monto, cotizacion.moneda)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Comisión</dt><dd className="font-semibold tabular-nums text-slate-900">{dinero(cotizacion.comision, cotizacion.moneda)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Vence</dt><dd className="text-right font-semibold text-slate-900">{new Date(cotizacion.expiraEn).toLocaleString("es-EC", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
          {pendiente && <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Quedan</dt><dd aria-live="polite" className={`font-bold tabular-nums ${vencida ? "text-rose-600" : "text-violeta"}`}>{tiempoRestante(restantes)}</dd></div>}
        </dl>
        <div className="mt-5">
          <TimelineAprobacion decision={estado.decision?.decision} estado={vencida ? "expirada" : cotizacion.estado} />
        </div>
      </section>

      {estado.decision && (
        <section aria-label="Motivo de la decisión" className="mt-4 rounded-2xl bg-amber-50 p-4 text-[13px] leading-5 text-slate-700">
          <p className="font-semibold text-slate-900">{decisionCopy[estado.decision.decision].etiqueta}</p>
          <p className="mt-1">{estado.decision.explicacion}</p>
          <p className="mt-2 text-slate-600">
            Reglas aplicadas: {estado.decision.reglasAplicadas.length ? estado.decision.reglasAplicadas.map(nombreRegla).join(", ") : "sin regla adicional"}.
          </p>
        </section>
      )}

      {mensaje && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[13px] leading-5 text-amber-700">{mensaje}</p>}

      {pendiente && esBeloReal && <p className="mt-4 text-center text-[13px] leading-5 text-slate-500">Al tocar aprobar, confirmala en Belo. Esta página se actualiza sola.</p>}
      {vencida && <p className="mt-4 rounded-xl bg-slate-100 p-3 text-[13px] leading-5 text-slate-600">La cotización venció. Pedí una nueva para volver a revisarla antes de confirmar.</p>}
      {confirmada && esBeloReal && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[13px] leading-5 text-amber-700">Belo termina la operación desde su app. Esta pantalla se actualiza sola.</p>}
      {terminada && <p className="mt-4 rounded-xl bg-slate-100 p-3 text-[13px] leading-5 text-slate-600">Esta cotización terminó como {textoEstado(cotizacion.estado).toLowerCase()}. El recibo quedó en tu historial.</p>}

    </Pantalla>
  );
}
