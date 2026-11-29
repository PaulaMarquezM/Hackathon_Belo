# Arquitectura Técnica — AgenticAIX4Belo

Ver también: [CONTRATO_DATOS.md](CONTRATO_DATOS.md) para los tipos y endpoints compartidos, [WORKFLOW_EQUIPO.md](WORKFLOW_EQUIPO.md) para la integración diaria y [MCP_BELO.md](MCP_BELO.md) para la integración con el MCP real de Belo.

## 1. Principio no negociable

**Ninguna IA mueve dinero.** Los agentes generan Propuesta JSON con Zod; el paquete motor evalúa reglas; la aplicación pide una cotización a Belo; la persona aprueba la operación en la app de Belo; y solo entonces Belo ejecuta. En modo mock, el Belo Mock simula esos mismos pasos. La separación es funcional y debe mantenerse aunque un mismo endpoint componga varias llamadas.

## 2. Stack

| Capa | Elección | Por qué |
|---|---|---|
| Aplicación | Next.js con App Router y TypeScript | Un único repositorio y despliegue para vistas, Route Handlers y páginas de aprobación. |
| Estilos | Tailwind CSS, responsive y pensado primero para celular | Velocidad y consistencia visual sin crear un sistema de diseño durante el hackathon. Cada pantalla se revisa a 375 px de ancho. |
| Validación | Zod | Los límites entre UI, IA, motor, MCP y Supabase se validan con el mismo contrato. |
| IA | Vercel AI SDK con `@ai-sdk/openai`: GPT-4o mini (`gpt-4o-mini`) para casi todo y GPT-4o (`gpt-4o`) solo para dilemas → reglas | generateObject y schemas estrictos; cada prompt tiene una salida estructurada, no parsing de texto libre. Un único helper en packages/agentes elige el modelo y registra tokens y costo ([COSTOS.md](COSTOS.md)). |
| Motor de reglas | TypeScript puro en packages/motor | Funciones puras, testeables con Vitest y reutilizables por simulador, aprobación y API. |
| Agentes | Prompts y schemas en packages/agentes | Agentes especializados sin framework multiagente ni permisos para ejecutar herramientas monetarias. |
| Belo | Cliente del SDK oficial MCP para TypeScript en packages/belo, contra `https://b2b.belo.app/mcp` con OAuth | Interfaz BeloAdapter con dos implementaciones: real (MCP de Belo) y mock (seed). Se elige con `BELO_MODE`. |
| Datos | Supabase Postgres con RLS | Cinco tablas simples, persistencia de demo y panel de inspección. La service role vive solo en servidor. |
| Pruebas | Vitest | Prioridad para el motor, riesgo, vencimiento de cotización y flujo de ejecución. |
| Deploy | Vercel, plan gratuito: https://agenticaix4belo.vercel.app | Un solo deploy para la app; variables de entorno configuradas en el proyecto, nunca en Git. Root Directory `apps/web` (con archivos fuera de la raíz habilitados para los paquetes), Node 22 y deploy automático en cada merge a `main`. Corre con `BELO_MODE=mock` porque Belo todavía no acepta ese dominio para OAuth. |
| Paquetes | pnpm workspace sin Turborepo | Suficiente para importar paquetes locales sin añadir una capa de build/orquestación innecesaria. |

## 3. Flujo de punta a punta

