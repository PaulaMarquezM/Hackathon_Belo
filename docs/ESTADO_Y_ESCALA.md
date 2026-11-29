# Estado final, escala y viabilidad — AgenticAIX4Belo

Ver también: [USER_FLOW.md](USER_FLOW.md) (recorrido pantalla por pantalla) · [ARQUITECTURA.md](ARQUITECTURA.md) · [COSTOS.md](COSTOS.md) · [MCP_BELO.md](MCP_BELO.md).

> Corte: sábado 28 de noviembre de 2026, antes de la entrega del martes 1 de diciembre.

## 1. Qué está hecho

**En producción:** https://agenticaix4belo.vercel.app, en modo simulado. La dirección anterior, `belo-permisos.vercel.app`, sigue funcionando y muestra la misma app.
- Vercel despliega solo cada vez que algo entra a `main`, con Root Directory `apps/web` y Node 22.
- Todo el código está en `main`, mergeado por los PRs #1 a #5.

| Parte | Estado | Dónde |
| --- | --- | --- |
| Motor determinista: siete reglas y orden bloquear → preguntar → permitir | ✅ | `packages/motor` · 20 tests |
| Historial simulado de 90 días (110 pagos) y simulador | ✅ | `packages/motor` |
| Adapter de Belo real (MCP con OAuth y PKCE) y mock con la misma interfaz | ✅ | `packages/belo` · 26 tests |
| Agentes: resumen, reparto del ingreso, suscripciones, seguridad y analista | ✅ | `packages/agentes` · 38 tests |
| Helper único de IA, con modelo por uso, registro de tokens y costo, y respaldo sin IA | ✅ | `packages/agentes/ia.ts` |
| Onboarding: 6 dilemas → reglas → simulador editable → activar | ✅ | `/onboarding` |
| Proponer reglas con IA: elige entre textos permitidos y no puede tocar una regla | ✅ | `/api/onboarding/reglas/proponer` |
| Inicio con pestañas Inicio y Propuestas, resumen, chat y estado de Belo | ✅ | `/` |
| Propuesta → revisión del motor → cotización → aprobación → recibo | ✅ | `/`, `/aprobar/:id` |
| Historial de recibos con filtros | ✅ | `/control` |
| Modo ataque: 6 ataques y 2.000 intentos al azar, todos frenados | ✅ | `/nucleo` |
| Resumen y chat en pantalla completa, con costo de IA | ✅ | `/operaciones` |
| Diseño Belo, pensado para celular (safe areas, toques de 44 px, sin barras de scroll) | ✅ | [ESTETICA.md](ESTETICA.md) |
| Menú principal (☰ en celular, barra lateral en compu) y layout ancho desde 1024 px | ✅ | `components/control/MenuPrincipal.tsx` |
| "Lo que cuido con tus reglas" y "Tenés USD 180 para hacer rendir" en el resumen | ✅ | `components/operaciones/Resumen.tsx` |
| Botón de pánico: pausar al agente y todo queda en No pago | ✅ | `/api/agente/pausa`, `BotonPanico.tsx` |
| Permisos que se ganan: el agente propone pagar directo a comercios de confianza | ✅ | `lib/confianza`, `ConfianzaSugerencias.tsx` |
| Chat: "¿Dónde puedo gastar menos?" | ✅ | `packages/agentes/calculos.ts` |
| Consejo de agentes: los cuatro opinan sobre el ingreso y el orquestador ajusta el monto (USD 180 → USD 103,70) | ✅ | `packages/agentes/consejo.ts`, `/api/consejo` |
| Ordenale a tu agente: una orden escrita pasa por tus reglas, sin mover plata | ✅ | `/ordenar`, `packages/agentes/ordenar.ts` |
| Landing en `/` e Inicio en `/panel` | ✅ | `app/page.tsx`, `app/(control)/panel` |

**Tests:** 213 en verde (motor 20, belo 26, agentes 58, web 109) y TypeScript sin errores.

**Recorrido verificado en producción** (navegador, celular de 430 px):
- 6 dilemas → 7 reglas → simulador 95 / 13 / 2 → activar → ¡Listo!
- Propuesta de USD 180 → "Te pregunto" (límite USD 100) → pantalla de aprobación.
- Recibos con filtros.
- Modo ataque 6/6.
- Chat ("Gastaste USD 169,93…").

## 2. Hasta dónde llegamos y qué falta

