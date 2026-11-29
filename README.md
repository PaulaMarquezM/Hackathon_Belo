# AgenticAIX4Belo — Plan de Hackathon

> **Estado (29 nov 2026):** la app está completa de punta a punta y en producción en **https://agenticaix4belo.vercel.app** (modo simulado). 216 tests en verde. Qué se hizo, qué falta, por qué es viable y cómo escalarlo: [docs/ESTADO_Y_ESCALA.md](docs/ESTADO_Y_ESCALA.md). Recorrido pantalla por pantalla: [docs/USER_FLOW.md](docs/USER_FLOW.md).

> Nombre de trabajo. Puede cambiarse en el pitch o en la interfaz sin cambiar el contrato, el modelo de datos ni los nombres de paquetes.

Un agente financiero para freelancers y personas de Latinoamérica que analizan dinero en varias monedas. Detecta gastos y riesgos, configura reglas desde situaciones cotidianas, propone ahorro e inversión, y puede preparar operaciones en Belo a través de su MCP. Nunca decide ni mueve dinero por cuenta propia: la IA propone, un motor determinista decide y la persona conserva la confirmación final.

## Índice de documentos

| Documento | Para qué sirve |
|---|---|
| [docs/ESTADO_Y_ESCALA.md](docs/ESTADO_Y_ESCALA.md) | Estado final, pendientes, por qué es viable y cómo escalarlo. |
| [docs/USER_FLOW.md](docs/USER_FLOW.md) | Flujo de usuario paso a paso, pantalla por pantalla, y recorrido de la demo. |
| [docs/DEMO_SLICE2.md](docs/DEMO_SLICE2.md) | Tramo de reglas y simulador del guion (0:30–1:45), con las reglas exactas. |
| [docs/ESTETICA.md](docs/ESTETICA.md) | Colores, tipografía, componentes y textos al estilo Belo. |
| [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | Stack, flujo completo, propiedad de carpetas y decisiones contra la sobre-ingeniería. |
| [docs/CONTRATO_DATOS.md](docs/CONTRATO_DATOS.md) | Tipos, schemas, mocks, dueños de escritura, herramientas MCP y endpoints compartidos. Léelo antes de implementar. |
| [docs/WORKFLOW_EQUIPO.md](docs/WORKFLOW_EQUIPO.md) | Día 0, ramas, merges, checkpoints, demo y regla de recorte de alcance. |
| [docs/COSTOS.md](docs/COSTOS.md) | Estimación de costo de IA por usuario activo al mes, para el pitch, y cómo se mide en la app. |
| [docs/MCP_BELO.md](docs/MCP_BELO.md) | Integración con el MCP real de Belo: OAuth, adapter real/mock, aprobación en la app de Belo, opciones de inversión y demo con monto chico. |
| [team/01-nucleo-motor-belo-mock.md](team/01-nucleo-motor-belo-mock.md) | Prompt y tareas del Slice 1: motor determinista, datos de 90 días, adapter del MCP real de Belo y Belo Mock de respaldo. |
| [team/02-dilemas-onboarding.md](team/02-dilemas-onboarding.md) | Prompt y tareas del Slice 2: dilemas, reglas confirmadas y simulador interactivo. |
| [team/03-agentes-operativos.md](team/03-agentes-operativos.md) | Prompt y tareas del Slice 3: orquestador, agentes operativos, resumen y chat. |
| [team/04-aprobacion-recibos-integracion.md](team/04-aprobacion-recibos-integracion.md) | Prompt y tareas del Slice 4: contrato, Supabase, aprobación humana, recibos e integración continua. |

**Orden de lectura para las cuatro personas antes de iniciar:** este README → docs/ARQUITECTURA.md → docs/CONTRATO_DATOS.md → docs/WORKFLOW_EQUIPO.md → docs/MCP_BELO.md. Después cada integrante trabaja con su archivo de team/.

---

## El pitch

> “Tu agente analiza, ahorra, invierte y paga con reglas que tú defines. Antes de activarlo, ves qué habría hecho con tus últimos 90 días. La IA propone; un motor de reglas decide; y antes de mover dinero recibes una explicación clara y confirmas en un enlace temporal, como en Belo.”

## Por qué esta idea es fuerte

1. **Control demostrable, no promesas de IA.** El modelo no tiene capacidad de ejecutar operaciones. Solo produce propuestas JSON validadas. La decisión real sale de una función pura y testeada que responde permitir, preguntar o bloquear.
2. **La configuración se entiende sin lenguaje financiero.** En lugar de formularios de reglas abstractas, la persona responde seis dilemas cotidianos. Después ve la regla resultante, su origen y una simulación sobre 90 días antes de confirmarla.
3. **Resuelve un caso latinoamericano concreto.** El flujo está diseñado para un freelancer con ingresos en USD, gastos en ARS y una alternativa de ahorro en USDC; separa impuestos, gastos fijos, colchón y excedente sin presentar la inversión como una recomendación.
4. **La confianza aparece en cada pantalla.** Propuesta, decisión, cotización temporal, aprobación en Belo, ejecución y recibo dejan un rastro visible. El jurado puede verificar por qué pasó cada cosa.
5. **El MVP es viable en cuatro días.** El demo se conecta al MCP real de Belo para saldos y una operación de monto chico, y usa un historial simulado de 90 días para todo lo demás. Un Belo Mock con la misma interfaz permite desarrollar sin login y sirve de plan B en vivo.

## La decisión central: reglas primero

La IA puede sugerir que un ingreso de USD 800 se reparta entre impuestos, gastos fijos, colchón y un excedente de USD 180 para convertir a USDC. No puede afirmar que eso ocurrió ni ejecutar el cambio.

El motor recibe una Propuesta, las Reglas activas y el Historial, y responde:

| Decisión | Qué significa | Qué ve la persona |
|---|---|---|
| Bloquear | Una regla de seguridad o autorización lo impide. | Motivo claro y recibo de operación no ejecutada. |
| Preguntar | La acción supera un límite o necesita revisión. | Tarjeta Aprobar o Revisar con monto, motivo y reglas aplicadas. |
| Permitir | Ninguna regla de política la detiene. | La propuesta queda apta para cotización; si mueve dinero, Belo igualmente exige confirmación en su link temporal. |

La última fila resuelve la diferencia entre la política del motor y el flujo de Belo: **permitir no significa saltarse la confirmación de una operación monetaria**. Significa que no requiere una segunda revisión de política. Toda acción que mueve fondos obtiene una cotización de Belo con vencimiento; solo cuando la persona la aprueba en la app de Belo se ejecuta, y recién entonces se emite el recibo.

## Guion de demo — 3 minutos exactos

| Tiempo | Qué se muestra | Slice responsable |
|---|---|---|
| 0:00–0:30 | Resumen en la pantalla de inicio: "Gastaste 18% más; suscripciones USD 112 de USD 100". Se presenta el problema de delegar sin perder control. | 3 |
| 0:30–1:00 | Se responden seis dilemas con botones. Cada respuesta se traduce a una regla legible, con su origen y su valor; todavía no se activa ninguna. | 2 |
| 1:00–1:45 | Simulador sobre 90 días (110 pagos): pago directo 95, te pregunto 13 y no pago 2, con la lista de casos. Se ajusta una regla, se vuelve a simular y recién entonces se activan las reglas. | 2 + 1 |
| 1:45–2:15 | Llegan USD 800: impuestos, fijos, colchón y USD 180 a USDC (tasa de referencia 3% anual, variable, con riesgo). El motor pregunta, se aprueba, Belo cotiza y la persona lo aprueba en la app de Belo (le llega una notificación); Belo ejecuta una conversión real de monto chico y aparece el recibo. | 3 + 1 + 4 |
| 2:15–2:40 | Cobro duplicado: el agente de seguridad propone congelar la tarjeta, el motor pregunta y se aprueba (modo simulado: el MCP de Belo no expone tarjetas). ⚠️ Falta el botón en la alerta para llegar a esa propuesta desde la UI ([pendientes](docs/ESTADO_Y_ESCALA.md#2-hasta-dónde-llegamos-y-qué-falta)). | 3 + 4 |
| 2:40–3:00 | Historial de recibos: qué pasó, por qué, cuánto y qué regla, de cada operación aprobada o frenada. Cierre: la IA propone, las reglas deciden y la persona confirma. | 4 |

Las decisiones se muestran igual en toda la app: **Pago directo** (permitir), **Te pregunto** (preguntar) y **No pago** (bloquear).

La operación de 1:45–2:15 es la demostración de punta a punta obligatoria. Se ensaya con el mismo seed.json que alimenta todos los números mostrados. Es el tramo más ajustado, porque incluye aprobar en la app de Belo: la cuenta queda conectada y el celular con la app de Belo a mano antes de empezar, y si la aprobación se traba se pasa a `BELO_MODE=mock` sin cortar el guion. Como Belo todavía no acepta el dominio de Vercel para OAuth, el tramo con dinero real se presenta desde localhost; la versión de Vercel queda en modo simulado.

## Los cuatro slices verticales

Cada persona es dueña de una capacidad de punta a punta: su lógica, schemas, endpoints, componentes y pruebas. Nadie queda asignado solo a frontend, backend o IA.

| Slice | Dueño de | Valor que entrega |
|---|---|---|
| 1. Núcleo Determinista y Belo | seed de 90 días, motor evaluar(), detección de riesgos, simulador, adapter del MCP real de Belo con OAuth, Belo Mock de respaldo y pruebas. | Una fuente de verdad segura y reproducible para cada decisión y operación simulada. |
| 2. Configuración Inteligente y Onboarding | Seis dilemas, traducción a reglas válidas, confirmación y simulador visual. | La persona entiende y acepta los límites antes de delegar. |
| 3. Agentes Operativos | Orquestación, ahorro e inversión, suscripciones, seguridad, analista, resumen y chat. | Alertas y propuestas útiles, con números calculados por código y explicados por IA. |
| 4. Aprobación, Recibos e Integración | Contrato Día 0, Supabase, tarjeta de revisión, approval_url, recibos, raíz de navegación y salud de main. | El control humano visible, el cierre auditable del flujo y una app integrada. |

El producto funciona como una sola aplicación porque comparte el contrato de datos desde la primera hora, usa mocks con el mismo shape que los endpoints y se integra varias veces al día.

## Decisiones ya tomadas

- Stack: Next.js con App Router y TypeScript, Tailwind, Supabase Postgres, Vercel AI SDK, Zod, MCP SDK de TypeScript y Vitest.
- Un monorepo pequeño con una app web y tres paquetes de dominio: motor, agentes y belo (adapter real + mock). No hay microservicios ni orquestador de agentes externo.
- Todo monto, total, detección de duplicado y decisión se calcula con código determinista. La IA redacta, clasifica dentro de esquemas y propone; no inventa cifras ni reglas.
- Las siete reglas admitidas forman un catálogo cerrado. La IA solo propone instancias válidas y la persona las confirma.
- **Se usa el MCP real de Belo** (`https://b2b.belo.app/mcp`, OAuth): saldos en vivo y una conversión real de monto chico, aprobada por la persona en la app de Belo. Ver [docs/MCP_BELO.md](docs/MCP_BELO.md).
- Historial, simulador, detecciones, resumen y chat usan el seed simulado de 90 días. Los datos reales de la cuenta no se persisten en Supabase y las credenciales nunca salen del servidor.
- El Belo Mock se conserva detrás de la misma interfaz (`BELO_MODE=mock`) para desarrollar sin login y como plan B en la demo.
- La aprobación humana se resuelve en dos capas: tarjeta interna de revisar para decisiones Preguntar y la aprobación en Belo (notificación en la app de Belo; vence a los 15 minutos) para toda operación monetaria. En modo mock, esa aprobación se simula en /aprobar.
- No hay consejo financiero personalizado. El agente de ahorro e inversión **sí propone** poner el sobrante a rendir en USDC, pero solo si la persona autorizó ese producto (regla inversion_autorizada), con una **tasa de referencia del 3% anual** mostrada como variable y con riesgo explícito. Nunca dice "te recomiendo comprar".
- Dos modelos de IA de OpenAI: GPT-4o mini (`gpt-4o-mini`) para casi todo y GPT-4o (`gpt-4o`) solo para dilemas → reglas. Costo estimado: unos USD 0,04 por usuario activo al mes ([docs/COSTOS.md](docs/COSTOS.md)).
- Una sola pantalla de inicio con dos pestañas: **Inicio** (resumen y chat) y **Propuestas** (propuestas pendientes). La tarjeta de costo de IA vive en `/operaciones`. Diseño responsive, pensado primero para celular. Interfaz en español simple, sin jerga ("No pagué esto porque es un comercio nuevo", nunca "regla 3 activada").
- El plan gratuito de Vercel alcanza para el hackathon: las llamadas de IA son cortas y siempre tienen una plantilla de respaldo. Cada merge a `main` despliega solo (Root Directory `apps/web`, Node 22).
- Al proponer reglas, la IA solo elige entre textos de explicación permitidos para cada regla. Si cambia una regla o falla, se usa el mapeo fijo; nada queda activo hasta que la persona toca **Activar reglas**.
