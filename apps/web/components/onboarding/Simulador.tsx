"use client";

import { Check, ChevronDown, CircleHelp, Hand, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { describirRegla, valorRegla } from "@/app/(onboarding)/_lib/reglas";
import type { DecisionMotor, Regla, ResultadoSimulacion } from "@/lib/contrato/types";

import { ICONO_REGLA, IconoCirculo } from "./ui";

const DECISION: Record<DecisionMotor, { texto: string; color: string; tono: "menta" | "ambar" | "rosa"; icono: LucideIcon; chip: string }> = {
  permitir: { texto: "Pago directo", color: "#00D99A", tono: "menta", icono: Check, chip: "bg-menta-50 text-menta-800" },
  preguntar: { texto: "Te pregunto", color: "#F5A524", tono: "ambar", icono: CircleHelp, chip: "bg-amber-50 text-amber-700" },
  bloquear: { texto: "No pago", color: "#F43F5E", tono: "rosa", icono: Hand, chip: "bg-rose-50 text-rose-600" },
};
const ORDEN: DecisionMotor[] = ["permitir", "preguntar", "bloquear"];

const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });
const dinero = (monto: number, moneda: string) => `${moneda} ${monto.toLocaleString("es-AR")}`;

type Props = {
  resultado: ResultadoSimulacion;
  anterior?: ResultadoSimulacion;
  reglas: Regla[];
  onEditar: (id: string) => void;
  ocupado: boolean;
};

export function Simulador({ resultado, anterior, reglas, onEditar, ocupado }: Props) {
  const [gruposAbiertos, setGruposAbiertos] = useState<Set<DecisionMotor>>(new Set());
  const [abierto, setAbierto] = useState<string | null>(null);
  const tituloPorId = useMemo(() => new Map(reglas.map((r) => [r.id, describirRegla(r).titulo])), [reglas]);

  const valores: Record<DecisionMotor, number> = { permitir: resultado.permitidas, preguntar: resultado.preguntadas, bloquear: resultado.bloqueadas };
  const previos = anterior && { permitir: anterior.permitidas, preguntar: anterior.preguntadas, bloquear: anterior.bloqueadas };
  const total = ORDEN.reduce((suma, d) => suma + valores[d], 0);

  const alternarGrupo = (d: DecisionMotor) =>
    setGruposAbiertos((actuales) => {
      const nuevos = new Set(actuales);
      if (nuevos.has(d)) nuevos.delete(d);
      else nuevos.add(d);
      return nuevos;
    });

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:items-start xl:gap-8">
      <div className="flex min-w-0 flex-col gap-5">
        {reglas.length > 0 && (
          <section aria-label="Ajustá tus reglas" className="md:order-2">
            <h2 className="mb-3 hidden text-lg font-bold text-slate-900 md:block">Ajustá tus reglas</h2>
            <div className="grid grid-cols-2 gap-2">
              {reglas.map((regla) => {
                const Icono = ICONO_REGLA[regla.tipo];
                return (
                  <button
                    key={regla.id}
                    type="button"
                    disabled={ocupado}
                    onClick={() => onEditar(regla.id)}
                    className="flex min-h-14 items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition hover:bg-violeta-50 active:scale-[0.98]"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violeta-50 text-violeta">
                      <Icono aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold leading-tight text-slate-900">{valorRegla(regla)}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-slate-500">{describirRegla(regla).titulo}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section aria-label="Resumen de pagos" className="md:order-1">
          <h2 className="mb-3 hidden text-lg font-bold text-slate-900 md:block">Resumen de pagos</h2>
          <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)] sm:gap-5 xl:p-5">
            <Dona valores={ORDEN.map((d) => ({ valor: valores[d], color: DECISION[d].color }))} total={total} />
            <ul className="flex min-w-0 flex-1 flex-col gap-3">
              {ORDEN.map((d) => (
                <li key={d} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DECISION[d].color }} />
                  <span className="flex-1 text-sm text-slate-600">{DECISION[d].texto}</span>
                  <span className="text-base font-bold tabular-nums text-slate-900">{valores[d]}</span>
                  {previos && previos[d] !== valores[d] && (
                    <span className="text-xs font-semibold tabular-nums text-slate-500 line-through"><span className="sr-only">Antes, </span>{previos[d]}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">Con datos simulados. No garantiza lo que pase después.</p>
        </section>
      </div>

      <section aria-labelledby="pagos-simulados" className="min-w-0">
        <h2 id="pagos-simulados" className="mb-3 text-lg font-bold text-slate-900">Pago por pago</h2>
        <div className="flex flex-col gap-2 md:-mx-1 md:max-h-[max(20rem,calc(100dvh-18rem))] md:overflow-y-auto md:p-1 md:pr-2">
          {[...ORDEN].reverse().map((d) => {
            const estilo = DECISION[d];
            const casos = resultado.casos.filter((c) => c.resultado.decision === d);
            const grupoAbierto = casos.length > 0 && gruposAbiertos.has(d);
            const idLista = `grupo-${d}`;
            return (
              <section key={d} className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
                <button
                  type="button"
                  aria-expanded={grupoAbierto}
                  aria-controls={idLista}
                  disabled={casos.length === 0}
                  onClick={() => alternarGrupo(d)}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl p-4 text-left disabled:cursor-default"
                >
                  <IconoCirculo icono={estilo.icono} tono={estilo.tono} />
                  <span className="flex-1 text-[15px] font-semibold text-slate-900">{estilo.texto}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${estilo.chip}`}>{casos.length}</span>
                  {casos.length > 0 && <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition ${grupoAbierto ? "rotate-180" : ""}`} aria-hidden="true" />}
                </button>
                <div id={idLista} hidden={!grupoAbierto}>
                  {grupoAbierto && (
                    <ul className="divide-y divide-slate-100 border-t border-slate-100">
                      {casos.map((caso) => {
                        const { explicacion, reglasAplicadas } = caso.resultado;
                        const expandido = abierto === caso.movimientoId;
                        return (
                          <li key={caso.movimientoId}>
                            <button
                              type="button"
                              aria-expanded={expandido}
                              onClick={() => setAbierto(expandido ? null : caso.movimientoId)}
                              className="w-full px-4 py-3 text-left"
                            >
                              <span className="flex items-center gap-3">
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[15px] font-medium text-slate-900">{caso.propuesta?.destino ?? "Pago"}</span>
                                  {caso.propuesta && (
                                    <span className="block text-[13px] text-slate-500">
                                      {dinero(caso.propuesta.monto, caso.propuesta.moneda)} · {fecha.format(new Date(caso.propuesta.creadaEn))}
                                    </span>
                                  )}
                                </span>
                                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${expandido ? "rotate-180" : ""}`} aria-hidden="true" />
                              </span>
                              {expandido && (
                                <span className="mt-2 block rounded-xl bg-fondo p-3 text-sm text-slate-700">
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
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Dona({ valores, total }: { valores: Array<{ valor: number; color: string }>; total: number }) {
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  const hueco = total > 0 ? 3 : 0;
  let acumulado = 0;
  return (
    <div className="relative h-24 w-24 shrink-0 min-[375px]:h-28 min-[375px]:w-28 xl:h-32 xl:w-32">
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
          <p className="mt-1 text-xs text-slate-500">pagos</p>
        </div>
      </div>
    </div>
  );
}
