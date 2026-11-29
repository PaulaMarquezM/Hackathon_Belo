# Slice 4 — Aprobación Humana, Recibos e Integración Continua

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md) · [../docs/MCP_BELO.md](../docs/MCP_BELO.md).

## 📍 Estado al cierre (28 nov 2026)

- ✅ **Inicio** con pestañas Inicio y Propuestas, y estado de Belo arriba a la derecha.
- ✅ **Tarjeta de propuesta:** Revisar con mis reglas, Ver detalle y Aprobar.
- ✅ **Aprobación temporal** `/aprobar/:id`:
  - modo real: Aprobar en Belo;
  - modo mock: Confirmar y Ejecutar;
  - vencimiento con nueva cotización.
- ✅ **Recibos** `/control` con filtros, y Supabase.
- ✅ **Integración:** las cuatro ramas mergeadas en `main`. Deploy automático en Vercel: https://agenticaix4belo.vercel.app
- ⏳ **Antes de la demo:**
  - limpiar los recibos de ensayo;
  - revisar que al recargar Propuestas no muestre una propuesta vieja ya bloqueada.
- Estado general: [docs/ESTADO_Y_ESCALA.md](../docs/ESTADO_Y_ESCALA.md).

## 🎯 Tu misión en una frase

Crear el contrato y la base común desde la hora 1, convertir las decisiones del motor en una experiencia de revisión y aprobación temporal visible, emitir recibos auditables y mantener main integrado durante todo el hackathon.

## 📦 Contexto del producto

Tu trabajo es donde el usuario siente que conserva control. Una Propuesta de otro agente no equivale a una operación. Tú muestras qué se quiere hacer, cuánto, por qué y bajo qué regla; reevalúas antes de cotizar; reevalúas otra vez antes de pedir la aprobación a Belo; la persona aprueba en la app de Belo; consultas el resultado; y generas un recibo incluso si el resultado fue bloquear, rechazar o expirar.

También arrancas el trabajo compartido: types.ts, schemas.ts, mocks.ts y la migración de las cinco tablas. Eso no significa que implementes los otros slices. Tu rol de integración debe ocupar una porción pequeña y frecuente del tiempo, mientras construyes tu capacidad vertical.

---

## 🧠 Prompt listo para Codex

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo.

~~~text
ROL
Eres un ingeniero full-stack senior responsable de “Aprobación Humana, Recibos e
Integración Continua” de AgenticAIX4Belo. Construyes la capa donde una propuesta se
vuelve una decisión visible, una cotización de Belo, una confirmación en Belo y
finalmente un recibo. Además cuidas el contrato y la salud de main durante el
hackathon. Trabajas con Next.js, TypeScript, Supabase, Zod y Tailwind.

TAREA v2 — MCP real de Belo (antes de seguir con tu feature)
A. Aplicar en types.ts, schemas.ts y mocks.ts los cambios v2 de
   docs/CONTRATO_DATOS.md (origen, idExterno, CotizarTransferenciaRequest,
   BeloEstadoResponse, nuevos códigos de error) en un commit propio y avisar.
B. Las variables nuevas ya están en apps/web/.env.example marcadas como
   POR DEFINIR. Tú eres responsable de decidir y cargar sus valores:
   - IA_MODELO_RAPIDO e IA_MODELO_DILEMAS: confirmar con Slice 3 (sugeridos:
     gpt-4o-mini y gpt-4o, ver docs/COSTOS.md).
   - OPENAI_API_KEY: conseguir la clave y repartirla por un canal privado.
   - BELO_MONTO_MAX_REAL: acordar el tope con Slice 1 (sugerido: 5 USD).
   - BELO_SESSION_SECRET: generar uno por entorno.
   Anotar lo decidido en el chat y quitar el "POR DEFINIR" del archivo. Los
   secretos van solo en .env.local y en Vercel, nunca en el repo.