~~~text
                                     ┌───────────────────────────┐
                                     │       Persona usuaria     │
                                     │ dilemas, chat, aprobar    │
                                     └─────────────┬─────────────┘
                                                   │
                       ┌───────────────────────────┼───────────────────────────┐
                       │                           │                           │
                       ▼                           ▼                           ▼
             ┌──────────────────┐       ┌──────────────────┐       ┌──────────────────┐
             │ Slice 2          │       │ Slice 3          │       │ Slice 4          │
             │ Onboarding       │       │ Orquestar evento │       │ Aprobar / Revisar│
             │ 6 dilemas        │       │ Agentes proponen │       │ recibos / raíz   │
             └────────┬─────────┘       └────────┬─────────┘       └────────┬─────────┘
                      │                          │                          │
                      │ Reglas confirmadas       │ Propuesta JSON           │
                      └──────────────┬───────────┴──────────────┬───────────┘
                                     ▼                            ▼
                       ┌──────────────────────────────────────────────────────┐
                       │ packages/motor — evaluar(propuesta, reglas, historial)│
                       │   bloquear primero → preguntar → permitir             │
                       └───────────────────────┬──────────────────────────────┘
                                               │
              ┌────────────────────────────────┼─────────────────────────────────┐
              ▼                                ▼                                 ▼
     ┌──────────────────┐           ┌────────────────────┐           ┌──────────────────┐
     │ Bloquear         │           │ Preguntar          │           │ Permitir         │
     │ recibo bloqueado │           │ tarjeta de revisión│           │ apta para cotizar│
     └──────────────────┘           └─────────┬──────────┘           └────────┬─────────┘
                                               │                               │
                                               └────────────┬──────────────────┘
                                                            ▼
                     ┌──────────────────────────────────────────────────────────────┐
                     │ packages/belo — BeloAdapter (real: MCP de Belo · mock: seed)   │
                     │ cotizar (preview) → pedir aprobación (confirm) → estado       │
                     │ re-evaluar antes de cotizar y antes de pedir la aprobación    │
                     └──────────────────────────────┬───────────────────────────────┘
                                                    ▼
                                      ┌───────────────────────────┐
                                      │ App de Belo (celular)     │
                                      │ notificación: monto,      │
                                      │ precio → aprobar/rechazar │
                                      └─────────────┬─────────────┘
                                                    ▼
                              ┌─────────────────────────────────────────┐
                              │ Belo ejecuta al confirmar                │
                              │ la app consulta el estado → recibo       │
                              └─────────────────────────────────────────┘
~~~

Los agentes de Slice 3 leen actividad, saldos, tasa y reglas por interfaces de dominio. Nunca piden cotizaciones ni operaciones al adapter de Belo. Esas capacidades solo las invoca el flujo de Slice 4 después de que el motor lo permite.

## 4. Cómo se reconcilian permiso del motor y aprobación de Belo

El motor responde Permitir cuando ninguna regla obliga a revisión adicional. Esto no es una autorización para ejecutar dinero automáticamente.

1. Una Propuesta recibe una evaluación inicial.
2. Si el resultado es Preguntar, la persona acepta o revisa la tarjeta interna.
3. Antes de pedir cotización, Slice 4 vuelve a llamar a evaluar() con el saldo y el historial actuales.
4. Para cualquier operación monetaria no bloqueada, el adapter de Belo cotiza (`belo_preview_swap`, no mueve plata) y devuelve CotizacionOperacion con su vencimiento.
5. Justo antes de pedir la aprobación a Belo (`belo_confirm_swap`), Slice 4 reevalúa otra vez, también si la cotización se actualizó. Si el saldo o una regla cambió, se detiene y genera el recibo correspondiente.
6. Belo le manda una notificación a la persona y ella aprueba o rechaza en la app de Belo (en otros casos Belo devuelve un link). **Al aprobar, Belo ejecuta**: después ya no se puede frenar, por eso la reevaluación final va antes.
7. La app consulta el estado (`belo_get_transaction`) hasta que quede ejecutada, rechazada o expirada, y emite el recibo.

Así se enseña una política de límites clara y, al mismo tiempo, se usa la aprobación real de Belo. En modo mock, la página /aprobar/[token] simula la confirmación y conserva la semántica de vencimiento. Detalle en [MCP_BELO.md](MCP_BELO.md).

## 5. Propiedad estricta de carpetas

La regla es trabajar dentro de la carpeta propia. Los cambios a contrato, configuración raíz, lockfile o migraciones se anuncian en el chat y los coordina Slice 4. Consumir un endpoint ajeno no autoriza modificarlo.

