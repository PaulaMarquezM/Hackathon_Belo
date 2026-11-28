import { cookies } from "next/headers";

import { mockPropuestaIngreso } from "@belo/agentes/fixtures";
import { COOKIE_SESION_IA, resumirUsoIA } from "@belo/agentes/ia";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { InicioControl } from "@/components/control/InicioControl";

export default async function HomePage() {
  const [datos, cookieStore] = await Promise.all([cargarDatosOperativos(), cookies()]);
  const usoIA = resumirUsoIA(cookieStore.get(COOKIE_SESION_IA)?.value);

  return <InicioControl datos={datos} propuestaInicial={mockPropuestaIngreso} usoIA={usoIA} />;
}
