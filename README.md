# Belo Permisos — Plan de Hackathon

> Nombre de trabajo. Puede cambiarse en el pitch o en la interfaz sin cambiar el contrato, el modelo de datos ni los nombres de paquetes.

Un agente financiero para freelancers y personas de Latinoamérica que analizan dinero en varias monedas. Detecta gastos y riesgos, configura reglas desde situaciones cotidianas, propone ahorro e inversión, y puede preparar operaciones en Belo a través de su MCP. Nunca decide ni mueve dinero por cuenta propia: la IA propone, un motor determinista decide y la persona conserva la confirmación final.

## Índice de documentos

| Documento | Para qué sirve |
|---|---|
| [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | Stack, flujo completo, propiedad de carpetas y decisiones contra la sobre-ingeniería. |
| [docs/CONTRATO_DATOS.md](docs/CONTRATO_DATOS.md) | Tipos, schemas, mocks, dueños de escritura, herramientas MCP y endpoints compartidos. Léelo antes de implementar. |
| [docs/WORKFLOW_EQUIPO.md](docs/WORKFLOW_EQUIPO.md) | Día 0, ramas, merges, checkpoints, demo y regla de recorte de alcance. |
| [docs/MCP_BELO.md](docs/MCP_BELO.md) | Integración con el MCP real de Belo: OAuth, adapter real/mock, aprobación con código por mail y demo con monto chico. |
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

La última fila resuelve la diferencia entre la política del motor y el flujo de Belo: **permitir no significa saltarse la confirmación de una operación monetaria**. Significa que no requiere una segunda revisión de política. Toda acción que mueve fondos obtiene una cotización y un link de aprobación de Belo con vencimiento; solo cuando la persona confirma en Belo con el código del mail se ejecuta, y recién entonces se emite el recibo.

## Guion de demo — 3 minutos exactos

| Tiempo | Qué se muestra | Slice responsable |
|---|---|---|
| 0:00–0:25 | Resumen: gastos crecieron 18%; suscripciones USD 112 contra un tope de USD 100. Se presenta el problema de delegar sin perder control. | 3 |
| 0:25–0:50 | Se responden seis dilemas. Cada respuesta se traduce a una regla legible y el usuario confirma el conjunto. | 2 |
| 0:50–1:15 | Simulador sobre 90 días: habría permitido 41, preguntado 6 y bloqueado 2. Se ajusta una regla y se vuelve a simular. | 1 + 2 |
| 1:15–1:55 | Entra un ingreso de USD 800. El agente propone impuestos, fijos, colchón y USD 180 a USDC; el motor explica por qué pregunta. | 3 + 1 |
| 1:55–2:25 | Se usa la tarjeta Aprobar. El motor reevalúa, el MCP de Belo emite una cotización y su link de aprobación de 15 minutos; se confirma en Belo con el código del mail y Belo ejecuta una conversión real de monto chico. | 4 + 1 |
| 2:25–2:45 | Aparece el recibo: qué pasó, por qué, monto, regla aplicada, quién aprobó y fecha. | 4 |
| 2:45–3:00 | Un cobro duplicado propone congelar la tarjeta (alerta y propuesta en modo simulado: el MCP de Belo no expone tarjetas). Cierre: la IA propone, las reglas deciden y la persona confirma. | 3 + 4 |

La operación de 1:15–2:25 es la demostración de punta a punta obligatoria. Se ensaya con el mismo seed.json que alimenta todos los números mostrados.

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
- **Se usa el MCP real de Belo** (`https://b2b.belo.app/mcp`, OAuth): saldos en vivo y una conversión real de monto chico, aprobada por la persona en Belo con el código del mail. Ver [docs/MCP_BELO.md](docs/MCP_BELO.md).
- Historial, simulador, detecciones, resumen y chat usan el seed simulado de 90 días. Los datos reales de la cuenta no se persisten en Supabase y las credenciales nunca salen del servidor.
- El Belo Mock se conserva detrás de la misma interfaz (`BELO_MODE=mock`) para desarrollar sin login y como plan B en la demo.
- La aprobación humana se resuelve en dos capas: tarjeta interna de revisar para decisiones Preguntar y el link de aprobación de Belo (15 minutos, código por mail) para toda operación monetaria. En modo mock, ese link se simula.
- No hay consejo financiero personalizado. USDC se muestra como una opción autorizada por el usuario, con rendimiento de referencia variable y riesgo explícito.
