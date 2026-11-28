import { Check } from "lucide-react";

import { decisionCopy } from "@/components/control/decisionCopy";
import type { DecisionMotor, EstadoCotizacion } from "@/lib/contrato/types";

type EstadoTimeline = EstadoCotizacion | "evaluada" | "bloqueada";

type Paso = {
  etiqueta: string;
  estado: "hecho" | "actual" | "pendiente";
};

function pasosPara(estado: EstadoTimeline, decision?: DecisionMotor): Paso[] {
  const primerPaso = decision ? decisionCopy[decision].etiqueta : "Evaluada";
  // Frenada por una regla: no hubo nada que confirmar, así que son dos pasos.
  if (estado === "bloqueada") {
    return [
      { etiqueta: "Revisada", estado: "hecho" },
      { etiqueta: "Sin mover dinero", estado: "hecho" },
    ];
  }

  if (estado === "evaluada") {
    return [
      { etiqueta: primerPaso, estado: "hecho" },
      { etiqueta: "Esperando confirmación", estado: "actual" },
      { etiqueta: "Por ejecutar", estado: "pendiente" },
    ];
  }

  if (estado === "pendiente") {
    return [
      { etiqueta: primerPaso, estado: "hecho" },
      { etiqueta: "Esperando confirmación", estado: "actual" },
      { etiqueta: "Por ejecutar", estado: "pendiente" },
    ];
  }

  if (estado === "confirmada") {
    return [
      { etiqueta: primerPaso, estado: "hecho" },
      { etiqueta: "Confirmada", estado: "hecho" },
      { etiqueta: "Lista para ejecutar", estado: "actual" },
    ];
  }

  const final = {
    ejecutada: "Ejecutada",
    expirada: "Expirada",
    rechazada: "Rechazada",
  }[estado];
  return [
    { etiqueta: primerPaso, estado: "hecho" },
    { etiqueta: "Confirmación", estado: "hecho" },
    { etiqueta: final, estado: "hecho" },
  ];
}

export function TimelineAprobacion({ estado, decision }: { estado: EstadoTimeline; decision?: DecisionMotor }) {
  const pasos = pasosPara(estado, decision);

  return (
    <ol aria-label="Estado de la operación" className={`grid gap-1 ${pasos.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
      {pasos.map((paso, indice) => (
        <li className="relative flex min-w-0 flex-col items-center text-center" key={paso.etiqueta}>
          {indice > 0 && (
            <span
              aria-hidden="true"
              className={`absolute right-1/2 top-2 h-0.5 w-full ${paso.estado === "pendiente" ? "bg-violeta-100" : "bg-violeta"}`}
            />
          )}
          <span
            className={`relative z-10 grid h-4 w-4 place-items-center rounded-full border-2 ${
              paso.estado === "hecho"
                ? "border-violeta bg-violeta text-white"
                : paso.estado === "actual"
                  ? "border-violeta bg-white"
                  : "border-violeta-100 bg-white"
            }`}
          >
            {paso.estado === "hecho" && <Check aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={3} />}
          </span>
          <span className={`mt-1.5 text-xs font-medium leading-4 ${paso.estado === "pendiente" ? "text-slate-400" : "text-slate-700"}`}>
            {paso.etiqueta}
          </span>
        </li>
      ))}
    </ol>
  );
}
