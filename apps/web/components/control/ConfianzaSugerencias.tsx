"use client";

import { Handshake, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { SugerenciaConfianza } from "@/lib/confianza";
import type { ComercioDeConfianza } from "@/lib/contrato/types";

const usd = (monto: number) => `USD ${monto.toLocaleString("es-AR")}`;
const CLAVE_DESCARTADAS = "belo-confianza-descartadas";

async function enviarConfianza(destino: string, monto: number | null) {
  const respuesta = await fetch("/api/reglas/confianza", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ destino, monto }),
  });
  if (!respuesta.ok) {
    const datos = (await respuesta.json().catch(() => ({}))) as { error?: string };
    throw new Error(datos.error ?? "No pudimos guardar el cambio.");
  }
}

/**
 * Permisos que se ganan: comercios que pagaste varias veces aunque te pregunté por el monto.
 * El agente propone pagarlos directo hasta ese monto; nada cambia sin tu OK y se puede quitar.
 */
export function ConfianzaSugerencias({ sugerencias, confiables }: { sugerencias: SugerenciaConfianza[]; confiables: ComercioDeConfianza[] }) {
  const router = useRouter();
  const [descartadas, setDescartadas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setDescartadas(JSON.parse(localStorage.getItem(CLAVE_DESCARTADAS) ?? "[]") as string[]);
    } catch {
      setDescartadas([]);
    }
  }, []);

  function descartar(destino: string) {
    const nuevas = [...descartadas, destino];
    setDescartadas(nuevas);
    localStorage.setItem(CLAVE_DESCARTADAS, JSON.stringify(nuevas));
  }

  async function cambiar(destino: string, monto: number | null) {
    setOcupado(destino);
    setError(null);
    try {
      await enviarConfianza(destino, monto);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos guardar el cambio.");
    } finally {
      setOcupado(null);
    }
  }

  const visibles = sugerencias.filter((s) => !descartadas.includes(s.destino));
  if (!visibles.length && !confiables.length) return null;

  return (
    <section aria-labelledby="confianza-titulo" className="mt-6">
      <h2 id="confianza-titulo" className="text-lg font-bold text-slate-900">Permisos que se ganaron</h2>
      <p className="mt-0.5 text-[13px] text-slate-500">Si siempre pagás algo, te propongo dejar de preguntarte. Solo con tu OK.</p>

      <ul className="mt-3 space-y-3">
        {visibles.map((s) => (
          <li key={s.destino} className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-menta-50 text-menta-800">
                <Handshake className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-slate-900">{s.destino} se ganó tu confianza</p>
                <p className="mt-1 text-[13px] leading-5 text-slate-600">
                  En 90 días te pregunté {s.veces} veces por pagos de hasta {usd(s.monto)} y siempre lo pagaste. ¿Se lo pago directo de ahora en adelante?
                </p>
                <p className="mt-1.5 text-xs text-slate-500">Solo a {s.destino} y hasta {usd(s.monto)}. Si pide más, te pregunto igual.</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={ocupado !== null}
                onClick={() => void cambiar(s.destino, s.monto)}
                className="h-11 rounded-full bg-violeta text-sm font-semibold text-white disabled:opacity-60"
              >
                {ocupado === s.destino ? "Guardando…" : "Sí, pagalo directo"}
              </button>
              <button
                type="button"
                disabled={ocupado !== null}
                onClick={() => descartar(s.destino)}
                className="h-11 rounded-full text-sm font-semibold text-violeta ring-1 ring-violeta-100 disabled:opacity-60"
              >
                Seguí preguntándome
              </button>
            </div>
          </li>
        ))}
      </ul>

      {confiables.length > 0 && (
        <div className="mt-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
          <p className="text-[13px] font-semibold text-slate-900">Ya les pago directo</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {confiables.map((c) => (
              <li key={c.destino} className="flex items-center gap-3 py-2">
                <Handshake className="h-4 w-4 shrink-0 text-menta-800" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm text-slate-700">
                  {c.destino} <span className="text-slate-500">· hasta {usd(c.monto)}</span>
                </span>
                <button
                  type="button"
                  disabled={ocupado !== null}
                  onClick={() => void cambiar(c.destino, null)}
                  aria-label={`Quitar la confianza a ${c.destino}`}
                  className="-mr-2 inline-flex h-11 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-rose-600 disabled:opacity-60"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  {ocupado === c.destino ? "Quitando…" : "Quitar"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p role="alert" className="mt-2 rounded-xl bg-rose-50 p-3 text-[13px] text-rose-600">{error}</p>}
    </section>
  );
}
