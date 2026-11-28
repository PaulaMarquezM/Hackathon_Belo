"use client";

import { Check, ChevronDown, CircleHelp, Hand, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { describirRegla } from "@/app/(onboarding)/_lib/reglas";
import type { DecisionMotor, Regla, ResultadoSimulacion } from "@/lib/contrato/types";

import { IconoCirculo } from "./ui";

const DECISION: Record<DecisionMotor, { texto: string; color: string; tono: "menta" | "ambar" | "rosa"; icono: LucideIcon; chip: string }> = {
  permitir: { texto: "Pagaría solo", color: "#00D99A", tono: "menta", icono: Check, chip: "bg-menta-50 text-menta-800" },
  preguntar: { texto: "Te preguntaría", color: "#F5A524", tono: "ambar", icono: CircleHelp, chip: "bg-amber-50 text-amber-700" },
  bloquear: { texto: "Lo frenaría", color: "#F43F5E", tono: "rosa", icono: Hand, chip: "bg-rose-50 text-rose-600" },
};
const ORDEN: DecisionMotor[] = ["permitir", "preguntar", "bloquear"];

const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });
const dinero = (monto: number, moneda: string) => `${moneda} ${monto.toLocaleString("es-AR")}`;

type Props = { resultado: ResultadoSimulacion; anterior?: ResultadoSimulacion; reglas: Regla[] };

export function Simulador({ resultado, anterior, reglas }: Props) {
  const [verTodos, setVerTodos] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const tituloPorId = useMemo(() => new Map(reglas.map((r) => [r.id, describirRegla(r).titulo])), [reglas]);

  const valores: Record<DecisionMotor, number> = { permitir: resultado.permitidas, preguntar: resultado.preguntadas, bloquear: resultado.bloqueadas };
  const previos = anterior && { permitir: anterior.permitidas, preguntar: anterior.preguntadas, bloquear: anterior.bloqueadas };
  const total = ORDEN.reduce((suma, d) => suma + valores[d], 0);

  const casos = resultado.casos
    .filter((c) => verTodos || c.resultado.decision !== "permitir")
    .sort((a, b) => ORDEN.indexOf(b.resultado.decision) - ORDEN.indexOf(a.resultado.decision));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-5 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <Dona valores={ORDEN.map((d) => ({ valor: valores[d], color: DECISION[d].color }))} total={total} />
        <ul className="flex flex-1 flex-col gap-3">
          {ORDEN.map((d) => (
            <li key={d} className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DECISION[d].color }} />
              <span className="flex-1 text-sm text-slate-600">{DECISION[d].texto}</span>
              <span className="text-base font-bold tabular-nums text-slate-900">{valores[d]}</span>
              {previos && previos[d] !== valores[d] && (
                <span className="text-[11px] font-semibold text-slate-400 line-through tabular-nums">{previos[d]}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <p className="-mt-3 text-center text-xs text-slate-400">Con datos simulados. No garantiza lo que pase después.</p>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{verTodos ? "Todos los pagos" : "Para revisar"}</h2>
          <button type="button" onClick={() => setVerTodos((v) => !v)} className="text-sm font-semibold text-violeta">
            {verTodos ? "Solo para revisar" : "Ver todos"}
          </button>
        </div>
        <ul className="flex flex-col gap-2">
          {casos.map((caso) => {
            const { decision, explicacion, reglasAplicadas } = caso.resultado;
            const estilo = DECISION[decision];
            const expandido = abierto === caso.movimientoId;
            return (
              <li key={caso.movimientoId}>
                <button
                  type="button"
                  aria-expanded={expandido}
                  onClick={() => setAbierto(expandido ? null : caso.movimientoId)}
                  className="w-full rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
                >
                  <span className="flex items-center gap-3">
                    <IconoCirculo icono={estilo.icono} tono={estilo.tono} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-slate-900">{caso.propuesta?.destino ?? "Pago"}</span>
                      {caso.propuesta && (
                        <span className="block text-[13px] text-slate-500">
                          {dinero(caso.propuesta.monto, caso.propuesta.moneda)} · {fecha.format(new Date(caso.propuesta.creadaEn))}
                        </span>
                      )}
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${estilo.chip}`}>{estilo.texto}</span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${expandido ? "rotate-180" : ""}`} />
                  </span>
                  {expandido && (
                    <span className="mt-3 block rounded-xl bg-fondo p-3 text-sm text-slate-700">
                      {explicacion}
                      {reglasAplicadas.length > 0 && (
                        <span className="mt-1 block text-xs font-semibold text-violeta">
                          {reglasAplicadas.map((id) => tituloPorId.get(id) ?? "Regla quitada").join(" · ")}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function Dona({ valores, total }: { valores: Array<{ valor: number; color: string }>; total: number }) {
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  const hueco = total > 0 ? 3 : 0;
  let acumulado = 0;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radio} fill="none" stroke="#F1F1F4" strokeWidth="12" />
        {valores.map(({ valor, color }, i) => {
          if (valor === 0 || total === 0) return null;
          const largo = (valor / total) * circunferencia;
          const segmento = (
            <circle
              key={i}
              cx="50"
              cy="50"
              r={radio}
              fill="none"
              stroke={color}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${Math.max(largo - hueco, 0.1)} ${circunferencia}`}
              strokeDashoffset={-acumulado}
              className="transition-all duration-500"
            />
          );
          acumulado += largo;
          return segmento;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-bold leading-none tabular-nums text-slate-900">{total}</p>
          <p className="mt-1 text-[11px] text-slate-500">pagos</p>
        </div>
      </div>
    </div>
  );
}
