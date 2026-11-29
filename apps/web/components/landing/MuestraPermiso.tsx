"use client";

import { Fingerprint, ReceiptText } from "lucide-react";
import { useId, useState } from "react";

import { decisionCopy } from "@/components/control/decisionCopy";
import type { DecisionMotor } from "@/lib/contrato/types";
import styles from "./MuestraPermiso.module.css";

type Limite = { monto: number; decision: DecisionMotor };

export function MuestraPermiso({ monto, limites }: { monto: number; limites: Limite[] }) {
  const [elegido, setElegido] = useState(limites[0]);
  const grupo = useId();
  const estado = decisionCopy[elegido.decision];

  return (
    <figure className={styles.escena} aria-label="Probá cómo cambia una propuesta según tu límite">
      <div className={styles.lienzo}>
        <div aria-hidden="true" className={styles.tarjeta}><Fingerprint strokeWidth={1.5} /></div>
        <div className={styles.papel}>
          <div className="flex items-center justify-between gap-3 text-violeta">
            <span className="text-sm font-bold tracking-tight">belo</span>
            <ReceiptText aria-hidden="true" className="h-4 w-4" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-600">Pago a proveedor</p>
          <p className={styles.importe}><span>USD</span> {monto}</p>
          <div aria-live="polite" aria-atomic="true" className="mt-3 border-t border-dashed border-violeta-200 pt-2.5">
            <span key={elegido.monto} className={`${styles.sello} ${estado.clase}`}>{estado.etiqueta}</span>
            <p className="mt-1 text-[13px] leading-snug text-slate-600">
              {monto > elegido.monto ? "Supera" : "Está dentro de"} tu límite de USD {elegido.monto}.
            </p>
          </div>
        </div>
      </div>

      <figcaption className={styles.controles}>
        <div>
          <p className="text-sm font-semibold text-slate-900">Límite por pago</p>
          <p className="mt-0.5 text-xs text-slate-600">Con datos simulados.</p>
        </div>
        <fieldset className="flex min-w-0 rounded-full bg-violeta-50 p-1">
          <legend className="sr-only">Probá un límite por pago</legend>
          {limites.map((limite) => (
            <label key={limite.monto} className="cursor-pointer">
              <input
                type="radio"
                name={grupo}
                value={limite.monto}
                checked={elegido.monto === limite.monto}
                onChange={() => setElegido(limite)}
                className="peer sr-only"
              />
              <span className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold tabular-nums text-violeta transition-colors hover:bg-violeta-100 peer-checked:bg-violeta peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violeta sm:px-4">
                USD {limite.monto}
              </span>
            </label>
          ))}
        </fieldset>
      </figcaption>
    </figure>
  );
}
