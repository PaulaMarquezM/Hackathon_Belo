import { cookies } from "next/headers";

import { evaluar } from "@belo/motor";
import { mockPropuestaIngreso } from "@belo/agentes/fixtures";
import { COOKIE_SESION_IA, resumirUsoIA } from "@belo/agentes/ia";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { cargarDecision, cargarPropuestaDemo } from "@/app/api/propuestas/_control";
import { InicioControl } from "@/components/control/InicioControl";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [datos, cookieStore, propuestaInicial] = await Promise.all([
    cargarDatosOperativos(),
    cookies(),
    process.env.BELO_MODE === "real" ? null : cargarPropuestaDemo(mockPropuestaIngreso),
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
  const usoIA = resumirUsoIA(cookieStore.get(COOKIE_SESION_IA)?.value);

  return <InicioControl datos={datos} decisionInicial={decisionInicial} propuestaInicial={propuestaInicial} usoIA={usoIA} />;
}
