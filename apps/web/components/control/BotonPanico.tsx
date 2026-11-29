"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

type EstadoPausa = { pausado: boolean; desde: string | null };

async function pedirPausa(pausado?: boolean): Promise<EstadoPausa> {
  const respuesta = await fetch("/api/agente/pausa", {
    method: pausado === undefined ? "GET" : "POST",
    headers: pausado === undefined ? undefined : { "content-type": "application/json" },
    body: pausado === undefined ? undefined : JSON.stringify({ pausado }),
    cache: "no-store",
  });
  if (!respuesta.ok) {
    const datos = (await respuesta.json().catch(() => ({}))) as { error?: string };
    throw new Error(datos.error ?? "No pudimos cambiar la pausa.");
  }
  return (await respuesta.json()) as EstadoPausa;
}

const hora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const tarjeta = "rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]";

/**
 * Botón de pánico. Vive en Configuración. Pausar es un solo toque, sin confirmación;
 * reactivar pide confirmación porque vuelve a dejar que el agente proponga pagos.
 * Con `soloSiPausado` solo muestra el aviso cuando está pausado (Inicio y Propuestas).
 * Sin `pausado` inicial, lee el estado al montarse.
 */
export function BotonPanico(props: { pausado?: boolean; desde?: string | null; soloSiPausado?: boolean }) {
  const [estado, setEstado] = useState<EstadoPausa | null>(
    props.pausado === undefined ? null : { pausado: props.pausado, desde: props.desde ?? null },
  );
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (props.pausado !== undefined) setEstado({ pausado: props.pausado, desde: props.desde ?? null });
    else pedirPausa().then(setEstado).catch(() => setEstado({ pausado: false, desde: null }));
  }, [props.pausado, props.desde]);

  async function enviar(nuevo: boolean) {
    setOcupado(true);
    setError(null);
    try {
      setEstado(await pedirPausa(nuevo));
      setConfirmando(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cambiar la pausa.");
    } finally {
      setOcupado(false);
    }
  }

  if (!estado) return null;
  const aviso = error && <p role="alert" className="mt-2 text-[13px] text-rose-600">{error}</p>;

  if (!estado.pausado) {
    if (props.soloSiPausado) return null;
    return (
      <div>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void enviar(true)}
          className={`${tarjeta} flex min-h-16 w-full items-center gap-3 text-left active:bg-slate-50 disabled:opacity-60 [@media(hover:hover)]:hover:bg-slate-50`}
        >
          <Pause className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-slate-900">{ocupado ? "Pausando…" : "Pausar a mi agente"}</span>
            <span className="block text-[13px] text-slate-500">Si algo no te cierra, un toque y no se mueve plata.</span>
          </span>
        </button>
        {aviso}
      </div>
    );
  }

  return (
    <section role="status" aria-live="polite" className={`${tarjeta} ${props.soloSiPausado ? "mb-5" : ""} bg-slate-100 shadow-none`}>
      <div className="flex items-start gap-3">
        <Pause className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-slate-900">Tu agente está pausado</p>
          <p className="mt-0.5 text-[13px] leading-5 text-slate-600">
            {estado.desde ? `Desde las ${hora.format(new Date(estado.desde))} h. ` : ""}No muevo plata: cualquier propuesta queda en No pago hasta que lo reactives.
          </p>
        </div>
      </div>
      {confirmando ? (
        <div className="mt-3">
          <p className="text-[13px] text-slate-600">¿Reactivarlo? Vuelven a valer tus reglas de siempre.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={ocupado} onClick={() => void enviar(false)} className="h-11 rounded-full bg-slate-900 text-sm font-semibold text-white disabled:opacity-60">
              {ocupado ? "Reactivando…" : "Sí, reactivar"}
            </button>
            <button type="button" onClick={() => setConfirmando(false)} className="h-11 rounded-full bg-white text-sm font-semibold text-slate-700">
              Seguir pausado
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-slate-800">
          <Play className="h-4 w-4" aria-hidden="true" />
          Reactivar agente
        </button>
      )}
      {aviso}
    </section>
  );
}