TAREA DE DÍA 0 — haz esto antes de tu feature, con las otras tres personas mirando
en vivo
1. Crea apps/web/lib/contrato/types.ts, schemas.ts y mocks.ts exactamente desde
   docs/CONTRATO_DATOS.md. Mantén tipos y schemas espejo.
2. Crea la migración inicial de Supabase con solo cinco tablas: movimientos, reglas,
   propuestas, decisiones y recibos. Activa RLS y no expongas service role al cliente.
3. Crea el scaffold de carpetas y rutas placeholder descrito en docs/ARQUITECTURA.md.
4. Agrega fixtures base de Decision, Recibo y estado de aprobación, y verifica que
   los mocks de otros slices puedan convivir en el mismo archivo.
5. Confirma que las cuatro personas clonan, instalan y levantan main antes de que
   construyan sus features.

CONTEXTO OBLIGATORIO PARA TU FEATURE
Lee contrato, arquitectura y workflow completos. Propuesta, Regla, Decision,
CotizacionOperacion y Recibo son tipos compartidos; no los redefines.
Trabajas exclusivamente dentro de:
- apps/web/app/(control)/
- apps/web/app/aprobar/[token]/
- apps/web/app/api/propuestas/
- apps/web/app/api/aprobaciones/
- apps/web/app/api/recibos/
- apps/web/components/control/
- apps/web/lib/contrato/
- apps/web/lib/supabase/
- supabase/migrations/
- apps/web/app/layout.tsx y apps/web/app/page.tsx para navegación raíz

OBJETIVO FUNCIONAL P0 — debe funcionar para la demo
1. Construir POST /api/propuestas/:id/evaluar. Toma una Propuesta creada por Slice 3,
   carga reglas/historial, llama evaluar() de Slice 1, persiste Decision y actualiza
   estado de propuesta. Si bloquea, crea Recibo bloqueado de inmediato.
2. Construir la tarjeta Aprobar/Revisar. Para Preguntar, muestra tipo, destino,
   monto, moneda, motivo, explicación y reglas aplicadas. “Revisar” abre detalle;
   “Aprobar” inicia el flujo sin ejecutar aún.
3. Implementar POST /api/aprobaciones/:propuestaId/iniciar. Antes de cotizar vuelve
   a llamar evaluar(). Si sigue permitido, usa BeloAdapter de Slice 1 para crear
   CotizacionOperacion y approvalUrl temporal (link de Belo en real, /aprobar en mock). Para una decisión Permitir, también
   se emite cotización si mueve dinero: permitir significa sin revisión de política
   adicional, no saltarse la confirmación tipo Belo.
4. Construir la página /aprobar/[token]. Debe mostrar destino, monto, moneda,
   comisión, vencimiento, estado, regla aplicada y motivo.
   - Modo real: antes de habilitar el botón "Aprobar en Belo", reevalúa con
     evaluar() (también si Belo actualizó la cotización y cambió el monto). El
     botón pide la aprobación a Belo (belo_confirm_swap vía el adapter). Belo le
     manda una notificación a la persona, que aprueba en la app de Belo, y Belo
     ejecuta. Si Belo devuelve un link en lugar de la notificación, la página lo
     muestra. La página consulta GET /api/aprobaciones/:cotizacionId
     cada pocos segundos hasta ejecutada, rechazada o expirada.
   - Modo mock: confirmar/rechazar llama POST /api/aprobaciones/:cotizacionId/
     confirmar, con token de un uso y vencimiento de 15 minutos.
5. Implementar POST /api/aprobaciones/:cotizacionId/ejecutar.
   - Modo mock: comprueba que la cotización está confirmada/no vencida y vuelve a
     evaluar justo antes de transaction.approve. Si bloquea, no ejecuta y crea
     recibo bloqueado.
   - Modo real: no ejecuta nada. Consulta estadoCotizacion y, con estado final,
     crea el recibo.
5b. Botón "Conectar Belo" en la navegación raíz (usa /api/belo/conectar de Slice 1)
   y un distintivo visible "Belo real" o "Simulado" según /api/belo/estado.
