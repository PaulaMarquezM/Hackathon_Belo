"use client";

import { Minus, Plus } from "lucide-react";

import { conParametro, describirRegla, opcionesRapidas, parametroEditable } from "@/app/(onboarding)/_lib/reglas";
import type { Regla } from "@/lib/contrato/types";

import { BotonPrincipal, Hoja, ICONO_REGLA, IconoCirculo } from "./ui";

type Props = {
  regla: Regla | null;
  onCambiar: (regla: Regla) => void;
  onQuitar: (regla: Regla) => void;
  onCerrar: () => void;
  /** Por qué existe la regla, en una frase. Solo mientras tenga el valor que vos elegiste. */
  porque?: string;
};

/** Ajuste de una regla con toques: valores rápidos y botones de más y menos. */
export function HojaRegla({ regla, onCambiar, onQuitar, onCerrar, porque }: Props) {
  if (!regla) return null;

  const { titulo, detalle } = describirRegla(regla);
  const editable = parametroEditable(regla);
  const valor = editable ? (regla.parametros as Record<string, number>)[editable.clave] : undefined;
  const fijar = (numero: number) =>
    editable && onCambiar(conParametro(regla, editable.clave, Math.min(editable.max, Math.max(editable.min, numero))));
  const formato = (n: number) => (editable?.sufijo === "%" ? `${n}%` : `USD ${n.toLocaleString("es-AR")}`);

  return (
    <Hoja titulo={titulo} onCerrar={onCerrar}>
      <div className="flex items-center gap-3 md:pr-7">
        <IconoCirculo icono={ICONO_REGLA[regla.tipo]} />
        <div>
          <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
          <p className="text-sm text-slate-500">{detalle}</p>
        </div>
      </div>
      {porque && <p className="mt-4 rounded-2xl bg-violeta-50 px-4 py-3 text-sm text-violeta-900">{porque}</p>}

      {editable && valor !== undefined && (
        <>
          <div className="mt-6 flex items-center justify-between rounded-2xl bg-fondo p-2">
            <button
              type="button"
              aria-label="Menos"
              onClick={() => fijar(valor - editable.paso)}
              className="grid h-12 w-12 place-items-center rounded-full bg-white text-violeta shadow-sm active:scale-95"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="text-3xl font-bold tabular-nums text-slate-900">{formato(valor)}</span>
            <button
              type="button"
              aria-label="Más"
              onClick={() => fijar(valor + editable.paso)}
              className="grid h-12 w-12 place-items-center rounded-full bg-white text-violeta shadow-sm active:scale-95"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {opcionesRapidas(regla).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => fijar(n)}
                aria-pressed={n === valor}
                className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  n === valor ? "bg-violeta text-white" : "bg-violeta-50 text-violeta hover:bg-violeta-100"
                }`}
              >
                {formato(n)}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mt-6 flex flex-col gap-2">
        <BotonPrincipal onClick={onCerrar}>Listo</BotonPrincipal>
        <button type="button" onClick={() => onQuitar(regla)} className="h-12 rounded-full text-sm font-semibold text-rose-600 hover:bg-rose-50">
          Quitar esta regla
        </button>
      </div>
    </Hoja>
  );
}