| Pendiente | Impacto | Dueño |
| --- | --- | --- |
| **Congelar la tarjeta no tiene botón.** El agente arma la propuesta `congelar_tarjeta`, pero la alerta "Posible cobro duplicado" solo explica. | Tramo 2:15–2:40 del guion | Slice 3 |
| **Belo real en Vercel.** Belo rechaza el dominio de Vercel como dirección de regreso de OAuth (`invalid_redirect_uri`). | El tramo con dinero real se hace desde localhost | Pedir a Belo que autorice el dominio |
| **Recibos de prueba acumulados.** Hay varios recibos "No pago" de ensayos en producción. | Se ve desprolijo en la demo | Limpiar la tabla antes de grabar |
| **Propuesta vieja en Propuestas.** Al recargar puede volver una propuesta ya bloqueada; con **Probar otra propuesta** se crea una nueva. | Confunde en el ensayo | Slice 4 |
| **Explicaciones de reglas.** Con textos permitidos empiezan con "Elegiste…" y a veces quedan muy cortas ("Solo USDC."). | Cosmético | Slice 2 + 3 |
| `POST /api/mcp` (exponer el mock como servidor MCP) | P1, la demo no lo usa | Slice 1 |

## 3. Por qué es viable

1. **El riesgo de la IA está acotado por diseño, no por confianza.**
   - La IA no tiene ninguna herramienta que mueva dinero. Solo produce JSON validado con Zod.
   - La decisión sale de una función pura y testeada.
   - Cuando la IA se equivoca o miente, el motor igual frena; Modo ataque lo demuestra en vivo.
2. **La IA cuesta centavos.**
   - La llamada más cara (dilemas → reglas con GPT-4o) midió **2.112 tokens de entrada y 917 de salida: USD 0,014**, y ocurre casi solo en el onboarding.
   - El resto (motor, simulador, detecciones, aprobación y recibos) es código y cuesta cero.
   - Estimado: **≈ USD 0,04 por usuario activo al mes** ([COSTOS.md](COSTOS.md)).
3. **Funciona sin IA.** Si el proveedor falla o no hay clave, cada llamada tiene un respaldo determinista y la app sigue igual.
4. **Se apoya en Belo, no lo reemplaza.**
   - La custodia, la cotización y la aprobación final ocurren en Belo, con su notificación y su vencimiento de 15 minutos.
   - La app agrega la capa de permisos y explicación encima. No necesita licencia propia para mover dinero.
5. **Infraestructura mínima.** Una app Next.js en Vercel, cinco tablas en Supabase y tres paquetes de dominio, sin colas, workers ni microservicios.
6. **Es auditable.** Cada decisión deja un recibo con qué pasó, por qué, cuánto y qué regla. Sirve para la persona, para soporte y para cumplimiento.

## 4. Cómo escalarlo después

### Corto plazo: de demo a piloto
- **Identidad real:** usar la sesión de Belo como usuario, guardar reglas y recibos por usuario con RLS y quitar el usuario de demo.
- **Datos reales:** reemplazar el seed de 90 días por los movimientos de la cuenta, leídos en vivo y sin persistirlos.
- **Dominio propio autorizado en Belo** para el OAuth en producción.
- **Cerrar la propuesta de seguridad:** botón en la alerta de duplicado, y congelar la tarjeta real cuando el MCP de Belo exponga tarjetas.
- **Observabilidad:** guardar el costo de IA y las decisiones del motor en una tabla de métricas, más alertas por errores de Belo (429, vencimientos).

### Mediano plazo: más reglas y más agentes, el mismo motor
- **Catálogo de reglas versionado:** nuevas reglas (horarios, categorías, países, límites por moneda) se agregan al motor con sus tests. La IA sigue sin poder inventarlas.
- **Más agentes que proponen:**
  - pagos recurrentes,
  - recordatorios de impuestos para freelancers,
  - reparto automático de cada ingreso,
  - detección de cobros raros por comercio.
  Todos pasan por el mismo `evaluar()`.
- **Eventos en tiempo real:** pasar de "al abrir la pantalla" a webhooks o polling de movimientos. Recién ahí se justifica una cola liviana.
- **Más productos de inversión** que Belo ofrezca, siempre detrás de la regla `inversion_autorizada` y sin recomendación personalizada.

### Largo plazo: permisos como plataforma
- **El motor como servicio:** cualquier agente de terceros (asistentes, apps de contabilidad, otros MCP) pide permiso al motor antes de mover dinero, y la persona ve una sola lista de reglas y recibos.
- **Exponer el propio MCP** (`/api/mcp`) para que otros clientes de IA usen Belo con las reglas de la persona aplicadas.
- **Familias y equipos:** reglas compartidas, varios aprobadores y límites por persona.
- **Otros mercados de LatAm:** el catálogo de reglas no depende del país, y las monedas y productos salen de Belo.

### Costos al escalar
- **IA:** crece lineal y es chica. Con 100.000 usuarios activos da unos USD 3.555 al mes, o unos USD 10.665 con margen ×3.
- **El dato clave:** el 80% del costo es el onboarding. Un usuario ya configurado cuesta menos de USD 0,01 al mes.
- **Infraestructura:** Vercel y Supabase pasan a planes pagos de costo fijo. El MCP de Belo no le cuesta nada a la app.
