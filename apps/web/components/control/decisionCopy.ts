import type { DecisionMotor } from "@/lib/contrato/types";

/** Copy visible compartido con onboarding; el contrato conserva los valores internos. */
export const decisionCopy: Record<DecisionMotor, { etiqueta: string; clase: string }> = {
  permitir: { etiqueta: "Pago directo", clase: "bg-menta-50 text-menta-800" },
  preguntar: { etiqueta: "Te pregunto", clase: "bg-amber-50 text-amber-700" },
  bloquear: { etiqueta: "No pago", clase: "bg-rose-50 text-rose-600" },
};

export const explicacionFreno = "La operación se detuvo por tu pedido.";

export const etiquetaFreno = {
  bloquear: "Bloqueado por tu pedido",
  rechazar: "Rechazado por tu pedido",
  rechazar_y_bloquear: "Rechazado y bloqueado por tu pedido",
} as const;

const reglasConocidas: Record<string, string> = {
  "00000000-0000-4000-8000-000000000001": "Límite por pago",
  "00000000-0000-4000-8000-000000000002": "Tope diario por destinatario",
  "00000000-0000-4000-8000-000000000003": "Destinatario nuevo",
  "00000000-0000-4000-8000-000000000004": "Subida de suscripción",
  "00000000-0000-4000-8000-000000000005": "Tope de suscripciones",
  "00000000-0000-4000-8000-000000000006": "Colchón mínimo",
  "00000000-0000-4000-8000-000000000007": "Inversión autorizada",
};

export function nombreRegla(id: string) {
  if (reglasConocidas[id]) return reglasConocidas[id];
  if (id === "sistema-texto-sospechoso") return "Protección ante instrucciones ocultas";
  if (id === "sistema-comercio-imitado") return "Protección ante comercio imitado";
  if (id === "sistema-posible-duplicado") return "Posible cobro duplicado";
  if (id === "sistema-accion-sensible") return "Acción sensible";
  if (id === "sistema-agente-pausado") return "Botón de pánico";
  if (id === "sistema-inversion-no-configurada") return "Inversión autorizada";
  return id.replace(/^regla[-_]?/i, "").replaceAll("_", " ").replaceAll("-", " ");
}