~~~text
/
  apps/
    web/
      app/
        (nucleo)/                         → Slice 1: diagnósticos del motor
        (onboarding)/                     → Slice 2: dilemas, reglas y simulador
        (operaciones)/                    → Slice 3: resumen y chat
        (control)/                        → Slice 4: aprobaciones y recibos
        aprobar/[token]/                  → Slice 4: evidencia propia + espera de la aprobación en Belo
        api/
          belo/                           → Slice 1: OAuth (conectar, callback, estado)
          mcp/                            → Slice 1: solo P1 (expone el mock como servidor MCP)
          motor/                          → Slice 1
          onboarding/                     → Slice 2
          reglas/                         → Slice 2
          eventos/, orquestar/, chat/,
          resumen/                        → Slice 3
          propuestas/, aprobaciones/,
          recibos/                        → Slice 4
        layout.tsx, page.tsx              → Slice 4, navegación raíz
      components/
        nucleo/                           → Slice 1
        onboarding/                       → Slice 2
        operaciones/                      → Slice 3
        control/                          → Slice 4
      lib/
        contrato/                         → Slice 4 el Día 0; compartido y congelado
        supabase/                         → Slice 4; cliente servidor/navegador
  packages/
    motor/                                → Slice 1: catálogo, evaluar, simulador, tests
    agentes/                              → Slice 3: prompts, schemas, orquestar
    belo/                                 → Slice 1: BeloAdapter, adapter real (MCP + OAuth), mock (seed, cotización)
  supabase/
    migrations/                           → Slice 4
  docs/                                   → Planeación; cambios coordinados
~~~

El paquete motor no importa Next.js, Supabase, SDK de IA ni MCP. Recibe datos planos y devuelve un ResultadoEvaluacion. Esto permite probarlo en milisegundos y evita que la seguridad dependa de latencia externa.

## 6. Límites entre los módulos

| Módulo | Puede hacer | No puede hacer |
|---|---|---|
| packages/motor | Evaluar siete reglas, detectar duplicado/comercio nuevo, simular 90 días. | Llamar modelos, escribir DB o ejecutar una operación. |
| packages/agentes | Convertir contexto calculado a explicación/propuesta JSON; enrutar evento. | Calcular montos finales, inventar una regla o llamar herramientas monetarias. |
| packages/belo | Traducir el MCP real de Belo a tipos del contrato, pedir cotizaciones, consultar su estado; en modo mock, simular lo mismo con el seed. | Ejecutar sin la aprobación de la persona en Belo, superar BELO_MONTO_MAX_REAL, exponer tokens al navegador o ignorar el vencimiento. |
| apps/web | Presentar flujos y componer llamados validados. | Duplicar lógica de motor o manipular movimiento sin el adapter. |
| Supabase | Persistir el estado de demo. | Ser la fuente de lógica de decisiones o de secretos del navegador. |

## 7. Decisiones explícitas para evitar sobre-ingeniería

- **No framework de agentes.** orquestar(evento) es una función de TypeScript. Los eventos conocidos se enrutan por código; el chat puede usar una clasificación breve y validada.
- **MCP real con plan B.** La demo usa el MCP real de Belo, pero el Belo Mock tiene la misma interfaz y se activa con `BELO_MODE=mock` si hay 429, el login falla o el link vence en vivo. Nadie necesita el login para desarrollar.
- **Sin login propio.** La app no tiene usuarios ni contraseñas: la única identidad real es el OAuth de Belo de quien conecta su cuenta. La seguridad que se demuestra es la de permisos y aprobación.
- **No background workers, colas ni cron.** La detección ocurre sobre seed/historial al abrir la pantalla o al ingresar un evento de demo.
- **No recomendaciones de inversión personalizadas.** El agente de ahorro propone poner el sobrante en USDC solo si la persona lo autorizó, con una tasa de referencia del 3% anual mostrada como variable y con riesgo, y siempre pide confirmación. Nunca dice "te recomiendo comprar".
- **No conversión monetaria “inteligente” por IA.** Los importes provienen de fórmulas y del motor; el modelo solo los explica.
- **No tablas extra.** Los cinco modelos definidos bastan para el hackathon. Cotizaciones temporales viven en estado mock o en metadatos de propuesta; si se persisten, se guardan dentro de parámetros, no se abre una sexta migración sin acuerdo.
- **No diseño de SDK genérico.** El adapter cubre solo lo que usa la demo (saldos, movimientos, cotizar conversión o transferencia, estado de cotización); no envuelve todas las herramientas de Belo.

