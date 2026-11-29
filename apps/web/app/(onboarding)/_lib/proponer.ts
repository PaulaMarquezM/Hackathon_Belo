import type { BorradorReglas, Dilema, RespuestaDilema } from "@/lib/contrato/types";

import { describirRegla, proponerReglasDeterminista } from "./reglas";

/** Firma del helper de Slice 3 (`generarConIA`) reducida a lo que usa el onboarding. */
export type GenerarBorrador = (pedido: {
  sistema: string;
  contexto: string;
  respaldo: BorradorReglas;
}) => Promise<BorradorReglas>;

export type OrigenBorrador = "ia" | "determinista";

export const SISTEMA_DILEMAS = [
  "Traducís las respuestas de una persona a un borrador de reglas para Belo Permisos.",
  "Recibís las respuestas y un borrador de referencia armado con un mapeo fijo.",
  "Devolvé el mismo conjunto de reglas: mismos id, tipo, parametros, origenDilemaId y creadaEn, todas con activa en false.",
  "Copiá cada regla tal cual: no agregues campos a parametros (por ejemplo destino) ni cambies valores.",
  "No agregues, quites ni aflojes reglas. No inventes montos.",
  "Tu trabajo es la explicación: una frase por regla, de menos de 100 caracteres, en español rioplatense.",
  "Habla siempre la app en primera persona y le habla a la persona de vos: yo pago, yo te pregunto, yo no pago, yo guardo.",
  "Nunca pongas a la persona como sujeto que paga o pregunta. Usá el número exacto de la regla y su campo resumen como guía.",
  "Ejemplos del tono: \"Pago solo hasta USD 100. Si es más, te pregunto.\"",
  "\"Si una suscripción sube más de 10%, te pregunto antes de pagarla.\" \"Nunca dejo tu saldo por debajo de USD 500.\"",
  "Sin jerga de IA ni de reglas.",
].join(" ");

/** JSON con las claves ordenadas: la IA puede devolver los campos en otro orden. */
const canonico = (valor: unknown): string =>
  JSON.stringify(valor, (_clave, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
const mismaRegla = (a: unknown, b: unknown) => canonico(a) === canonico(b);

/**
 * La IA solo puede mejorar las explicaciones. Las reglas que decide el motor salen siempre
 * del mapeo determinista: si la IA cambia una regla, se descarta su borrador entero.
 */
export function aceptarBorradorIA(ia: BorradorReglas, respaldo: BorradorReglas): BorradorReglas | null {
  if (ia.reglas.length !== respaldo.reglas.length) return null;
  const reglasIguales = respaldo.reglas.every((regla) => {
    const propuesta = ia.reglas.find((r) => r.id === regla.id);
    return propuesta !== undefined && mismaRegla({ ...propuesta, activa: false }, regla) && propuesta.activa === false;
  });
  if (!reglasIguales) return null;

  const explicaciones = respaldo.reglas.map((regla) => {
    const deIA = ia.explicaciones.find((e) => e.reglaId === regla.id && e.dilemaId === regla.origenDilemaId);
    const texto = deIA?.texto.trim();
    return texto && texto.length <= 200 ? { reglaId: regla.id, dilemaId: regla.origenDilemaId!, texto } : null;
  });
  if (explicaciones.some((e) => e === null)) return null;

  return { reglas: respaldo.reglas, explicaciones: explicaciones as BorradorReglas["explicaciones"] };
}

function armarContexto(respuestas: RespuestaDilema[], dilemas: Dilema[], respaldo: BorradorReglas) {
  const elegidas = respuestas.flatMap((respuesta) => {
    const dilema = dilemas.find((d) => d.id === respuesta.dilemaId);
    const opcion = dilema?.opciones.find((o) => o.id === respuesta.opcionId);
    return dilema && opcion ? [{ dilemaId: dilema.id, pregunta: dilema.titulo, respuesta: opcion.etiqueta }] : [];
  });
  const reglas = respaldo.reglas.map((regla) => ({ ...regla, resumen: describirRegla(regla).detalle }));
  return JSON.stringify({ respuestas: elegidas, borradorDeReferencia: { reglas, explicaciones: respaldo.explicaciones } });
}

export async function proponerBorrador({
  respuestas,
  dilemas,
  generar,
  ahora = new Date(),
}: {
  respuestas: RespuestaDilema[];
  dilemas: Dilema[];
  generar?: GenerarBorrador;
  ahora?: Date;
}): Promise<{ borrador: BorradorReglas; origen: OrigenBorrador }> {
  const respaldo = proponerReglasDeterminista(respuestas, dilemas, ahora);
  if (!generar || respaldo.reglas.length === 0) return { borrador: respaldo, origen: "determinista" };

  try {
    const ia = await generar({ sistema: SISTEMA_DILEMAS, contexto: armarContexto(respuestas, dilemas, respaldo), respaldo });
    // Si el helper devolvió el respaldo (sin clave, error o salida inválida), no lo contamos como IA.
    if (ia === respaldo || mismaRegla(ia, respaldo)) return { borrador: respaldo, origen: "determinista" };
    const aceptado = aceptarBorradorIA(ia, respaldo);
    if (aceptado) return { borrador: aceptado, origen: "ia" };
    console.warn("[onboarding/proponer] la IA cambió reglas; uso el mapeo determinista");
  } catch {
    // El helper ya reintenta. Cualquier otro error cae al mapeo determinista.
  }
  return { borrador: respaldo, origen: "determinista" };
}
