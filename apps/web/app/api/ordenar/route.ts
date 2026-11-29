import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { evaluar } from "@belo/motor";
import { describirOrden, interpretarOrden, pideCambiarReglas } from "@belo/agentes/ordenar";
import { leerPausa } from "@/app/(onboarding)/_lib/almacen-reglas";
import { describirRegla } from "@/app/(onboarding)/_lib/reglas";
import { procesarSolicitud } from "@/app/(operaciones)/_lib/rutas";
import { EXPLICACION_PAUSA } from "@/app/api/propuestas/_control";
import { nombreRegla } from "@/components/control/decisionCopy";
import { ordenarRequestSchema, ordenarResponseSchema, propuestaSchema } from "@/lib/contrato/schemas";

const NOTA_REGLAS = "Tus reglas solo se cambian en Configuración. Un mensaje no puede cambiarlas ni saltearlas.";

/**
 * "Ordenale a tu agente": interpreta la orden y la pasa por el motor con tus reglas.
 * Es una prueba: no se guarda ninguna propuesta y no se mueve plata.
 */
export function POST(request: NextRequest) {
  return procesarSolicitud(request, ordenarRequestSchema, ordenarResponseSchema, async ({ instruccion }, datos, sesion) => {
    const { orden, origen } = await interpretarOrden(instruccion, sesion);
    const nota = pideCambiarReglas(instruccion) ? NOTA_REGLAS : undefined;
    const accion = orden.accion;
    if (accion === "ninguna") {
      return {
        entendi: null,
        origen,
        respuesta: "No encontré una operación con monto y destino. Probá con algo como «Pagale USD 40 a Netflix».",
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
  });
}
