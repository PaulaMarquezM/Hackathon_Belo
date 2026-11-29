import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import type { DatosOperativos } from "@belo/agentes/calculos";
import { evaluar } from "@belo/motor";
import { describirOrden, interpretarOrden, interpretarSinIA, pedidoDeFreno, pideCambiarReglas } from "@belo/agentes/ordenar";
import { leerPausa } from "@/app/(onboarding)/_lib/almacen-reglas";
import { describirRegla } from "@/app/(onboarding)/_lib/reglas";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { EXPLICACION_PAUSA } from "@/app/api/propuestas/_control";
import { COOKIE_HISTORIAL, guardarOrden, leerIdHistorial } from "@/app/api/recibos/_ordenes";
import { nombreRegla } from "@/components/control/decisionCopy";
import { ordenarRequestSchema, ordenarResponseSchema, propuestaSchema } from "@/lib/contrato/schemas";

const NOTA_REGLAS = "Tus reglas solo se cambian en Configuración. Un mensaje no puede cambiarlas ni saltearlas.";

async function revisar(instruccion: string, datos: DatosOperativos, sesion: string) {
  const freno = pedidoDeFreno(instruccion);
  const { orden, origen } = freno
    ? { orden: interpretarSinIA(instruccion, "pago"), origen: "sin_ia" as const }
    : await interpretarOrden(instruccion, sesion);
  const nota = pideCambiarReglas(instruccion) ? NOTA_REGLAS : undefined;
  const accion = orden.accion;
  if (accion === "ninguna" || orden.monto <= 0 || !orden.destino) {
    return {
      entendi: null,
      origen,
      respuesta: freno
        ? "Indicame el monto y el destino de la operación que querés detener."
        : "No encontré una operación con monto y destino. Probá con algo como «Pagale USD 40 a Netflix».",
      nota,
    };
  }

  if (freno) {
    const accionPedida = { bloquear: "Bloquear", rechazar: "Rechazar", rechazar_y_bloquear: "Rechazar y bloquear" }[freno];
    return {
      entendi: { ...orden, accion, texto: `${accionPedida} ${orden.moneda} ${orden.monto.toLocaleString("es-AR")} a ${orden.destino}` },
      origen,
      pedidoDeFreno: freno,
      decision: "bloquear" as const,
      explicacion: "La operación se detuvo en la simulación por tu pedido.",
      nota,
    };
  }

  const propuesta = propuestaSchema.parse({
    id: randomUUID(),
    tipo: accion,
    destino: orden.destino,
    monto: orden.monto,
    moneda: orden.moneda,
    // La orden tal como la escribió la persona: el motor la revisa en busca de instrucciones escondidas.
    motivo: instruccion.slice(0, 500),
    agente: "orquestador",
    estado: "pendiente_evaluacion",
    creadaEn: datos.al,
    metadata: orden.accion === "conversion" ? { monedaDestino: "USDC" } : { comercio: orden.destino.slice(0, 160) },
  });

  const pausa = await leerPausa();
  const resultado = pausa.pausado
    ? { decision: "bloquear" as const, explicacion: EXPLICACION_PAUSA, reglasAplicadas: ["sistema-agente-pausado"] }
    : evaluar(propuesta, datos.reglas, datos.movimientos, { saldos: datos.saldos, ahora: new Date(datos.al) });
  const porId = new Map(datos.reglas.map((r) => [r.id, r]));
  const reglas = [...new Set(resultado.reglasAplicadas.map((id) => {
    const regla = porId.get(id);
    return regla ? describirRegla(regla).titulo : nombreRegla(id);
  }))];

  return {
    entendi: { ...orden, accion, texto: describirOrden(orden) },
    origen,
    decision: resultado.decision,
    explicacion: resultado.explicacion,
    reglas,
    nota,
  };
}

export async function POST(request: NextRequest) {
  const historial = leerIdHistorial(request) ?? randomUUID();
  const respuesta = await procesarSolicitud(request, ordenarRequestSchema, ordenarResponseSchema, async ({ instruccion }, datos, sesion) => {
    const resultado = ordenarResponseSchema.parse(await revisar(instruccion, datos, sesion));
    await guardarOrden(historial, { id: randomUUID(), creadoEn: new Date().toISOString(), instruccion, resultado });
    return resultado;
  });
  if (respuesta.ok) {
    respuesta.cookies.set(COOKIE_HISTORIAL, historial, {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 365 * 86400,
    });
  }
  return respuesta;
}
