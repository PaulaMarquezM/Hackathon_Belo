# Slice 1 — Núcleo Determinista y Belo (MCP real + Mock)

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md) · [../docs/MCP_BELO.md](../docs/MCP_BELO.md).

## 📍 Estado al cierre (28 nov 2026)

- ✅ **Motor** `evaluar()`: siete reglas, orden bloquear → preguntar → permitir. 20 tests.
- ✅ **Datos:** seed de 90 días (110 pagos) y simulador con el mismo motor.
- ✅ **Belo:**
  - adapter real del MCP con OAuth y PKCE, y adapter mock, con la misma interfaz;
  - tope `BELO_MONTO_MAX_REAL`;
  - 26 tests.
- ✅ **Modo ataque** (`/nucleo`): 6/6 ataques frenados y 2.000 intentos al azar sin fallas.
- ⏳ **P1:** `POST /api/mcp` sigue como placeholder.
- ⚠️ **Belo en Vercel:** rechaza el dominio para OAuth (`invalid_redirect_uri`), así que Vercel corre en mock.
- Estado general y escala: [docs/ESTADO_Y_ESCALA.md](../docs/ESTADO_Y_ESCALA.md).

## 🎯 Tu misión en una frase

Construir la fuente de verdad segura del producto: un historial simulado de 90 días, un motor de reglas puro y probado, detecciones de riesgo, simulación reproducible y el adapter de Belo: cliente del MCP real (`https://b2b.belo.app/mcp`, OAuth) y un Belo Mock de respaldo con la misma interfaz.

## 📦 Contexto del producto

AgenticAIX4Belo ayuda a una persona a delegar tareas financieras sin delegar el control. Los otros slices necesitan que tus resultados sean deterministas: una regla debe dar la misma decisión en el simulador, en la pantalla de aprobación y justo antes de ejecutar.

Tu módulo no es un backend genérico ni una IA. Es la barrera que hace creíble el producto ante el jurado. Si el modelo dice “conviene mover USD 180”, eso no vale hasta que evaluar() comprueba límites, saldo y autorización. Si hay ejecución, la operación pasa por una cotización de Belo y la persona la aprueba en la app de Belo; en modo mock, ese paso se simula igual.

---

## 🧠 Prompt listo para Codex

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo. El agente debe implementar solo este slice; no debe rediseñar el contrato ni tocar archivos de otros owners.

~~~text
ROL
Eres un ingeniero senior de backend y sistemas deterministas construyendo el módulo
“Núcleo Determinista y Belo” de AgenticAIX4Belo. Trabajas con TypeScript en un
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
- docs/MCP_BELO.md

Esos archivos son fuente de verdad. No los modifiques sin avisar y no declares tipos
duplicados. Trabajas exclusivamente en:
- packages/motor/
- packages/belo/
- apps/web/app/api/belo/
- apps/web/app/api/mcp/ (solo P1)
- apps/web/app/api/motor/
- apps/web/app/(nucleo)/
- apps/web/components/nucleo/

OBJETIVO FUNCIONAL P0 — debe funcionar para la demo
1. Crear seed.json de un freelancer con USD, ARS y USDC, con 90 días de actividad:
   supermercado, transporte, restaurantes, Netflix, Spotify y un SaaS de trabajo.
   Debe incluir estos casos plantados y reconocibles: Netflix sube 20%, un cobro
   duplicado con mismo comercio/monto dentro de 24 horas, un comercio nuevo y un
   ingreso de USD 800. No uses ningún dato real. account.yields del mock devuelve
   una tasa de referencia de USDC del 3% anual, marcada como variable.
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
5. PRIMERA HORA: conectar el MCP real de Belo desde un cliente MCP, listar sus
   herramientas y completar el inventario de docs/MCP_BELO.md §7 (nombre, permiso,
   input y forma del output, sin datos personales). Avisar en el chat.
