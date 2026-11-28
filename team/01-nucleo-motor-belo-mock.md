# Slice 1 — Núcleo Determinista y Belo Mock

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md).

## 🎯 Tu misión en una frase

Construir la fuente de verdad segura del producto: un historial simulado de 90 días, un motor de reglas puro y probado, detecciones de riesgo, simulación reproducible y el servidor MCP de Belo que cotiza y ejecuta solo operaciones ya confirmadas.

## 📦 Contexto del producto

Belo Permisos ayuda a una persona a delegar tareas financieras sin delegar el control. Los otros slices necesitan que tus resultados sean deterministas: una regla debe dar la misma decisión en el simulador, en la pantalla de aprobación y justo antes de ejecutar.

Tu módulo no es un backend genérico ni una IA. Es la barrera que hace creíble el producto ante el jurado. Si el modelo dice “conviene mover USD 180”, eso no vale hasta que evaluar() comprueba límites, saldo y autorización. Si hay ejecución, la operación debe pasar por una cotización temporal y una confirmación simulada igual que la experiencia Belo.

---

## 🧠 Prompt listo para Codex / Claude Code

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo. El agente debe implementar solo este slice; no debe rediseñar el contrato ni tocar archivos de otros owners.

~~~text
ROL
Eres un ingeniero senior de backend y sistemas deterministas construyendo el módulo
“Núcleo Determinista y Belo Mock” de Belo Permisos. Trabajas con TypeScript en un
monorepo Next.js compartido por cuatro personas. Tu prioridad no es producir una
IA llamativa: es garantizar que ninguna propuesta monetaria salte las reglas, la
cotización o la aprobación.

CONTEXTO OBLIGATORIO
Antes de escribir código, lee por completo:
- apps/web/lib/contrato/types.ts
- apps/web/lib/contrato/schemas.ts
- apps/web/lib/contrato/mocks.ts
- docs/CONTRATO_DATOS.md
- docs/ARQUITECTURA.md

Esos archivos son fuente de verdad. No los modifiques sin avisar y no declares tipos
duplicados. Trabajas exclusivamente en:
- packages/motor/
- packages/belo-mock/
- apps/web/app/api/mcp/
- apps/web/app/api/motor/
- apps/web/app/(nucleo)/
- apps/web/components/nucleo/

OBJETIVO FUNCIONAL P0 — debe funcionar para la demo
1. Crear seed.json de un freelancer con USD, ARS y USDC, con 90 días de actividad:
   supermercado, transporte, restaurantes, Netflix, Spotify y un SaaS de trabajo.
   Debe incluir estos casos plantados y reconocibles: Netflix sube 20%, un cobro
   duplicado con mismo comercio/monto dentro de 24 horas, un comercio nuevo y un
   ingreso de USD 800. No uses ningún dato real.
2. Implementar packages/motor/evaluar(propuesta, reglas, historial) como función
   pura. Implementa exactamente siete reglas:
   max_por_pago, max_diario_destinatario, destinatario_nuevo, subida_precio,
   tope_suscripciones_mes, saldo_minimo e inversion_autorizada.
   El orden obligatorio es bloquear primero, luego preguntar y finalmente permitir.
   Devuelve ResultadoEvaluacion con decision, reglasAplicadas y explicacion.
3. Crear detección determinista:
   - duplicado: mismo comercio normalizado y mismo monto dentro de 24 horas;
   - comercio nuevo: comercio que no existe en el historial previo.
   Devuelve AlertaSeguridad y, cuando corresponda, Propuesta de congelar tarjeta.
4. Implementar ejecutarSimulacion(reglas, movimientos) reutilizando exactamente
   evaluar(). Debe devolver contadores permitidas/preguntadas/bloqueadas y la lista
   de casos trazables; no copies lógica de reglas en el simulador.
5. Implementar Belo Mock con SDK MCP TypeScript y siete herramientas:
   auth.sign_in, account.balances, account.activity, account.yields, exchange.fx,
   card.manage y transaction.approve.
   Las cuatro primeras son solo lectura. exchange.fx y card.manage emiten una
   CotizacionOperacion con approvalUrl temporal de 15 minutos. transaction.approve
   solo ejecuta una cotización confirmada, no vencida y no usada.
6. Exponer POST /api/mcp con transporte MCP y POST /api/motor/evaluar,
   POST /api/motor/simular con requests/responses validados por Zod.
7. Antes de transaction.approve, recibe del flujo de Slice 4 una reevaluación final.
   Si el resultado bloquea, devuelve McpError REGLA_REEVALUADA_BLOQUEA y no escribe
   movimiento. Si ejecuta, agrega Movimiento simulado y devuelve datos necesarios
   para que Slice 4 genere Recibo.
