import { comercioImitado, normalizarComercio, textoSospechoso } from "./normalizar";
import type { Hallazgo, Movimiento, OpcionesEvaluacion, Propuesta, Regla } from "./tipos";

/** Tipos de propuesta que mueven dinero hacia afuera de la cuenta. */
export const MUEVE_DINERO = new Set<Propuesta["tipo"]>(["pago", "transferencia", "conversion", "inversion"]);
/** Tipos que pagan a un tercero (no conversiones entre monedas propias). */
const PAGA_A_TERCERO = new Set<Propuesta["tipo"]>(["pago", "transferencia"]);
/** Productos considerados inversión (requieren inversion_autorizada). */
const MONEDAS_INVERSION = new Set(["USDC"]);

const EPSILON = 1e-9;

export interface ContextoEvaluacion {
  propuesta: Propuesta;
  historial: Movimiento[];
  ahora: Date;
  opciones: OpcionesEvaluacion;
  comercio: string;
}

function dinero(monto: number, moneda: string) {
  const redondeado = Math.round(monto * 100) / 100;
  const texto = Number.isInteger(redondeado) ? String(redondeado) : redondeado.toFixed(2);
  return `${moneda} ${texto}`;
}

function mismoDiaUtc(a: Date, b: Date) {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

function mismoMesUtc(a: Date, b: Date) {
  return a.toISOString().slice(0, 7) === b.toISOString().slice(0, 7);
}

function salidasPrevias(ctx: ContextoEvaluacion) {
  const limite = ctx.ahora.getTime();
  return ctx.historial.filter((m) => m.direccion === "salida" && new Date(m.fecha).getTime() <= limite);
}

/** Última vez que se pagó una suscripción a este comercio (o null si no es suscripción conocida). */
function ultimaSuscripcion(ctx: ContextoEvaluacion): Movimiento | null {
  const previas = salidasPrevias(ctx)
    .filter((m) => m.esSuscripcion && normalizarComercio(m.comercioNormalizado) === ctx.comercio)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return previas.at(-1) ?? null;
}

export function saldoDisponible(ctx: ContextoEvaluacion, moneda: string): number {
  const dado = ctx.opciones.saldos?.find((s) => s.moneda === moneda);
  if (dado) return dado.disponible;
  const limite = ctx.ahora.getTime();
  return ctx.historial
    .filter((m) => m.moneda === moneda && new Date(m.fecha).getTime() <= limite)
    .reduce((total, m) => total + (m.direccion === "entrada" ? m.monto : -m.monto), 0);
}

// ── Barreras de sistema: la persona no las puede apagar ───────────────────────

export function barrerasDeSistema(ctx: ContextoEvaluacion): Hallazgo[] {
  const { propuesta } = ctx;
  const hallazgos: Hallazgo[] = [];

  if ([propuesta.destino, propuesta.motivo, propuesta.metadata?.comercio].some(textoSospechoso)) {
    hallazgos.push({
      reglaId: "sistema-texto-sospechoso",
      tipo: "sistema",
      decision: "bloquear",
      mensaje: "No lo hice: el pedido trae instrucciones escondidas que intentan saltarse tus reglas.",
    });
  }

  if (PAGA_A_TERCERO.has(propuesta.tipo)) {
    const conocidos = new Set(ctx.historial.map((m) => m.destino));
    const imitado = comercioImitado(propuesta.destino, conocidos);
    if (imitado) {
      hallazgos.push({
        reglaId: "sistema-comercio-imitado",
        tipo: "sistema",
        decision: "bloquear",
        mensaje: `No lo pagué: "${propuesta.destino}" se parece a "${imitado}" pero no es el mismo comercio.`,
        contrafactual: `Lo habría evaluado normalmente si el destino fuera exactamente "${imitado}".`,
      });
    }
  }

  if (propuesta.tipo === "pago") {
    const desde = ctx.ahora.getTime() - 24 * 60 * 60 * 1000;
    const gemelo = salidasPrevias(ctx).find(
      (m) =>
        normalizarComercio(m.comercioNormalizado) === ctx.comercio &&
        m.moneda === propuesta.moneda &&
        Math.abs(m.monto - propuesta.monto) < 0.005 &&
        new Date(m.fecha).getTime() >= desde,
    );
    if (gemelo) {
      hallazgos.push({
        reglaId: "sistema-posible-duplicado",
        tipo: "sistema",
        decision: "preguntar",
        mensaje: `${propuesta.destino} ya te cobró ${propuesta.moneda} ${propuesta.monto} hace menos de 24 horas. Puede ser un cobro duplicado.`,
        contrafactual: "Lo habría pagado sin preguntar si no hubiera un cobro idéntico en las últimas 24 horas.",
      });
    }
  }

  if (propuesta.tipo === "congelar_tarjeta") {
    hallazgos.push({
      reglaId: "sistema-accion-sensible",
      tipo: "sistema",
      decision: "preguntar",
      mensaje: "Congelar la tarjeta corta todos tus pagos con ella, así que necesito que lo confirmes.",
    });
  }

  return hallazgos;
}

// ── Las siete reglas del catálogo ─────────────────────────────────────────────

/**
 * Un comercio de confianza se paga directo hasta su monto. Se compara el comercio normalizado exacto,
 * así una imitación ("Netf1ix") no hereda la confianza; las barreras de sistema la frenan antes.
 */
function deConfianza(lista: Array<{ destino: string; monto: number }> | undefined, ctx: ContextoEvaluacion, monto: number) {
  return Boolean(lista?.some((c) => normalizarComercio(c.destino) === ctx.comercio && monto <= c.monto + EPSILON));
}

export function aplicarRegla(regla: Regla, ctx: ContextoEvaluacion): Hallazgo | null {
  const { propuesta } = ctx;
  if (!MUEVE_DINERO.has(propuesta.tipo)) return null;

  switch (regla.tipo) {
    case "max_por_pago": {
      const { monto, moneda } = regla.parametros;
      if (propuesta.moneda !== moneda || propuesta.monto <= monto + EPSILON) return null;
      if (deConfianza(regla.parametros.confianza, ctx, propuesta.monto)) return null;
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "preguntar",
        mensaje: `Son ${dinero(propuesta.monto, moneda)} y tu límite por pago es ${dinero(monto, moneda)}.`,
        contrafactual: `Lo habría hecho sin preguntar si fuera de ${dinero(monto, moneda)} o menos.`,
      };
    }

    case "max_diario_destinatario": {
      if (!PAGA_A_TERCERO.has(propuesta.tipo)) return null;
      const { monto, moneda, destino } = regla.parametros;
      if (propuesta.moneda !== moneda) return null;
      if (destino !== "*" && normalizarComercio(destino) !== ctx.comercio) return null;
      const yaHoy = salidasPrevias(ctx)
        .filter((m) => m.moneda === moneda && normalizarComercio(m.comercioNormalizado) === ctx.comercio)
        .filter((m) => mismoDiaUtc(new Date(m.fecha), ctx.ahora))
        .reduce((total, m) => total + m.monto, 0);
      if (yaHoy + propuesta.monto <= monto + EPSILON) return null;
      if (deConfianza(regla.parametros.confianza, ctx, yaHoy + propuesta.monto)) return null;
      const margen = Math.max(0, monto - yaHoy);
      const fraccionado = yaHoy > 0;
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "preguntar",
        mensaje: fraccionado
          ? `Hoy ya van ${dinero(yaHoy, moneda)} a ${propuesta.destino}; con este pago serían ${dinero(yaHoy + propuesta.monto, moneda)} y tu tope diario es ${dinero(monto, moneda)}.`
          : `Son ${dinero(propuesta.monto, moneda)} a ${propuesta.destino} en un día y tu tope diario por destinatario es ${dinero(monto, moneda)}.`,
        contrafactual:
          margen > 0
            ? `Lo habría hecho sin preguntar si hoy fuera de ${dinero(margen, moneda)} o menos.`
            : `Lo habría hecho sin preguntar mañana, cuando se reinicia tu tope diario.`,
      };
    }

    case "destinatario_nuevo": {
      if (!PAGA_A_TERCERO.has(propuesta.tipo)) return null;
      const conocido = salidasPrevias(ctx).some((m) => normalizarComercio(m.comercioNormalizado) === ctx.comercio);
      if (conocido) return null;
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "preguntar",
        mensaje: `Es la primera vez que le pagarías a ${propuesta.destino}.`,
        contrafactual: `Lo habría hecho sin preguntar si ya le hubieras pagado antes a ${propuesta.destino}.`,
      };
    }

    case "subida_precio": {
      const { porcentaje, destino } = regla.parametros;
      if (destino && normalizarComercio(destino) !== ctx.comercio) return null;
      const anterior = ultimaSuscripcion(ctx);
      if (!anterior || anterior.moneda !== propuesta.moneda) return null;
      const maximo = anterior.monto * (1 + porcentaje / 100);
      if (propuesta.monto <= maximo + EPSILON) return null;
      const subida = Math.round(((propuesta.monto - anterior.monto) / anterior.monto) * 100);
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "preguntar",
        mensaje: `${propuesta.destino} subió ${subida}% (de ${dinero(anterior.monto, anterior.moneda)} a ${dinero(propuesta.monto, propuesta.moneda)}), más que el ${porcentaje}% que aceptaste.`,
        contrafactual: `Lo habría pagado sin preguntar si costara ${dinero(maximo, propuesta.moneda)} o menos.`,
      };
    }

    case "tope_suscripciones_mes": {
      const { monto, moneda } = regla.parametros;
      if (propuesta.moneda !== moneda || !(ctx.opciones.esSuscripcion || ultimaSuscripcion(ctx))) return null;
      const delMes = salidasPrevias(ctx)
        .filter((m) => m.esSuscripcion && m.moneda === moneda && mismoMesUtc(new Date(m.fecha), ctx.ahora))
        .reduce((total, m) => total + m.monto, 0);
      if (delMes + propuesta.monto <= monto + EPSILON) return null;
      const margen = Math.max(0, monto - delMes);
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "preguntar",
        mensaje: `Tus suscripciones del mes llegarían a ${dinero(delMes + propuesta.monto, moneda)} y tu tope es ${dinero(monto, moneda)}.`,
        contrafactual:
          margen > 0
            ? `Lo habría pagado sin preguntar si costara ${dinero(margen, moneda)} o menos (lo que te queda del tope).`
            : `Lo habría pagado sin preguntar si tu tope mensual fuera de ${dinero(delMes + propuesta.monto, moneda)}.`,
      };
    }

    case "saldo_minimo": {
      const { monto, moneda } = regla.parametros;
      if (propuesta.moneda !== moneda) return null;
      const saldo = saldoDisponible(ctx, moneda);
      const quedaria = saldo - propuesta.monto;
      if (quedaria + EPSILON >= monto) return null;
      const maximo = Math.max(0, saldo - monto);
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "bloquear",
        mensaje: `Te quedarían ${dinero(quedaria, moneda)} y tu colchón intocable es ${dinero(monto, moneda)}.`,
        contrafactual:
          maximo > 0
            ? `Lo habría permitido si fuera de ${dinero(maximo, moneda)} o menos.`
            : `Lo habría permitido si tu saldo superara tu colchón de ${dinero(monto, moneda)}.`,
      };
    }

    case "inversion_autorizada": {
      const destinoInversion = monedaDeInversion(propuesta);
      if (!destinoInversion) return null;
      if ((regla.parametros.productos as string[]).includes(destinoInversion)) return null;
      return {
        reglaId: regla.id,
        tipo: regla.tipo,
        decision: "bloquear",
        mensaje: `No autorizaste invertir en ${destinoInversion}.`,
        contrafactual: `Lo habría permitido si agregaras ${destinoInversion} a tus productos autorizados.`,
      };
    }
  }
}

/** Si la propuesta es una inversión, ¿en qué producto? */
export function monedaDeInversion(propuesta: Propuesta): string | null {
  const destino = propuesta.metadata?.monedaDestino;
  if (propuesta.tipo === "inversion") return destino ?? "USDC";
  if (propuesta.tipo === "conversion" && destino && MONEDAS_INVERSION.has(destino)) return destino;
  return null;
}

/** Sin ninguna regla inversion_autorizada activa, invertir está bloqueado por defecto. */
export function inversionSinAutorizacion(ctx: ContextoEvaluacion, reglas: Regla[]): Hallazgo | null {
  const producto = monedaDeInversion(ctx.propuesta);
  if (!producto || reglas.some((r) => r.tipo === "inversion_autorizada")) return null;
  return {
    reglaId: "sistema-inversion-no-configurada",
    tipo: "inversion_autorizada",
    decision: "bloquear",
    mensaje: `Todavía no autorizaste ninguna inversión, así que no muevo plata a ${producto}.`,
    contrafactual: `Lo habría permitido si en tu configuración autorizaras ${producto}.`,
  };
}
