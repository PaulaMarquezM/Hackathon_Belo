import {
  aprobadorMock,
  cargarCotizacion,
  cotizacionExpirada,
  crearMovimientoMock,
  errorBelo,
  ejecutarCotizacionMock,
  modoBelo,
} from "@/app/api/aprobaciones/_flow";
import {
  actualizarAprobador,
  cargarDecision,
  cargarPropuestaCotizada,
  crearReciboDeterminista,
  evaluarYGuardar,
  guardarReciboSiNoExiste,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionEjecutarRequestSchema, aprobacionEjecutarResponseSchema } from "@/lib/contrato/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entrada = aprobacionEjecutarRequestSchema.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return respuestaError("La persona que ejecuta es obligatoria.", 400, "REQUEST_INVALIDO");

  try {
    const cotizacion = await cargarCotizacion(request, id);
    if (!cotizacion) return respuestaError("No encontramos esa cotización.", 404, "COTIZACION_NO_ENCONTRADA");
    const propuesta = await cargarPropuestaCotizada(cotizacion);
    if (!propuesta) return respuestaError("No encontramos la propuesta de esta cotización.", 404, "PROPUESTA_NO_ENCONTRADA");
    const decisionAnterior = await cargarDecision(propuesta.dato.id);
    if (!decisionAnterior) return respuestaError("No encontramos la decisión de esta propuesta.", 409, "DECISION_NO_ENCONTRADA");

    if (cotizacion.estado === "expirada" || cotizacionExpirada(cotizacion)) {
      const expirada = await transicionarPropuesta(propuesta, "expirada");
      await guardarReciboSiNoExiste(expirada.fuente, crearReciboDeterminista(expirada.dato, decisionAnterior, "expirado", null));
      return respuestaError("La cotización venció. Pide una nueva.", 409, "COTIZACION_EXPIRADA");
    }

    if (modoBelo() === "real") {
      if (cotizacion.estado !== "ejecutada") {
        return respuestaError("Belo ejecuta la operación desde su app. Esperamos la confirmación allí.", 409, "COTIZACION_NO_CONFIRMADA");
      }
      const ejecutada = await transicionarPropuesta(propuesta, "ejecutada");
      const decision = await actualizarAprobador(decisionAnterior, ejecutada.fuente, "Belo");
      const movimiento = crearMovimientoMock(ejecutada.dato);
      const recibo = await guardarReciboSiNoExiste(
        ejecutada.fuente,
        crearReciboDeterminista(ejecutada.dato, decision, "ejecutado", "Belo"),
      );
      return Response.json(aprobacionEjecutarResponseSchema.parse({ movimiento, recibo }));
    }

    if (cotizacion.estado !== "confirmada") {
      return respuestaError("Primero confirma la cotización antes de ejecutarla.", 409, "COTIZACION_NO_CONFIRMADA");
    }

    // Reevaluación final: justo antes de transaction.approve del mock.
    const reevaluacion = await evaluarYGuardar(request, propuesta, true);
    if (reevaluacion.decision.decision === "bloquear") {
      const bloqueada = await transicionarPropuesta(reevaluacion.propuesta, "bloqueada");
      await guardarReciboSiNoExiste(
        bloqueada.fuente,
        crearReciboDeterminista(bloqueada.dato, reevaluacion.decision, "bloqueado", null),
      );
      return respuestaError("La política bloqueó la operación antes de ejecutarla.", 409, "REGLA_REEVALUADA_BLOQUEA");
    }

    const resultadoBelo = await ejecutarCotizacionMock(
      request,
      { cotizacionId: cotizacion.id, aprobadoPor: entrada.data.aprobadoPor },
      () => true,
    );
    const ejecutada = await transicionarPropuesta(reevaluacion.propuesta, "ejecutada");
    const aprobadaPor = aprobadorMock(resultadoBelo.cotizacion.id) ?? entrada.data.aprobadoPor;
    const decision = await actualizarAprobador(reevaluacion.decision, ejecutada.fuente, aprobadaPor);
    const movimiento = resultadoBelo.movimiento;
    const recibo = await guardarReciboSiNoExiste(
      ejecutada.fuente,
      crearReciboDeterminista(ejecutada.dato, decision, "ejecutado", aprobadaPor),
    );
    return Response.json(aprobacionEjecutarResponseSchema.parse({ movimiento, recibo }));
  } catch (error) {
    const belo = errorBelo(error);
    if (belo) return respuestaError(belo.mensaje, belo.status, belo.codigo);
    return respuestaError(error instanceof Error ? error.message : "No se pudo ejecutar la operación.", 500, "EJECUCION_FALLIDA");
  }
}