6. Generar Recibo para ejecutado, bloqueado, rechazado y expirado. El texto simple
   se arma desde datos deterministas: qué pasó, por qué, cuánto, regla aplicada,
   quién aprobó y fecha. Puede usar plantilla; no dependas de IA.
7. Construir la pantalla de inicio única (app/page.tsx) con tres bloques: resumen
   y chat (componentes de Slice 3) y propuestas pendientes con la tarjeta
   Aprobar/Revisar (tuyo). Desde ahí se llega a onboarding, simulador e historial
   de recibos. Aprobar se hace con un toque.
7c. Construir el historial de recibos, que cierra la demo (2:40–3:00), y la
   navegación que conecta resumen → propuesta → aprobar/revisar → approvalUrl →
   recibo.
8. Implementar GET /api/recibos y GET /api/recibos/:id, con schemas Zod.

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
9. Toast o timeline visual de estados de la cotización.
10. Un botón “pedir nueva cotización” visible cuando el link venció; vuelve a pasar
    por evaluar().
11. Página de auditoría que filtre recibos por estado.

FUERA DE ALCANCE
- Catálogo, evaluación de reglas, seed, detecciones, simulador, BeloAdapter y
  OAuth de Belo: Slice 1. Tú los consumes; no los copias ni importas el SDK de MCP.
- Dilemas y configuración/confirmación de reglas: Slice 2.
- Prompts, orquestación, cálculo de resumen, agentes y chat: Slice 3.
- Manejar tokens de Belo, códigos del mail o la página de confirmación de Belo: eso
  lo resuelven Belo y el adapter de Slice 1.

ENDPOINTS QUE IMPLEMENTAS
- POST /api/propuestas/:id/evaluar
- POST /api/aprobaciones/:propuestaId/iniciar
- GET /api/aprobaciones/:cotizacionId
- POST /api/aprobaciones/:cotizacionId/confirmar
- POST /api/aprobaciones/:cotizacionId/ejecutar
- GET /api/recibos
- GET /api/recibos/:id

REQUISITOS TÉCNICOS
- Usa transiciones de estado del contrato. Un cliente no puede enviar “ejecutada”,
  reglasAplicadas ni una Decision confiable.
- Mantén dos reevaluaciones explícitas: una antes de emitir cotización y otra
  inmediatamente antes de pedir la aprobación a Belo (en mock, antes de
  transaction.approve).
- Usa el approvalUrl devuelto por el adapter tal cual; no fabriques una segunda
  cotización en la UI.
- Todas las operaciones monetarias no bloqueadas obtienen CotizacionOperacion.
  Esto reconcilia el motor permitir/preguntar con el flujo de confirmación temporal
  de Belo.
- Un recibo usa monto/moneda de Propuesta o Movimiento confirmado, no un texto de IA.
- Mantén service role solo en servidor y activa RLS en las cinco tablas.
- La pantalla de inicio, la tarjeta, /aprobar y los recibos se usan bien en celular
  (375 px). Los textos dicen qué pasó en español simple: "No pagué esto porque es un
  comercio nuevo", nunca "regla 3 activada".
- Integra mocks cuando el endpoint ajeno no exista. La tarjeta y el recibo deben
  poder demostrarse con mockDecisionPregunta, mockCotizacion y mockRecibo.

RESPONSABILIDAD DE INTEGRACIÓN CONTINUA — paralela a la feature
- Cada 2–3 horas integra/verifica las cuatro ramas y reporta el error literal si
  main deja de correr. En cada ronda revisa las pantallas del guion a 375 px de
  ancho y avisa al owner si algo no entra en celular.
- Revisa que schemas.ts y mocks.ts acompañen cualquier cambio aprobado de contrato.
- Protege el camino P0 con placeholders o flags, no dejes una pantalla rota en main.
- No reescribas módulos ajenos: informa al owner y coordina la corrección.

CRITERIOS DE ACEPTACIÓN
- Propuesta bloqueada recibe Decision y Recibo sin generar cotización.
- Propuesta Preguntar muestra tarjeta, se reevalúa y obtiene approvalUrl de 15 minutos.
- Propuesta Permitir que mueve dinero también requiere confirmación en Belo (o en el
  Mock en modo mock).
