"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import type { CotizacionOperacion, Propuesta } from "@/lib/contrato/types";

type EstadoAprobacion = { cotizacion: CotizacionOperacion; propuesta: Propuesta };

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

async function cargarEstado(id: string) {
  const respuesta = await fetch(`/api/aprobaciones/${id}`, { cache: "no-store" });
  const datos = (await respuesta.json().catch(() => ({}))) as EstadoAprobacion & { error?: string };
  if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo cargar la aprobación.");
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
      setMensaje(error instanceof Error ? error.message : "No se pudo cargar la aprobación.");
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
      if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo completar la acción.");
      if (datos.cotizacion && estado) setEstado({ ...estado, cotizacion: datos.cotizacion });
      if (datos.recibo) setMensaje("Operación simulada ejecutada. El recibo quedó guardado en el historial.");
      else await refrescar();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo completar la acción.");
    } finally {
      setOcupado(false);
    }
  }

  if (!estado) {
    return <main className="mx-auto min-h-screen max-w-xl px-4 py-12 text-slate-700"><p>{mensaje}</p><Link className="mt-4 inline-block font-semibold text-emerald-700" href="/">Volver al inicio</Link></main>;
  }

  const { cotizacion, propuesta } = estado;
  const pendiente = cotizacion.estado === "pendiente";
  const confirmada = cotizacion.estado === "confirmada";
  const esBeloReal = cotizacion.origen === "belo";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4 py-8 sm:px-6">
      <section className="w-full rounded-3xl border border-slate-200 bg-white p-5 shadow-xl sm:p-7">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Confirmación de operación</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Revisa antes de aprobar</h1>
        <div className="mt-5 space-y-3 rounded-2xl bg-slate-100 p-4 text-sm">
          <p><span className="text-slate-500">Destino</span><br /><strong className="text-slate-950">{cotizacion.destino}</strong></p>
          <div className="grid grid-cols-2 gap-3"><p><span className="text-slate-500">Monto</span><br /><strong className="text-slate-950">{dinero(cotizacion.monto, cotizacion.moneda)}</strong></p><p><span className="text-slate-500">Comisión</span><br /><strong className="text-slate-950">{dinero(cotizacion.comision, cotizacion.moneda)}</strong></p></div>
          <p><span className="text-slate-500">Vence</span><br /><strong className="text-slate-950">{new Date(cotizacion.expiraEn).toLocaleString("es-EC")}</strong></p>
          <p><span className="text-slate-500">Motivo</span><br /><strong className="text-slate-950">{propuesta.motivo}</strong></p>
          <p><span className="text-slate-500">Estado</span><br /><strong className="capitalize text-slate-950">{cotizacion.estado}</strong></p>
        </div>

        {mensaje && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{mensaje}</p>}

        {pendiente && !esBeloReal && <div className="mt-5 grid gap-2 sm:grid-cols-2"><button className="min-h-11 rounded-xl border border-slate-300 font-semibold text-slate-800 disabled:opacity-50" disabled={ocupado} onClick={() => void enviar("rechazar")} type="button">Rechazar</button><button className="min-h-11 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-50" disabled={ocupado} onClick={() => void enviar("confirmar")} type="button">Confirmar simulación</button></div>}
        {pendiente && esBeloReal && <div className="mt-5 space-y-2"><button className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-50" disabled={ocupado} onClick={() => void enviar("confirmar")} type="button">Aprobar en Belo</button><p className="text-center text-xs text-slate-500">Después de pedir aprobación, confírmala en la app de Belo. Esta página consultará el estado.</p></div>}
        {confirmada && <button className="mt-5 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50" disabled={ocupado} onClick={() => void enviar("ejecutar")} type="button">Ejecutar simulación</button>}
        {cotizacion.estado !== "pendiente" && !confirmada && <p className="mt-5 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">Esta cotización terminó como {cotizacion.estado}. Revisa el historial para ver el recibo.</p>}

        <Link className="mt-5 inline-block text-sm font-semibold text-emerald-700" href="/control">Ver recibos</Link>
      </section>
    </main>
  );
}
