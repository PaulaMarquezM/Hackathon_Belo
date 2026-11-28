import { cookies } from "next/headers";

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
  const decisionInicial = propuestaInicial ? await cargarDecision(propuestaInicial.id) : null;
  const usoIA = resumirUsoIA(cookieStore.get(COOKIE_SESION_IA)?.value);

  return <InicioControl datos={datos} decisionInicial={decisionInicial} propuestaInicial={propuestaInicial} usoIA={usoIA} />;
}