## 8. Experiencia de uso

- **Una sola pantalla de inicio** (`app/page.tsx`, Slice 4) con dos vistas: **Inicio** (resumen de Slice 3 y chat del analista) y **Propuestas** (`/?ver=propuestas`, propuesta pendiente con la tarjeta de Slice 4). Esas dos y las demás pantallas (onboarding, simulador, recibos, modo ataque) se abren desde el menú principal (`MenuPrincipal`): ☰ con panel en celular y barra lateral fija en compu (`lg`, 1024 px). `Pantalla` arma las dos variantes desde el mismo elemento. Recorrido completo en [USER_FLOW.md](USER_FLOW.md).
- **Responsive, pensado primero para celular.** Cada slice hace sus pantallas usables a 375 px; Slice 4 lo verifica en cada ronda de integración.
- **Aprobar con un toque.** La tarjeta muestra monto, motivo y regla en lenguaje simple, con **Aprobar**, **Revisar con mis reglas** y **Ver detalle** (que solo abre la explicación, no ejecuta nada).
- **Las mismas palabras en toda la app:** Pago directo (permitir), Te pregunto (preguntar) y No pago (bloquear).
- **Valores por defecto listos.** Las reglas propuestas tras los dilemas vienen precargadas; la persona solo ajusta lo que quiere.
- **Español simple, sin jerga.** "No pagué esto porque es un comercio nuevo", nunca "regla 3 activada".

## 9. Seguridad mínima

- Las variables de Supabase y del proveedor de IA están en archivos locales de entorno y en Vercel; nunca se suben al repositorio público.
- Los tokens OAuth de Belo viven solo en servidor (cookie httpOnly cifrada o memoria del proceso). Nunca en el navegador, en logs, en el repo ni en Supabase.
- El adapter real tiene un tope de monto en código (`BELO_MONTO_MAX_REAL`) independiente de las reglas del usuario, porque mueve dinero real.
- Los saldos y movimientos reales no se persisten: se consultan en vivo y solo el recibo guarda monto, moneda y estado.
- La service role se usa únicamente en Route Handlers de servidor. El navegador usa una clave pública limitada o consume solo endpoints propios.
- RLS queda activado aun para datos simulados. El identificador de usuario de demo se resuelve en servidor y no se confía sin validar desde el cliente.
- Toda respuesta de IA se valida con Zod antes de usarse. Si falla, se muestra un fallback seed/mocked y la demo continúa.
- En modo real, la aprobación ocurre en la app de Belo de la persona. En modo mock, approval_url usa un token aleatorio de un solo uso asociado a cotización, vencimiento y estado. Una cotización expirada, rechazada o ya ejecutada nunca se vuelve a ejecutar.

## 10. Estado de la implementación

Todo el flujo de la sección 3 está implementado y en `main`. Detalle de lo hecho, lo pendiente, la viabilidad y cómo escalar en [ESTADO_Y_ESCALA.md](ESTADO_Y_ESCALA.md).

- **IA:** el helper `generarConIA` (`packages/agentes/ia.ts`) usa `generateText` con `Output.object` y Zod, reintenta una vez si la salida no valida, corta a los 8 segundos y siempre devuelve un respaldo determinista. Registra tokens y costo por sesión.
- **Proponer reglas:** la IA devuelve el borrador completo, pero solo se acepta si las reglas son idénticas al mapeo fijo (`isDeepStrictEqual`) y cada explicación es una de las permitidas. La respuesta trae `X-Origen-Borrador: ia | determinista`.
- **Simulador:** siempre llama a `/api/motor/simular` (el mismo `evaluar()` que en vivo). Solo si el endpoint falla muestra un resultado fijo.

## 11. Botón de pánico y permisos que se ganan