6. Crear packages/belo con la interfaz BeloAdapter (docs/MCP_BELO.md §3) y dos
   implementaciones, elegidas por BELO_MODE=real|mock (por defecto mock):
   - mock: seed.json, saldos, movimientos, exchange.fx y card.manage que emiten
     CotizacionOperacion con approvalUrl de 15 minutos hacia /aprobar/[token], y
     transaction.approve que solo ejecuta una cotización confirmada, no vencida y
     no usada.
   - real: cliente del SDK MCP TypeScript (transporte HTTP streamable) contra
     https://b2b.belo.app/mcp. Traduce las herramientas reales de saldos,
     movimientos, convertir y transferir a los tipos del contrato, validando cada
     respuesta con Zod. estadoCotizacion consulta si la persona ya confirmó en Belo.
     Rechaza montos por encima de BELO_MONTO_MAX_REAL con MONTO_SUPERA_TOPE_REAL.
7. Implementar OAuth con registro dinámico y PKCE (OAuthClientProvider del SDK):
   GET /api/belo/conectar, GET /api/belo/oauth/callback y GET /api/belo/estado.
   Los tokens viven solo en servidor (cookie httpOnly cifrada o memoria del proceso).
   Errores de Belo se traducen a BELO_NO_CONECTADO, BELO_SIN_PERMISO o
   BELO_RATE_LIMIT.
8. Exponer POST /api/motor/evaluar y POST /api/motor/simular con requests/responses
   validados por Zod.
9. En modo mock, antes de transaction.approve recibe del flujo de Slice 4 una
   reevaluación final; si bloquea, devuelve REGLA_REEVALUADA_BLOQUEA y no escribe
   movimiento. En modo real no existe ese paso: Belo ejecuta cuando la persona
   confirma, así que Slice 4 reevalúa antes de mostrar el link.
10. Escribir pruebas Vitest de las siete reglas, prioridad, detección de duplicado,
   comercio nuevo, simulación, vencimiento a 15 minutos, prohibición de doble
   ejecución en el mock, tope BELO_MONTO_MAX_REAL y traducción de respuestas reales
   (con fixtures sin datos personales; los tests no llaman al MCP real).

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
11. Página de diagnóstico simple para visualizar el resultado de evaluar() con una
   Propuesta fixture y las reglas activas.
12. Exponer el Belo Mock como servidor MCP por POST /api/mcp.
13. Mostrar alcancías reales de la cuenta en el resumen.

FUERA DE ALCANCE
- Dilemas, confirmación de reglas y la UI principal del simulador: Slice 2.
- Prompts, orquestar(), resumen y chat: Slice 3.
- Supabase, tarjeta Aprobar/Revisar, página de approvalUrl, recibos y navegación
  global: Slice 4.
- Login o usuarios propios de la app. La única identidad es el OAuth de Belo.
- Ejecutar operaciones sin la confirmación de la persona en Belo, o con montos
  por encima de BELO_MONTO_MAX_REAL.
- Envolver herramientas de Belo que la demo no usa (pix, contactos, cripto).
- Recomendaciones de inversión o cálculos hechos por IA.

ENDPOINTS QUE IMPLEMENTAS
- GET /api/belo/conectar
- GET /api/belo/oauth/callback
- GET /api/belo/estado
- POST /api/motor/evaluar
- POST /api/motor/simular

REQUISITOS TÉCNICOS
- packages/motor no importa Next.js, Supabase, SDK IA ni MCP. Sus funciones son
  puras y reciben objetos planos.
- Solo packages/belo/src/real importa el SDK de MCP. Nadie más habla con Belo
  directamente.
- Ningún token, mail, saldo real ni CVU aparece en logs, fixtures, tests o commits.
- Normaliza el comercio antes de comparar duplicados; conserva el valor visible en
  destino para la interfaz.
- El saldo mínimo se calcula después de considerar la salida propuesta en la misma
  moneda; no asumas conversiones implícitas.
- Las reglas aplicadas deben ser ids del contrato y la explicación debe construirse
  desde datos deterministas, no desde un modelo.
- En mock, approvalUrl lleva token de un solo uso, propuesta, vencimiento y estado,
  y no se acepta una cotización pendiente, expirada, rechazada o ejecutada. En real,
  approvalUrl es el link que devuelve Belo, sin modificar.
