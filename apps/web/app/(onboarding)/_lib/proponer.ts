import { isDeepStrictEqual } from "node:util";
import type { BorradorReglas, Dilema, Regla, RespuestaDilema } from "@/lib/contrato/types";

import { describirRegla, proponerReglasDeterminista } from "./reglas";

/** Firma del helper de Slice 3 (`generarConIA`) reducida a lo que usa el onboarding. */
export type GenerarBorrador = (pedido: {
  sistema: string;
  contexto: string;
  respaldo: BorradorReglas;
}) => Promise<BorradorReglas>;

export type OrigenBorrador = "ia" | "determinista";

export const SISTEMA_DILEMAS = [
  "Traducís las respuestas de una persona a un borrador de reglas para AgenticAIX4Belo.",
  "Recibís las respuestas y un borrador de referencia armado con un mapeo fijo.",
  "Devolvé el mismo conjunto de reglas: mismos id, tipo, parametros, origenDilemaId y creadaEn, todas con activa en false.",
  "No agregues, quites ni aflojes reglas. No inventes montos.",
  "Para cada regla elegí una de sus dos explicaciones permitidas: breve o con el motivo de la persona.",
  "Copiá esa frase exactamente en explicaciones[].texto, con sus IDs. En reglas devolvé solo las reglas de referencia.",
].join(" ");

function textosPermitidos(regla: Regla, motivo: string) {
  const breve = describirRegla(regla).detalle + ".";
  return [breve, motivo + " " + breve];
}

/** La IA elige una redacción vinculada a cada regla validada. La persona confirma después. */
export function aceptarBorradorIA(ia: BorradorReglas, respaldo: BorradorReglas): BorradorReglas | null {
  if (ia.reglas.length !== respaldo.reglas.length || ia.explicaciones.length !== respaldo.reglas.length) return null;
  const reglasIguales = respaldo.reglas.every((regla) => {
    const propuesta = ia.reglas.find((r) => r.id === regla.id);
    return propuesta?.activa === false && isDeepStrictEqual(propuesta, regla);
  });
  if (!reglasIguales) return null;

  const explicaciones = respaldo.reglas.map((regla, indice) => {
    const deIA = ia.explicaciones.find((e) => e.reglaId === regla.id && e.dilemaId === regla.origenDilemaId);
    const texto = deIA?.texto.trim();
    return texto && textosPermitidos(regla, respaldo.explicaciones[indice].texto).includes(texto) ? { reglaId: regla.id, dilemaId: regla.origenDilemaId!, texto } : null;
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
  const textosPorRegla = respaldo.reglas.map((regla, indice) => ({
    reglaId: regla.id,
    opciones: textosPermitidos(regla, respaldo.explicaciones[indice].texto),
  }));
  return JSON.stringify({ respuestas: elegidas, borradorDeReferencia: respaldo, textosPorRegla });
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
    if (isDeepStrictEqual(ia, respaldo)) return { borrador: respaldo, origen: "determinista" };
    const aceptado = aceptarBorradorIA(ia, respaldo);
    if (aceptado) return { borrador: aceptado, origen: "ia" };
    console.warn("[onboarding/proponer] el borrador no coincide con las reglas o sus explicaciones permitidas");
  } catch {
    // El helper ya reintenta. Cualquier otro error cae al mapeo determinista.
  }
  return { borrador: respaldo, origen: "determinista" };
}
