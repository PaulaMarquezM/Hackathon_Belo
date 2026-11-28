"use client";

import Link from "next/link";
import { CheckCircle2, Clock3, Landmark, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { BotonPrincipal, IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import type { CotizacionOperacion, Propuesta } from "@/lib/contrato/types";

type EstadoAprobacion = { cotizacion: CotizacionOperacion; propuesta: Propuesta };

function dinero(monto: number, moneda: string) {
  if (moneda === "USDC") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(monto)} USDC`;
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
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

async function cargarEstado(id: string) {
  const respuesta = await fetch(`/api/aprobaciones/${id}`, { cache: "no-store" });
  const datos = (await respuesta.json().catch(() => ({}))) as EstadoAprobacion & { error?: string };
  if (!respuesta.ok) throw new Error(datos.error ?? "No pudimos cargar la aprobación.");
  return datos;
}

export function AprobacionTemporal({ cotizacionId }: { cotizacionId: string }) {
  const [estado, setEstado] = useState<EstadoAprobacion | null>(null);
  const [mensaje, setMensaje] = useState("Cargando cotización…");
  const [ocupado, setOcupado] = useState(false);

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

  async function enviar(accion: "confirmar" | "rechazar" | "ejecutar") {
    setOcupado(true);
    setMensaje("");
    try {
      const ruta = accion === "ejecutar" ? "ejecutar" : "confirmar";
      const cuerpo = accion === "ejecutar"
        ? { aprobadoPor: "Persona demo" }
        : { accion, aprobadoPor: "Persona demo" };
      const respuesta = await fetch(`/api/aprobaciones/${cotizacionId}/${ruta}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { cotizacion?: CotizacionOperacion; recibo?: { id: string }; error?: string };
      if (!respuesta.ok) throw new Error(datos.error ?? "No pudimos completar la acción.");
      if (datos.cotizacion && estado) setEstado({ ...estado, cotizacion: datos.cotizacion });
      if (datos.recibo) setMensaje("Listo. Guardamos el recibo de esta operación.");
      else await refrescar();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos completar la acción.");
    } finally {
      setOcupado(false);
    }
  }

  if (!estado) {
    return (
      <Pantalla>
        <Titulo bajada="Esto puede tardar unos segundos." titulo="Estamos preparando tu operación" />
        <div className="rounded-2xl bg-white p-4 text-[15px] text-slate-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">{mensaje}</div>
        <Link className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-violeta" href="/">Volver al inicio</Link>
      </Pantalla>
    );
  }

  const { cotizacion, propuesta } = estado;
  const pendiente = cotizacion.estado === "pendiente";
  const confirmada = cotizacion.estado === "confirmada";
  const esBeloReal = cotizacion.origen === "belo";
  const IconoEstado = cotizacion.estado === "ejecutada" || confirmada ? CheckCircle2 : cotizacion.estado === "rechazada" ? XCircle : cotizacion.estado === "expirada" ? Clock3 : Landmark;

  const pie = pendiente ? (
    <BotonPrincipal disabled={ocupado} onClick={() => void enviar("confirmar")}>
      {ocupado ? "Preparando…" : esBeloReal ? "Aprobar en Belo" : "Confirmar operación"}
    </BotonPrincipal>
  ) : confirmada ? (
    <BotonPrincipal disabled={ocupado} onClick={() => void enviar("ejecutar")}>
      {ocupado ? "Ejecutando…" : "Ejecutar operación"}
    </BotonPrincipal>
  ) : undefined;

  return (
    <Pantalla pie={pie}>
      <Titulo bajada="Confirmá los datos antes de que se ejecute." titulo="Revisá tu operación" />
      <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="flex items-start gap-3">
          <IconoCirculo icono={IconoEstado} tono={cotizacion.estado === "rechazada" ? "rosa" : cotizacion.estado === "pendiente" ? "ambar" : "menta"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-slate-900">{cotizacion.destino}</p>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${claseEstado(cotizacion.estado)}`}>{textoEstado(cotizacion.estado)}</span>
            </div>
            <p className="mt-1 text-[13px] text-slate-500">{esBeloReal ? "Belo real" : "Simulado"} · {propuesta.motivo}</p>
          </div>
        </div>

        <dl className="mt-5 space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Monto</dt><dd className="text-[15px] font-bold tabular-nums text-slate-900">{dinero(cotizacion.monto, cotizacion.moneda)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Comisión</dt><dd className="font-semibold tabular-nums text-slate-900">{dinero(cotizacion.comision, cotizacion.moneda)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-slate-500">Vence</dt><dd className="text-right font-semibold text-slate-900">{new Date(cotizacion.expiraEn).toLocaleString("es-EC", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
        </dl>
      </section>

      {mensaje && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[13px] leading-5 text-amber-700">{mensaje}</p>}

      {pendiente && !esBeloReal && (
        <button className="mt-4 flex min-h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-violeta disabled:opacity-60" disabled={ocupado} onClick={() => void enviar("rechazar")} type="button">
          Rechazar operación
        </button>
      )}
      {pendiente && esBeloReal && <p className="mt-4 text-center text-[13px] leading-5 text-slate-500">Al tocar aprobar, confirmala en Belo. Esta página se actualiza sola.</p>}
      {cotizacion.estado !== "pendiente" && !confirmada && <p className="mt-4 rounded-xl bg-slate-100 p-3 text-[13px] leading-5 text-slate-600">Esta cotización terminó como {textoEstado(cotizacion.estado).toLowerCase()}. El recibo quedó en tu historial.</p>}

      <Link className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-violeta" href="/control">Ver recibos</Link>
    </Pantalla>
  );
}
