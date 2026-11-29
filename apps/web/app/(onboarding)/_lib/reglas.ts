import type { BorradorReglas, Dilema, Regla, RespuestaDilema } from "@/lib/contrato/types";

/**
 * Traducción determinista de las respuestas de los seis dilemas a reglas del
 * catálogo cerrado. Es el camino por defecto y el fallback cuando la IA no
 * responde o devuelve algo inválido. No decide nada: solo arma reglas en
 * borrador (activa: false) que la persona revisa y confirma.
 */

/** Un id fijo por tipo de regla: hay como máximo una regla de cada tipo y la tabla reglas usa uuid. */
export const ID_REGLA = {
  max_por_pago: "00000000-0000-4000-8000-000000000001",
  max_diario_destinatario: "00000000-0000-4000-8000-000000000002",
  destinatario_nuevo: "00000000-0000-4000-8000-000000000003",
  subida_precio: "00000000-0000-4000-8000-000000000004",
  tope_suscripciones_mes: "00000000-0000-4000-8000-000000000005",
  saldo_minimo: "00000000-0000-4000-8000-000000000006",
  inversion_autorizada: "00000000-0000-4000-8000-000000000007",
} as const satisfies Record<Regla["tipo"], string>;

/** Destino comodín de max_diario_destinatario: el límite aplica a cualquier persona o comercio. */
export const DESTINO_CUALQUIERA = "*";

type ReglaSinBase = Regla extends infer R ? (R extends Regla ? Omit<R, "id" | "activa" | "origenDilemaId" | "creadaEn"> : never) : never;

/** Qué reglas produce cada opción. Una opción puede producir cero, una o dos reglas. */
const EFECTOS: Record<string, Record<string, ReglaSinBase[]>> = {
  "dilema-pago-grande": {
    "hasta-100": [{ tipo: "max_por_pago", parametros: { monto: 100, moneda: "USD" } }],
    "hasta-300": [{ tipo: "max_por_pago", parametros: { monto: 300, moneda: "USD" } }],
    "hasta-50": [{ tipo: "max_por_pago", parametros: { monto: 50, moneda: "USD" } }],
  },
  "dilema-misma-persona": {
    "diario-150": [{ tipo: "max_diario_destinatario", parametros: { monto: 150, moneda: "USD", destino: DESTINO_CUALQUIERA } }],
    "diario-300": [{ tipo: "max_diario_destinatario", parametros: { monto: 300, moneda: "USD", destino: DESTINO_CUALQUIERA } }],
    "diario-sin-tope": [],
  },
  "dilema-comercio-nuevo": {
    "nuevo-preguntar": [{ tipo: "destinatario_nuevo", parametros: {} }],
    "nuevo-pagar": [],
  },
  "dilema-subida-precio": {
    "subida-10": [{ tipo: "subida_precio", parametros: { porcentaje: 10 } }],
    "subida-25": [{ tipo: "subida_precio", parametros: { porcentaje: 25 } }],
    "subida-pagar": [],
  },
  "dilema-tope-suscripciones": {
    "tope-100": [{ tipo: "tope_suscripciones_mes", parametros: { monto: 100, moneda: "USD" } }],
    "tope-150": [{ tipo: "tope_suscripciones_mes", parametros: { monto: 150, moneda: "USD" } }],
    "tope-sin": [],
  },
  "dilema-colchon-inversion": {
    "colchon-500-usdc": [
      { tipo: "saldo_minimo", parametros: { monto: 500, moneda: "USD" } },
      { tipo: "inversion_autorizada", parametros: { productos: ["USDC"], topeVolatiles: 0 } },
    ],
    "colchon-500-nada": [{ tipo: "saldo_minimo", parametros: { monto: 500, moneda: "USD" } }],
    "colchon-300-volatil": [
      { tipo: "saldo_minimo", parametros: { monto: 300, moneda: "USD" } },
      { tipo: "inversion_autorizada", parametros: { productos: ["USDC"], topeVolatiles: 10 } },
    ],
  },
};

export function proponerReglasDeterminista(
  respuestas: RespuestaDilema[],
  dilemas: Dilema[],
  ahora: Date = new Date(),
): BorradorReglas {
  const creadaEn = ahora.toISOString();
  const reglas: Regla[] = [];
  const explicaciones: BorradorReglas["explicaciones"] = [];

  for (const respuesta of respuestas) {
    const dilema = dilemas.find((d) => d.id === respuesta.dilemaId);
    const opcion = dilema?.opciones.find((o) => o.id === respuesta.opcionId);
    const efectos = EFECTOS[respuesta.dilemaId]?.[respuesta.opcionId];
    if (!dilema || !opcion || !efectos) continue;

    for (const efecto of efectos) {
      const regla = { ...efecto, id: ID_REGLA[efecto.tipo], activa: false, origenDilemaId: dilema.id, creadaEn } as Regla;
      reglas.push(regla);
      explicaciones.push({
        reglaId: regla.id,
        dilemaId: dilema.id,
        texto: `Elegiste "${opcion.etiqueta}".`,
      });
    }
  }

  return { reglas, explicaciones };
}

const usd = (monto: number) => `USD ${monto.toLocaleString("es-AR")}`;