8. Escribir pruebas Vitest de las siete reglas, prioridad, detección de duplicado,
   comercio nuevo, simulación, vencimiento a 15 minutos y prohibición de doble
   ejecución de cotización.

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
9. Página de diagnóstico simple para visualizar el resultado de evaluar() con una
   Propuesta fixture y las reglas activas.
10. Endpoint/adaptador de salud del Mock para que la demo muestre que usa datos
    simulados, no una cuenta real.

FUERA DE ALCANCE
- Dilemas, confirmación de reglas y la UI principal del simulador: Slice 2.
- Prompts, orquestar(), resumen y chat: Slice 3.
- Supabase, tarjeta Aprobar/Revisar, página de approvalUrl, recibos y navegación
  global: Slice 4.
- Login real, OAuth real de Belo, email u OTP real, movimientos de dinero reales.
- Recomendaciones de inversión o cálculos hechos por IA.

ENDPOINTS QUE IMPLEMENTAS
- POST /api/mcp
- POST /api/motor/evaluar
- POST /api/motor/simular

REQUISITOS TÉCNICOS
- packages/motor no importa Next.js, Supabase, SDK IA ni MCP. Sus funciones son
  puras y reciben objetos planos.
- Normaliza el comercio antes de comparar duplicados; conserva el valor visible en
  destino para la interfaz.
- El saldo mínimo se calcula después de considerar la salida propuesta en la misma
  moneda; no asumas conversiones implícitas.
- Las reglas aplicadas deben ser ids del contrato y la explicación debe construirse
  desde datos deterministas, no desde un modelo.
- approvalUrl debe llevar token de un solo uso, propuesta, vencimiento y estado.
  No aceptes una cotización pendiente, expirada, rechazada o ejecutada.
- Llena en el primer commit los fixtures de tu dominio: mockMovimientos90Dias,
  mockSaldos, mockReglas, mockResultadoSimulacion y mockCotizacion.
- Usa un reloj inyectable o controlable en pruebas para no depender de Date.now.

CRITERIOS DE ACEPTACIÓN
- Las siete reglas tienen prueba positiva y negativa; la prioridad bloquear →
  preguntar → permitir está probada.
- El mismo input da el mismo ResultadoEvaluacion en el endpoint y simulador.
- Una cotización muestra approvalUrl y vence a los 15 minutos.
- transaction.approve no puede ejecutarse sin confirmación, dos veces ni después
  del vencimiento.
- El dataset permite reproducir el ingreso USD 800, Netflix +20%, duplicado y
  comercio nuevo que usa la demo.
- pnpm test y el arranque de la app siguen funcionando con tu rama integrada.

ENTREGABLE
Código funcional en feature/slice-1-nucleo-belo-mock, tests Vitest verdes, fixtures
publicados desde Día 1 y merges pequeños a main cada 2–3 horas. Entrega también una
nota corta en el PR indicando qué casos del seed corresponden al guion de demo.
~~~

---

## ✅ Checklist humano

- [ ] Leer contrato, arquitectura y workflow antes de crear archivos.
- [ ] Diseñar seed.json de 90 días y documentar ids de los cuatro casos de demo.
- [ ] Crear catálogo cerrado de siete reglas con tests antes de construir MCP.
- [ ] Implementar evaluar() y confirmar el orden de prioridad en Vitest.
- [ ] Implementar detección de duplicado y comercio nuevo sin IA.
- [ ] Implementar simulador como bucle sobre evaluar(), no como reglas paralelas.
- [ ] Publicar mocks de movimientos, saldos, reglas, simulación y cotización en el primer merge.
- [ ] Registrar las siete herramientas MCP con schemas de request/response.
- [ ] Probar cotización pendiente, confirmada, rechazada, vencida y doble ejecución.
- [ ] Entregar a Slice 4 una forma clara de invocar cotizar y transaction.approve con reevaluación final.

## 🔗 Cómo te conectas con los demás slices

- **Slice 2** consume el catálogo, mockReglas y POST /api/motor/simular. No debe copiar lógica de evaluación en la interfaz.
- **Slice 3** lee saldos y movimientos del Mock; usa tus alertas deterministas como hechos y solo redacta su explicación.
- **Slice 4** llama evaluar() antes de cotizar y justo antes de ejecutar. Recibe de tu Mock CotizacionOperacion y TransactionApproveResponse para completar estado y recibo.
- **Todos** usan tus fixtures para no depender de Supabase ni de una llamada MCP mientras desarrollan.

## 🏁 Definition of Done

- [ ] Demo de evaluación muestra las tres decisiones y sus reglas aplicadas.
- [ ] Simulación sobre 90 días muestra conteos y casos trazables.
- [ ] Ingreso USD 800 puede llegar a una Propuesta y cotización simulada.
- [ ] Duplicado y comercio nuevo se detectan desde el seed sin ayuda de IA.
- [ ] Una approvalUrl expirada o no confirmada no permite ejecución.
- [ ] Siete reglas, prioridad y no doble ejecución están cubiertas por pruebas verdes.