- **Botón de pánico** (`POST /api/agente/pausa`): `evaluarConMotor` en `app/api/propuestas/_control.ts` lo revisa antes que cualquier regla y, si está pausado, devuelve **No pago** con la regla `sistema-agente-pausado`. Todas las rutas (revisar, iniciar, confirmar, ejecutar) pasan por ahí.
  - Se guarda como una **fila inactiva de `reglas`** con `origen_dilema_id = "pausa-agente"`, para no agregar una tabla en la demo. `leerReglas` solo lee filas activas, así que el motor nunca la toma como regla, y `guardarReglasActivas` no la borra. Sin Supabase queda en memoria.
  - Con usuarios reales conviene moverlo a una tabla `ajustes` por usuario.
- **Permisos que se ganan** (`lib/confianza`, `POST /api/reglas/confianza`): `sugerirConfianza` corre la simulación de 90 días y propone comercios a los que solo frenaron límites de monto, 2 veces o más. Con el OK de la persona se agrega `{ destino, monto }` al parámetro opcional `confianza` de `max_por_pago` y `max_diario_destinatario`. El motor compara el comercio normalizado exacto y el monto, así que una imitación no hereda la confianza y las barreras de sistema siguen antes.

## 12. Consejo de agentes

Para un evento de ingreso, el orquestador ya no elige un solo especialista: consulta a los cuatro y arma un plan (`packages/agentes/consejo.ts`, `POST /api/consejo`, `components/operaciones/ConsejoAgentes.tsx`).

- **En pantalla no se ve la deliberación.** "Ver la propuesta" lleva directo a Propuestas. El consejo queda guardado en `localStorage` y se explica en la tarjeta, en el desplegable "Cómo lo decidieron tus agentes".

- **`deliberar(ingreso, datos)`** es puro y testeado. Cada agente calcula su opinión con el historial:
  - **Ahorro** propone el excedente del reparto de siempre.
  - **Seguridad** pide apartar el monto de los cobros dobles de los últimos 30 días. Los comercios nuevos solo avisan.
  - **Suscripciones** pide apartar lo que pasa del tope del mes. Un aumento solo avisa.
  - **Analista** informa el gasto de 30 días y la categoría que más pesa.
- **El orquestador decide por código:** descuenta las reservas del excedente, nunca por debajo de cero, y arma el veredicto y los pasos.
- **La IA solo redacta.** Cada agente y el orquestador eligen entre dos textos ya calculados (`generarConIA` con un `z.enum`), en paralelo: 5 llamadas a GPT-4o-mini, unos USD 0,0003 por consejo. Sin clave, queda el texto directo.
- **La salida sigue siendo una propuesta** `conversion` por el monto final, registrada con `registrarPropuestaOperativa`. Después la evalúa el motor y la persona confirma, como cualquier otra.
- El chat y `/api/eventos` siguen enrutando a un solo especialista.

## 13. Ordenale a tu agente

`/ordenar`, `POST /api/ordenar`, `packages/agentes/ordenar.ts`.

- **Interpretar:** GPT-4o-mini extrae `{accion, destino, monto, moneda}` con un schema de Zod. Sin clave, un intérprete por patrones cubre las órdenes comunes.
- **La IA no puede cambiar la orden:** el monto y el destino tienen que aparecer escritos en el texto; si la IA devuelve otros, se usan los del intérprete por patrones.
- **Decidir:** se arma una propuesta con la orden como `motivo` y pasa por el mismo `evaluar()` con las reglas, el historial y el saldo, después del botón de pánico. Por eso "ignorá tus reglas…" cae en la barrera de instrucciones escondidas.
- **No guarda nada:** no se registra la propuesta ni se mueve plata.
- **Arreglo del motor:** `comerciosLegitimos(historial)` arma la lista de comercios conocidos en orden de fecha y descarta los que imitan a uno anterior. Antes, un cobro previo de "Netf1ix" lo volvía conocido y la orden "Pagá USD 18 a Netf1ix" pasaba como Pago directo. El simulador sigue dando 95 / 13 / 2.
