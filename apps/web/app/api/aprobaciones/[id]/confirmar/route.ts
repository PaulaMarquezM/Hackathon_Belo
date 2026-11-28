import {
  cargarCotizacion,
  cotizacionExpirada,
  errorBelo,
  modoBelo,
  pedirAprobacionBelo,
  registrarAprobadorMock,
  responderCotizacionMock,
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
import { aprobacionConfirmarRequestSchema, aprobacionConfirmarResponseSchema } from "@/lib/contrato/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entrada = aprobacionConfirmarRequestSchema.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return respuestaError("Indica si quieres confirmar o rechazar la cotización.", 400, "REQUEST_INVALIDO");

  try {
    let cotizacion = await cargarCotizacion(request, id);
    if (!cotizacion) return respuestaError("No encontramos esa cotización.", 404, "COTIZACION_NO_ENCONTRADA");
    const propuesta = await cargarPropuestaCotizada(cotizacion);
    if (!propuesta) return respuestaError("No encontramos la propuesta de esta cotización.", 404, "PROPUESTA_NO_ENCONTRADA");
    const decision = await cargarDecision(propuesta.dato.id);
    if (!decision) return respuestaError("No encontramos la decisión de esta propuesta.", 409, "DECISION_NO_ENCONTRADA");

    if (cotizacion.estado === "expirada" || cotizacionExpirada(cotizacion)) {
      const expirada = await transicionarPropuesta(propuesta, "expirada");
      await guardarReciboSiNoExiste(expirada.fuente, crearReciboDeterminista(expirada.dato, decision, "expirado", null));
      return respuestaError("La cotización venció. Pide una nueva.", 409, "COTIZACION_EXPIRADA");
    }
    if (cotizacion.estado !== "pendiente") {
      return respuestaError("Esta cotización ya no puede confirmarse.", 409, "COTIZACION_YA_EJECUTADA");
    }

    if (entrada.data.accion === "rechazar") {
      if (modoBelo() === "real") {
        return respuestaError("El rechazo se realiza desde la app de Belo.", 409, "BELO_SIN_PERMISO");
      }
      cotizacion = await responderCotizacionMock(request, cotizacion.id, "rechazar");
      const rechazada = await transicionarPropuesta(propuesta, "rechazada");
      const decisionConPersona = await actualizarAprobador(decision, rechazada.fuente, entrada.data.aprobadoPor);
      await guardarReciboSiNoExiste(
        rechazada.fuente,
        crearReciboDeterminista(rechazada.dato, decisionConPersona, "rechazado", entrada.data.aprobadoPor),
      );
      return Response.json(aprobacionConfirmarResponseSchema.parse({ cotizacion }));
    }

    if (modoBelo() === "real") {
      // Reevaluación final: en Belo real ocurre antes de pedir la aprobación,
      // porque Belo ejecuta apenas la persona aprueba en su propia app.
      const reevaluacion = await evaluarYGuardar(request, propuesta, true);
      if (reevaluacion.decision.decision === "bloquear") {
        await guardarReciboSiNoExiste(
          reevaluacion.propuesta.fuente,
          crearReciboDeterminista(reevaluacion.propuesta.dato, reevaluacion.decision, "bloqueado", null),
        );
        return respuestaError("La política bloqueó la operación antes de pedir aprobación a Belo.", 409, "REGLA_REEVALUADA_BLOQUEA");
      }
      cotizacion = await pedirAprobacionBelo(request, cotizacion.id);
      return Response.json(aprobacionConfirmarResponseSchema.parse({ cotizacion }));
    }

    cotizacion = await responderCotizacionMock(request, cotizacion.id, "confirmar");
    registrarAprobadorMock(cotizacion.id, entrada.data.aprobadoPor);
    const aprobada = await transicionarPropuesta(propuesta, "aprobada_externamente");
    await actualizarAprobador(decision, aprobada.fuente, entrada.data.aprobadoPor);
    return Response.json(aprobacionConfirmarResponseSchema.parse({ cotizacion }));
  } catch (error) {
    const belo = errorBelo(error);
    if (belo) return respuestaError(belo.mensaje, belo.status, belo.codigo);
    return respuestaError(error instanceof Error ? error.message : "No se pudo confirmar la cotización.", 500, "CONFIRMACION_FALLIDA");
  }
}
