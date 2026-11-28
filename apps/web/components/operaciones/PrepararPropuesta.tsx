"use client";

import { useState } from "react";
import { eventoResponseSchema } from "@/lib/contrato/schemas";
import type { Propuesta } from "@/lib/contrato/types";

export function PrepararPropuesta({
  movimientoId,
  onPropuestaPreparada,
}: {
  movimientoId: string;
  onPropuestaPreparada?: (propuesta: Propuesta) => void;
}) {
  const [propuesta, setPropuesta] = useState<Propuesta>();
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");
  async function preparar() {
    setCargando(true);
    setAviso("");
    try {
      const r = await fetch("/api/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: "ingreso", movimientoId }),
      });
      if (!r.ok) throw new Error();
      const { propuesta, respuesta } = eventoResponseSchema.parse(await r.json());
      setPropuesta(propuesta);
      if (propuesta) onPropuestaPreparada?.(propuesta);
      else setAviso(respuesta ?? "El ingreso ya no tiene una propuesta disponible.");
    } catch {
      setAviso("No pudimos cargar la propuesta. Volvé a intentarlo.");
    } finally {
      setCargando(false);
    }
  }
  return (
    <div aria-live="polite" className="mt-3">
      {propuesta ? (
        <div className="rounded-lg bg-white p-3">
          <p className="text-sm font-semibold text-amber-800">Pendiente de evaluación</p>
          <p className="mt-1 text-sm">{propuesta.motivo}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={preparar}
          disabled={cargando}
          className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-[#5300DA] disabled:opacity-60"
        >
          {cargando ? "Preparando…" : "Preparar propuesta"}
        </button>
      )}
      {aviso && (
        <p className="mt-2 text-sm" role="status">
          {aviso}
        </p>
      )}
    </div>
  );
}