- Cotización rechazada, vencida, no confirmada o usada no puede ejecutar.
- La reevaluación final ocurre antes de pedir la aprobación a Belo; en mock, antes de
  transaction.approve.
- En modo real, una conversión de monto chico termina en recibo ejecutado tras
  aprobarla en la app de Belo.
- Cada estado final tiene recibo con explicación, monto, moneda, reglas y aprobador.
- main sigue arrancando durante el hackathon.

ENTREGABLE
Código funcional en feature/slice-4-aprobacion-integracion, contrato y migración
inicial en main desde Día 0, flujo completo demostrable con mocks y endpoints reales,
más rondas de integración cada 2–3 horas documentadas brevemente en el chat/PR.
~~~

---

## ✅ Checklist humano

- [ ] Día 0: crear contrato, schemas, mocks, migración de cinco tablas y scaffolding.
- [ ] Verificar instalación y arranque de main en las cuatro computadoras.
- [ ] Definir fixtures mockDecisionPregunta, mockCotizacion, mockRecibo y transición final.
- [ ] Implementar evaluación de Propuesta sin duplicar evaluar().
- [ ] Construir tarjeta Aprobar/Revisar con causa, monto, regla y estado explícitos.
- [ ] Implementar la primera reevaluación antes de cotizar.
- [ ] Aplicar los cambios v2 del contrato (MCP real) y avisar en el chat.
- [ ] Configurar en cada entorno los modelos de IA, la clave de OpenAI, el tope real de Belo y el secreto de sesión.
- [ ] Implementar página /aprobar/[token] con evidencia propia, botón que pide la aprobación a Belo, aviso de "aprobá en tu app de Belo" y consulta de estado; confirmación simulada en mock.
- [ ] Implementar la segunda reevaluación antes de pedir la aprobación a Belo (en mock, antes de transaction.approve).
- [ ] Agregar "Conectar Belo" y el distintivo real/simulado en la navegación raíz.
- [ ] Crear recibos para ejecutado, bloqueado, rechazado y expirado.
- [ ] Armar la pantalla de inicio única (resumen, propuestas pendientes y chat) y el historial de recibos.
- [ ] Revisar las pantallas del guion en celular en cada ronda de integración.
- [ ] Hacer una ronda de salud de integración cada 2–3 horas.

## 🔗 Cómo te conectas con los demás slices

- **Slice 1** te entrega evaluar(), BeloAdapter (real y mock), el OAuth de Belo, sus cotizaciones y el estado de cada una. Tú compones el flujo y persistes estados, sin reimplementar reglas.
- **Slice 2** provee reglas activas y sus nombres/orígenes; se muestran en la tarjeta y recibo.
- **Slice 3** crea las Propuestas que llegas a evaluar y enlaza desde el Resumen al control humano.
- **Tú** eres el punto de coordinación para cambios de contrato, migraciones, mocks compartidos, root navigation y estado de main.

## 🏁 Definition of Done

- [ ] El contrato y la migración están disponibles para el equipo desde el Día 0.
- [ ] Una Propuesta del ingreso USD 800 recorre evaluar → tarjeta → cotización → approvalUrl → confirmar → reevaluar → ejecutar → recibo en mock.
- [ ] En real, una conversión de monto chico recorre evaluar → tarjeta → reevaluar → cotización de Belo → aprobar en la app de Belo → recibo ejecutado.
- [ ] Un estado bloqueado/rechazado/expirado también termina en recibo y no mueve saldo.
- [ ] approvalUrl vence a los 15 minutos y no admite uso doble.
- [ ] La pantalla de inicio muestra resumen, propuestas pendientes y chat, y desde ahí se llega al onboarding, simulador e historial.
- [ ] Todo el guion se puede recorrer en celular.
- [ ] Se registraron varias rondas de integración y main corre antes de grabar.
