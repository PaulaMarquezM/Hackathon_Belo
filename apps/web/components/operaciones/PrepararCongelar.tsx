"use client";

import { Snowflake } from "lucide-react";
import { useState } from "react";

import { eventoResponseSchema } from "@/lib/contrato/schemas";
import type { Propuesta } from "@/lib/contrato/types";

/**
 * En un cobro repetido, le pide al agente de seguridad que prepare la propuesta de congelar
 * la tarjeta. No congela nada: la propuesta va a Propuestas y la decide la persona.
 */
export function PrepararCongelar({
  movimientoId,
  onPropuestaPreparada,
}: {
  movimientoId: string;
  onPropuestaPreparada: (propuesta: Propuesta) => void;
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function preparar() {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch("/api/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: "cobro", movimientoId }),
      });
      if (!r.ok) throw new Error();
      const { propuesta } = eventoResponseSchema.parse(await r.json());
      if (!propuesta) throw new Error();
      onPropuestaPreparada(propuesta);
    } catch {
      setError("No pude preparar la propuesta. Volvé a intentarlo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void preparar()}
        disabled={cargando}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-violeta-50 px-4 text-sm font-semibold text-violeta active:bg-violeta-100 disabled:opacity-50 [@media(hover:hover)]:hover:bg-violeta-100"
      >
        <Snowflake className="h-4 w-4" aria-hidden="true" />
        {cargando ? "Preparando…" : "Proponer congelar la tarjeta"}
      </button>
      {error && <p role="alert" className="mt-1.5 text-xs text-slate-600">{error}</p>}
    </div>
  );
}
