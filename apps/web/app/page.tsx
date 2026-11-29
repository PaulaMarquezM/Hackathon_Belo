import { evaluar } from "@belo/motor";
import { mockPropuestaIngreso } from "@belo/agentes/fixtures";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { cargarDecision, cargarPropuestaDemo } from "@/app/api/propuestas/_control";
import { leerPausa } from "@/app/(onboarding)/_lib/almacen-reglas";
import { InicioControl } from "@/components/control/InicioControl";
import { comerciosDeConfianza, sugerirConfianza } from "@/lib/confianza";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const [datos, propuestaInicial, pausa] = await Promise.all([
    cargarDatosOperativos(),
    process.env.BELO_MODE === "real" ? null : cargarPropuestaDemo(mockPropuestaIngreso),
    leerPausa(),
  ]);
  let decisionInicial = propuestaInicial ? await cargarDecision(propuestaInicial.id) : null;
  if (propuestaInicial && decisionInicial && ["borrador", "pendiente_evaluacion", "requiere_revision", "apta_para_cotizar"].includes(propuestaInicial.estado)) {
    const vigente = evaluar(propuestaInicial, datos.reglas, datos.movimientos, { saldos: datos.saldos, ahora: new Date(datos.al) });
    // Una decisión anterior solo se muestra si sigue describiendo las reglas actuales.
    const anteriores = decisionInicial.reglasAplicadas;
    if (vigente.decision !== decisionInicial.decision || vigente.explicacion !== decisionInicial.explicacion
      || vigente.reglasAplicadas.length !== anteriores.length || vigente.reglasAplicadas.some(id => !anteriores.includes(id))) {
      decisionInicial = null;
    }
  }

  // Una propuesta ya decidida vive en Recibos: Propuestas solo muestra lo que espera tu OK.
  const terminada = propuestaInicial && ["ejecutada", "rechazada", "bloqueada", "cancelada"].includes(propuestaInicial.estado);

  return (
    <InicioControl
      pestanaInicial={ver === "propuestas" ? "propuestas" : "inicio"}
      datos={datos}
      decisionInicial={terminada ? null : decisionInicial}
      propuestaInicial={terminada ? null : propuestaInicial}
      modoDemo={process.env.BELO_MODE !== "real"}
      pausa={pausa}
      sugerenciasConfianza={datos.problemaHistorial ? [] : sugerirConfianza(datos.reglas, datos.movimientos)}
      confiables={comerciosDeConfianza(datos.reglas)}
    />
  );
}
