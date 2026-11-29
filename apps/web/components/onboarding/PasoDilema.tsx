"use client";

import { Check } from "lucide-react";

import type { Dilema } from "@/lib/contrato/types";

import { ICONO_DILEMA, IconoCirculo, Titulo } from "./ui";

type Props = {
  dilema: Dilema;
  opcionElegida: string;
  onElegir: (opcionId: string) => void;
  deshabilitado: boolean;
};

/** Un dilema por pantalla. Tocar una opción la elige y avanza. */
export function PasoDilema({ dilema, opcionElegida, onElegir, deshabilitado }: Props) {
  const icono = ICONO_DILEMA[dilema.id];
  return (
    <section aria-labelledby={`titulo-${dilema.id}`} className="md:grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-start md:gap-7 md:pt-4 xl:gap-10">
      <div className="md:rounded-[28px] md:bg-violeta-50 md:p-7 xl:p-9">
        {icono && <div className="mb-5 md:[&>span]:bg-white"><IconoCirculo icono={icono} grande /></div>}
        <div id={`titulo-${dilema.id}`} className="md:[&_h1]:text-4xl md:[&>div]:mb-0">
          <Titulo titulo={dilema.titulo} bajada={dilema.situacion} />
        </div>
      </div>

      <div>
        <h2 className="mb-4 hidden text-lg font-semibold text-slate-900 md:block">Elegí una opción</h2>
        <div role="radiogroup" aria-labelledby={`titulo-${dilema.id}`} className="flex flex-col gap-3">
          {dilema.opciones.map((opcion, indice) => {
            const elegida = opcion.id === opcionElegida;
            return (
              <button
                key={opcion.id}
                type="button"
                role="radio"
                disabled={deshabilitado}
                aria-checked={elegida}
                onClick={() => onElegir(opcion.id)}
                className={`flex min-h-[72px] items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-2 transition active:scale-[0.99] ${
                  elegida ? "ring-violeta" : "ring-transparent hover:ring-violeta-100"
                }`}
              >
                <span className="flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-slate-900">
                    {opcion.etiqueta}
                    {indice === 0 && <span className="rounded-full bg-menta-50 px-2 py-0.5 text-xs font-semibold text-menta-800">Recomendado</span>}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-500">{opcion.efectoEsperado}</span>
                </span>
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
                    elegida ? "border-violeta bg-violeta text-white" : "border-slate-300"
                  }`}
                >
                  {elegida && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        {dilema.opciones.some((o) => /USD|%/.test(o.etiqueta)) && (
          <p className="mt-4 text-center text-xs text-slate-500">Después podés ajustar el monto en tus reglas.</p>
        )}
      </div>
    </section>
  );
}
