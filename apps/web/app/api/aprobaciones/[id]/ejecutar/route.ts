import {
  aprobadorMock,
  cargarCotizacionMock,
  cotizacionExpirada,
  crearMovimientoMock,
  guardarCotizacionMock,
  modoBelo,
} from "@/app/api/aprobaciones/_flow";
import {
  actualizarAprobador,
  cargarDecision,
  cargarPropuesta,
  crearReciboDeterminista,
  evaluarYGuardar,
  guardarRecibo,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionEjecutarRequestSchema, aprobacionEjecutarResponseSchema } from "@/lib/contrato/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entrada = aprobacionEjecutarRequestSchema.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return respuestaError("La persona que ejecuta es obligatoria.", 400, "REQUEST_INVALIDO");

  if (modoBelo() === "real") {
    return respuestaError("En modo Belo real la operación se ejecuta en Belo; este endpoint solo consulta su estado.", 503, "BELO_NO_CONECTADO");
  }

  try {
    let cotizacion = cargarCotizacionMock(id);
    if (!cotizacion) return respuestaError("No encontramos esa cotización.", 404, "COTIZACION_NO_ENCONTRADA");
    const propuesta = await cargarPropuesta(cotizacion.propuestaId);
    if (!propuesta) return respuestaError("No encontramos la propuesta de esta cotización.", 404, "PROPUESTA_NO_ENCONTRADA");
    const decisionAnterior = await cargarDecision(propuesta.dato.id);
    if (!decisionAnterior) return respuestaError("No encontramos la decisión de esta propuesta.", 409, "DECISION_NO_ENCONTRADA");

    if (cotizacionExpirada(cotizacion)) {
      cotizacion = guardarCotizacionMock({ ...cotizacion, estado: "expirada" });
      const expirada = await transicionarPropuesta(propuesta, "expirada");
      await guardarRecibo(expirada.fuente, crearReciboDeterminista(expirada.dato, decisionAnterior, "expirado", null));
      return respuestaError("La cotización venció. Pide una nueva.", 409, "COTIZACION_EXPIRADA");
    }
    if (cotizacion.estado !== "confirmada") {
      return respuestaError("Primero confirma la cotización antes de ejecutarla.", 409, "COTIZACION_NO_CONFIRMADA");
    }

    // Reevaluación final: justo antes de transaction.approve del mock.
    const reevaluacion = await evaluarYGuardar(request, propuesta, true);
    if (reevaluacion.decision.decision === "bloquear") {
      const bloqueada = await transicionarPropuesta(reevaluacion.propuesta, "bloqueada");
      await guardarRecibo(
        bloqueada.fuente,
        crearReciboDeterminista(bloqueada.dato, reevaluacion.decision, "bloqueado", null),
      );
      return respuestaError("La política bloqueó la operación antes de ejecutarla.", 409, "REGLA_REEVALUADA_BLOQUEA");
    }

    cotizacion = guardarCotizacionMock({ ...cotizacion, estado: "ejecutada" });
    const ejecutada = await transicionarPropuesta(reevaluacion.propuesta, "ejecutada");
    const aprobadaPor = aprobadorMock(cotizacion.id) ?? entrada.data.aprobadoPor;
    const decision = await actualizarAprobador(reevaluacion.decision, ejecutada.fuente, aprobadaPor);
    const movimiento = crearMovimientoMock(ejecutada.dato);
    const recibo = await guardarRecibo(
      ejecutada.fuente,
      crearReciboDeterminista(ejecutada.dato, decision, "ejecutado", aprobadaPor),
    );
    return Response.json(aprobacionEjecutarResponseSchema.parse({ movimiento, recibo }));
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo ejecutar la operación.", 500, "EJECUCION_FALLIDA");
  }
}
