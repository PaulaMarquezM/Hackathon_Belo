import { mockPropuestaIngreso } from "@belo/agentes/fixtures";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { cargarDecision, cargarPropuestaDemo } from "@/app/api/propuestas/_control";
import { InicioControl } from "@/components/control/InicioControl";

// Datos de la cuenta y propuestas: se leen en cada visita, nunca en el build.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [datos, propuestaInicial] = await Promise.all([
    cargarDatosOperativos(),
    cargarPropuestaDemo(mockPropuestaIngreso),
  ]);
  const decisionInicial = await cargarDecision(propuestaInicial.id);

  return <InicioControl datos={datos} decisionInicial={decisionInicial} propuestaInicial={propuestaInicial} />;
}