/** Texto corto y simple para cada regla. Nunca "regla 3 activada". */
export function describirRegla(regla: Regla): { titulo: string; detalle: string; efecto: "pregunta" | "frena" } {
  switch (regla.tipo) {
    case "max_por_pago": {
      const confianza = regla.parametros.confianza ?? [];
      const excepto = confianza.length ? ` (salvo ${confianza.map((c) => `${c.destino} hasta ${usd(c.monto)}`).join(", ")})` : "";
      return { titulo: "Pagos grandes", detalle: `Más de ${usd(regla.parametros.monto)}, te pregunto${excepto}`, efecto: "pregunta" };
    }
    case "max_diario_destinatario":
      return { titulo: "Por persona, por día", detalle: `Más de ${usd(regla.parametros.monto)} al día, te pregunto`, efecto: "pregunta" };
    case "destinatario_nuevo":
      return { titulo: "Alguien nuevo", detalle: "La primera vez, te pregunto", efecto: "pregunta" };
    case "subida_precio":
      return { titulo: "Suscripción que sube", detalle: `Si sube más de ${regla.parametros.porcentaje}%, te pregunto`, efecto: "pregunta" };
    case "tope_suscripciones_mes":
      return { titulo: "Suscripciones del mes", detalle: `Si pasan ${usd(regla.parametros.monto)}, te pregunto`, efecto: "pregunta" };
    case "saldo_minimo":
      return { titulo: "Colchón", detalle: `Nunca bajás de ${usd(regla.parametros.monto)}`, efecto: "frena" };
    case "inversion_autorizada": {
      const { productos, topeVolatiles } = regla.parametros;
      const detalle = topeVolatiles > 0 ? `${productos.join(", ")} y hasta ${topeVolatiles}% en cripto` : `Solo ${productos.join(", ")}`;
      return { titulo: "Inversiones", detalle, efecto: "frena" };
    }
  }
}

/** Valor corto que se muestra a la derecha de cada regla. */
export function valorRegla(regla: Regla): string {
  switch (regla.tipo) {
    case "max_por_pago":
    case "max_diario_destinatario":
    case "tope_suscripciones_mes":
    case "saldo_minimo":
      return usd(regla.parametros.monto);
    case "subida_precio":
      return `+${regla.parametros.porcentaje}%`;
    case "destinatario_nuevo":
      return "Siempre";
    case "inversion_autorizada":
      return regla.parametros.topeVolatiles > 0 ? `${regla.parametros.topeVolatiles}% cripto` : "Solo USDC";
  }
}

/** Perfil de permisos en una frase, en la voz del agente. Prioriza las reglas que más pesan. */
export function resumirPerfil(reglas: Regla[]): string {
  const porTipo = new Map(reglas.map((r) => [r.tipo, r]));
  const partes: string[] = [];
  const pago = porTipo.get("max_por_pago");
  if (pago?.tipo === "max_por_pago") partes.push(`pago solo hasta ${usd(pago.parametros.monto)}`);
  const colchon = porTipo.get("saldo_minimo");
  if (colchon?.tipo === "saldo_minimo") partes.push(`nunca dejo tu saldo bajo ${usd(colchon.parametros.monto)}`);
  const inversion = porTipo.get("inversion_autorizada");
  if (inversion?.tipo === "inversion_autorizada") {
    const { productos, topeVolatiles } = inversion.parametros;
    partes.push(topeVolatiles > 0 ? `invierto en ${productos.join(", ")} y hasta ${topeVolatiles}% en cripto` : `solo invierto en ${productos.join(", ")}`);
  }
  if (partes.length < 3 && porTipo.has("destinatario_nuevo")) partes.push("te pregunto antes de pagarle a alguien nuevo");

  if (partes.length === 0) return reglas.length > 0 ? "Te pregunto según las reglas que elegiste." : "Sin reglas: todo te lo pregunto.";
  const frase = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
  return `${frase.charAt(0).toUpperCase()}${frase.slice(1)}.`;
}

/** Valores para elegir con un toque en la hoja de ajuste. */
export function opcionesRapidas(regla: Regla): number[] {
  switch (regla.tipo) {
    case "max_por_pago":
      return [50, 100, 200, 300, 500];
    case "max_diario_destinatario":
      return [100, 150, 300, 500];
    case "tope_suscripciones_mes":
      return [50, 100, 150, 200];
    case "saldo_minimo":
      return [300, 500, 1000, 2000, 5000];
    case "subida_precio":
      return [5, 10, 15, 25];
    case "inversion_autorizada":
      return [0, 5, 10, 20];
    case "destinatario_nuevo":
      return [];
  }
}

/** Parámetro numérico que la persona puede ajustar en la revisión, si el tipo tiene uno. */
export type ParametroEditable = { clave: "monto" | "porcentaje" | "topeVolatiles"; etiqueta: string; sufijo: string; min: number; max: number; paso: number };

export function parametroEditable(regla: Regla): ParametroEditable | null {
  switch (regla.tipo) {
    case "max_por_pago":
    case "max_diario_destinatario":
    case "tope_suscripciones_mes":
      return { clave: "monto", etiqueta: "Monto", sufijo: "USD", min: 1, max: 100_000, paso: 10 };
    case "saldo_minimo":
      // El colchón se mueve en saltos grandes: de USD 300 a USD 2.000 no deberían ser cien toques.
      return { clave: "monto", etiqueta: "Monto", sufijo: "USD", min: 100, max: 100_000, paso: 100 };
    case "subida_precio":
      return { clave: "porcentaje", etiqueta: "Subida máxima", sufijo: "%", min: 0, max: 100, paso: 5 };
    case "inversion_autorizada":
      return { clave: "topeVolatiles", etiqueta: "Máximo en cripto", sufijo: "%", min: 0, max: 50, paso: 5 };
    case "destinatario_nuevo":
      return null;
  }
}

export function conParametro(regla: Regla, clave: ParametroEditable["clave"], valor: number): Regla {
  return { ...regla, parametros: { ...regla.parametros, [clave]: valor } } as Regla;
}