- Llena en el primer commit los fixtures de tu dominio: mockMovimientos90Dias,
  mockSaldos, mockReglas, mockResultadoSimulacion y mockCotizacion (con origen e
  idExterno de la v2 del contrato).
- Usa un reloj inyectable o controlable en pruebas para no depender de Date.now.

CRITERIOS DE ACEPTACIÓN
- Las siete reglas tienen prueba positiva y negativa; la prioridad bloquear →
  preguntar → permitir está probada.
- El mismo input da el mismo ResultadoEvaluacion en el endpoint y simulador.
- Una cotización muestra approvalUrl y vence a los 15 minutos, en real y en mock.
- En mock, transaction.approve no puede ejecutarse sin confirmación, dos veces ni
  después del vencimiento.
- En real, conectar Belo, ver saldos y cotizar una conversión de monto chico
  funciona desde la app, y el estado pasa a ejecutada tras confirmar en Belo.
- Cambiar BELO_MODE no obliga a tocar código de otros slices.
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
- [ ] Incluir en el mock la tasa de referencia USDC del 3% anual (account.yields).
- [ ] Adapter real: tasas desde `yield.rate` de belo_get_balances y precio de conversión desde belo_preview_swap, reutilizado hasta su vencimiento (docs/MCP_BELO.md §7.2). En mock, precios y tasas fijos para USDC, USDT, BTC, ETH, SOL y XAU₮.
- [ ] Confirmar con un preview qué pares existen para llegar a USDC (por ejemplo USDT/USDC o ARGt).
- [ ] Crear catálogo cerrado de siete reglas con tests antes de construir MCP.
- [ ] Implementar evaluar() y confirmar el orden de prioridad en Vitest.
- [ ] Implementar detección de duplicado y comercio nuevo sin IA.
- [ ] Implementar simulador como bucle sobre evaluar(), no como reglas paralelas.
- [ ] Publicar mocks de movimientos, saldos, reglas, simulación y cotización en el primer merge.
- [ ] Conectar el MCP real y completar el inventario de herramientas en docs/MCP_BELO.md §7.
- [ ] Crear BeloAdapter con implementaciones real y mock, elegidas por BELO_MODE.
- [ ] Implementar OAuth (conectar, callback, estado) con tokens solo en servidor.
- [ ] Probar en mock: cotización pendiente, confirmada, rechazada, vencida y doble ejecución.
- [ ] Probar en real con monto chico: cotizar, confirmar en Belo, ver estado ejecutada.
- [ ] Entregar a Slice 4 una forma clara de cotizar y consultar el estado en ambos modos.

## 🔗 Cómo te conectas con los demás slices

- **Slice 2** consume el catálogo, mockReglas y POST /api/motor/simular. No debe copiar lógica de evaluación en la interfaz.
- **Slice 3** lee saldos y movimientos del adapter (seed para el historial, saldos reales si hay conexión); usa tus alertas deterministas como hechos y solo redacta su explicación.
- **Slice 4** llama evaluar() antes de cotizar y antes de pedir la aprobación a Belo. Recibe de tu adapter CotizacionOperacion y estadoCotizacion (y TransactionApproveResponse en mock) para completar estado y recibo. También pone el botón "Conectar Belo" que usa /api/belo/conectar.
- **Todos** usan tus fixtures para no depender de Supabase ni de una llamada MCP mientras desarrollan.

## 🏁 Definition of Done

- [ ] Demo de evaluación muestra las tres decisiones y sus reglas aplicadas.
- [ ] Simulación sobre 90 días muestra conteos y casos trazables.
- [ ] Ingreso USD 800 puede llegar a una Propuesta y cotización en mock, y una conversión real de monto chico se cotiza y ejecuta en Belo.
- [ ] Duplicado y comercio nuevo se detectan desde el seed sin ayuda de IA.
- [ ] Una approvalUrl expirada o no confirmada no permite ejecución.
- [ ] La app cambia entre BELO_MODE=real y mock sin tocar otros slices.
- [ ] Siete reglas, prioridad y no doble ejecución están cubiertas por pruebas verdes.
