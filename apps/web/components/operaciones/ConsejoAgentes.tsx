"use client";

import { ChartColumn, ChevronDown, PiggyBank, Repeat2, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { consejoResponseSchema } from "@/lib/contrato/schemas";
import type { Propuesta } from "@/lib/contrato/types";

type Consejo = z.infer<typeof consejoResponseSchema>;
type Opinion = Consejo["opiniones"][number];

const AGENTES: Record<Opinion["agente"] | "orquestador", { nombre: string; icono: LucideIcon }> = {
  ahorro_inversion: { nombre: "Ahorro", icono: PiggyBank },
  seguridad: { nombre: "Seguridad", icono: ShieldCheck },
  suscripciones: { nombre: "Suscripciones", icono: Repeat2 },
  analista: { nombre: "Analista", icono: ChartColumn },
  orquestador: { nombre: "Orquestador", icono: Workflow },
};

const usd = (valor: number) =>
  "USD " + new Intl.NumberFormat("es-AR", { minimumFractionDigits: Number.isInteger(valor) ? 0 : 2, maximumFractionDigits: 2 }).format(valor);

function Postura({ opinion }: { opinion: Opinion }) {
  const estilos: Record<Opinion["postura"], [string, string]> = {
    propone: ["Propone", "bg-violeta-50 text-violeta"],
    pide_reservar: ["Pide apartar " + usd(opinion.reservaUsd), "bg-amber-50 text-amber-800"],
    avisa: ["Avisa", "bg-slate-100 text-slate-700"],
    sin_novedad: ["Sin novedad", "bg-emerald-50 text-emerald-800"],
  };
  const [texto, clase] = estilos[opinion.postura];
  return <span className={"rounded-full px-2 py-0.5 text-xs font-semibold " + clase}>{texto}</span>;
}

const CLAVE = "belo-consejo";

/** Guarda el último consejo para explicarlo después en la tarjeta de la propuesta. */
function guardarConsejo(consejo: Consejo) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(consejo));
  } catch {
    // Sin almacenamiento la propuesta funciona igual; solo no se ve la explicación.
  }
}

function leerConsejo(propuestaId: string): Consejo | null {
  try {
    const guardado = consejoResponseSchema.safeParse(JSON.parse(localStorage.getItem(CLAVE) ?? "null"));
    return guardado.success && guardado.data.propuesta?.id === propuestaId ? guardado.data : null;
  } catch {
    return null;
  }
}

/**
 * "Ver la propuesta": por detrás el orquestador consulta a los cuatro agentes y arma el monto.
 * La persona va directo a la propuesta; el detalle del consejo se explica ahí, si lo quiere ver.
 */
export function VerPropuestaConsejo({
  movimientoId,
  onPropuestaPreparada,
}: {
  movimientoId: string;
  onPropuestaPreparada?: (propuesta: Propuesta) => void;
}) {
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");

  async function preparar() {
    setCargando(true);
    setAviso("");
    try {
      const r = await fetch("/api/consejo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movimientoId }),
      });
      if (!r.ok) throw new Error();
      const consejo = consejoResponseSchema.parse(await r.json());
      if (consejo.propuesta) {
        guardarConsejo(consejo);
        onPropuestaPreparada?.(consejo.propuesta);
      } else setAviso(consejo.veredicto);
    } catch {
      setAviso("No pudimos preparar la propuesta. Volvé a intentarlo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div aria-live="polite" className="mt-4">
      <button
        type="button"
        onClick={preparar}
        disabled={cargando}
        className="min-h-12 w-full rounded-full bg-violeta px-4 text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-60"
      >
        {cargando ? "Tus agentes lo están revisando…" : "Ver la propuesta"}
      </button>
      {aviso && (
        <p className="mt-2 text-sm text-slate-700" role="status">
          {aviso}
        </p>
      )}
    </div>
  );
}

/**
 * Desplegable "Cómo lo decidieron tus agentes" dentro de la tarjeta de la propuesta.
 * Usa el consejo guardado en este navegador; si no está, lo recalcula en el servidor (sin IA).
 */
export function ExplicacionConsejo({ propuesta }: { propuesta: Propuesta }) {
  const [consejo, setConsejo] = useState<Consejo | null>(null);
  const ingresoId = propuesta.metadata?.movimientoOrigenId;
  const delConsejo = propuesta.tipo === "conversion" && propuesta.motivo.includes("consejo de agentes");

  useEffect(() => {
    const guardado = leerConsejo(propuesta.id);
    if (guardado) return setConsejo(guardado);
    if (!delConsejo || !ingresoId) return;
    let vigente = true;
    fetch("/api/consejo?movimientoId=" + encodeURIComponent(ingresoId))
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const leido = consejoResponseSchema.safeParse(json);
        // Solo si la cuenta de hoy da el mismo monto que la propuesta.
        if (vigente && leido.success && leido.data.montoFinalUsd === propuesta.monto) setConsejo(leido.data);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [propuesta.id, propuesta.monto, delConsejo, ingresoId]);
  if (!consejo) return null;

  const reservas = consejo.opiniones.filter((o) => o.reservaUsd > 0);
  const huboAjuste = consejo.montoFinalUsd !== consejo.montoInicialUsd && consejo.montoInicialUsd > 0;

  return (
    <details className="group mt-3 rounded-xl bg-slate-50">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-violeta [&::-webkit-details-marker]:hidden">
        <Workflow className="h-4 w-4" aria-hidden="true" />
        Cómo lo decidieron tus agentes
        <ChevronDown aria-hidden="true" className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3 pb-3">
        <p className="text-sm text-slate-700">
          Antes de proponértelo, el orquestador consultó a tus cuatro agentes y juntó lo que dijo cada uno.
        </p>
        <ul className="mt-3 space-y-3">
          {consejo.opiniones.map((opinion) => {
            const { nombre, icono: Icono } = AGENTES[opinion.agente];
            return (
              <li key={opinion.agente} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-violeta">
                  <Icono className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{nombre}</span>
                    <Postura opinion={opinion} />
                  </div>
                  <p className="mt-0.5 text-sm text-slate-700">{opinion.texto}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {huboAjuste && (
          <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm tabular-nums text-slate-700">
            {usd(consejo.montoInicialUsd)}
            {reservas.map((o) => (
              <span key={o.agente}>
                {" − "}
                {usd(Math.min(o.reservaUsd, consejo.montoInicialUsd))}{" "}
                <span className="text-xs text-slate-500">({AGENTES[o.agente].nombre.toLowerCase()})</span>
              </span>
            ))}
            {" = "}
            <strong className="font-semibold text-slate-900">{usd(consejo.montoFinalUsd)}</strong>
          </p>
        )}
      </div>
    </details>
  );
}
