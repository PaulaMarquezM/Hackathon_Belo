import { test } from "vitest";
import { seedMovimientos, seedSaldos } from "@belo/belo/seed";
import { ejecutarSimulacion, detectarAlertas, evaluar } from "@belo/motor";
import { proponerReglasDeterminista, ID_REGLA } from "@/app/(onboarding)/_lib/reglas";
import { mockDilemas, mockRespuestasPorDefecto } from "@/lib/contrato/mocks";
test("revisar", () => {
  console.log("movs", seedMovimientos.length, "saldos", JSON.stringify(seedSaldos));
  const borrador = proponerReglasDeterminista(mockRespuestasPorDefecto, mockDilemas);
  console.log(borrador.reglas.map(r => r.tipo + JSON.stringify(r.parametros)).join("\n"));
  const sim = ejecutarSimulacion(borrador.reglas, [...seedMovimientos]);
  console.log("sim", sim.permitidas, sim.preguntadas, sim.bloqueadas);
  for (const c of sim.casos.filter(c => c.resultado.decision !== "permitir")) console.log(c.resultado.decision, c.propuesta?.creadaEn.slice(0,10), c.propuesta?.destino, c.propuesta?.monto, "|", c.resultado.explicacion);
  console.log(JSON.stringify(detectarAlertas([...seedMovimientos]).map(a=>[a.tipo,a.movimientoId,a.explicacion])));
  const p = { id:"p1", tipo:"conversion", destino:"Conversión a USDC", monto:180, moneda:"USD", motivo:"Excedente del ingreso", agente:"ahorro_inversion", creadaEn:"2026-11-28T15:00:00.000Z", estado:"pendiente_evaluacion", metadata:{monedaDestino:"USDC"} } as const;
  console.log("usdc180", JSON.stringify(evaluar(p as any, borrador.reglas.map(r=>({...r,activa:true})), [...seedMovimientos])));
});
