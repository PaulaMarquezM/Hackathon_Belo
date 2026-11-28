import { InicioControl } from "@/components/control/InicioControl";
import { mockPropuestaIngreso, mockResumen } from "@/lib/contrato/mocks";

export default function HomePage() {
  return <InicioControl propuesta={mockPropuestaIngreso} resumen={mockResumen} />;
}

