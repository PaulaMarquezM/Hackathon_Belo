# Slice 4 — Aprobación Humana, Recibos e Integración Continua

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md).

## 🎯 Tu misión en una frase

Crear el contrato y la base común desde la hora 1, convertir las decisiones del motor en una experiencia de revisión y aprobación temporal visible, emitir recibos auditables y mantener main integrado durante todo el hackathon.

## 📦 Contexto del producto

Tu trabajo es donde el usuario siente que conserva control. Una Propuesta de otro agente no equivale a una operación. Tú muestras qué se quiere hacer, cuánto, por qué y bajo qué regla; reevalúas antes de cotizar; simulas la approval_url temporal; exiges confirmación; reevalúas antes de ejecutar; y generas un recibo incluso si el resultado fue bloquear, rechazar o expirar.

También arrancas el trabajo compartido: types.ts, schemas.ts, mocks.ts y la migración de las cinco tablas. Eso no significa que implementes los otros slices. Tu rol de integración debe ocupar una porción pequeña y frecuente del tiempo, mientras construyes tu capacidad vertical.

---

## 🧠 Prompt listo para Codex / Claude Code

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo.

~~~text
ROL
Eres un ingeniero full-stack senior responsable de “Aprobación Humana, Recibos e
Integración Continua” de Belo Permisos. Construyes la capa donde una propuesta se
vuelve una decisión visible, una cotización temporal, una confirmación y finalmente
un recibo simulado. Además cuidas el contrato y la salud de main durante el
hackathon. Trabajas con Next.js, TypeScript, Supabase, Zod y Tailwind.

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
   a llamar evaluar(). Si sigue permitido, usa el adapter de Belo Mock para crear
   CotizacionOperacion y approvalUrl temporal. Para una decisión Permitir, también
   se emite cotización si mueve dinero: permitir significa sin revisión de política
   adicional, no saltarse la confirmación tipo Belo.
4. Construir la página /aprobar/[token]. Debe mostrar destino, monto, moneda,
   comisión, vencimiento y estado de la cotización. Al confirmar/rechazar llama
   POST /api/aprobaciones/:cotizacionId/confirmar. No implementes email/OTP real:
   simula la confirmación, pero conserva token de un uso y vencimiento de 15 minutos.
5. Implementar POST /api/aprobaciones/:cotizacionId/ejecutar. Comprueba que la
   cotización está confirmada/no vencida y vuelve a evaluar justo antes de invocar
   transaction.approve. Si la reevaluación bloquea, no ejecuta y crea recibo bloqueado.
6. Generar Recibo para ejecutado, bloqueado, rechazado y expirado. El texto simple
   se arma desde datos deterministas: qué pasó, por qué, cuánto, regla aplicada,
   quién aprobó y fecha. Puede usar plantilla; no dependas de IA.
7. Construir historial de recibos y dashboard/navegación raíz que conecte:
   resumen → propuesta → aprobar/revisar → approvalUrl → recibo.
8. Implementar GET /api/recibos y GET /api/recibos/:id, con schemas Zod.

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
9. Toast o timeline visual de estados de la cotización.
10. Un botón “crear nueva cotización” visible cuando el enlace venció.
11. Página de auditoría que filtre recibos por estado.

FUERA DE ALCANCE
- Catálogo, evaluación de reglas, seed, detecciones, simulador y herramientas MCP:
  Slice 1. Tú las consumes; no las copias.
- Dilemas y configuración/confirmación de reglas: Slice 2.
- Prompts, orquestación, cálculo de resumen, agentes y chat: Slice 3.
- Cuentas reales, credenciales reales de Belo, transferencias reales, emails y OTP
  reales.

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
  inmediatamente antes de transaction.approve.
- Genera approvalUrl con el token devuelto por Belo Mock; no fabriques una segunda
  cotización en la UI.
- Todas las operaciones monetarias no bloqueadas obtienen CotizacionOperacion.
  Esto reconcilia el motor permitir/preguntar con el flujo de confirmación temporal
  de Belo.
- Un recibo usa monto/moneda de Propuesta o Movimiento confirmado, no un texto de IA.
- Mantén service role solo en servidor y activa RLS en las cinco tablas.
- Integra mocks cuando el endpoint ajeno no exista. La tarjeta y el recibo deben
  poder demostrarse con mockDecisionPregunta, mockCotizacion y mockRecibo.

RESPONSABILIDAD DE INTEGRACIÓN CONTINUA — paralela a la feature
- Cada 2–3 horas integra/verifica las cuatro ramas y reporta el error literal si
  main deja de correr.
- Revisa que schemas.ts y mocks.ts acompañen cualquier cambio aprobado de contrato.
- Protege el camino P0 con placeholders o flags, no dejes una pantalla rota en main.
- No reescribas módulos ajenos: informa al owner y coordina la corrección.

CRITERIOS DE ACEPTACIÓN
- Propuesta bloqueada recibe Decision y Recibo sin generar cotización.
- Propuesta Preguntar muestra tarjeta, se reevalúa y obtiene approvalUrl de 15 minutos.
- Propuesta Permitir que mueve dinero también requiere confirmación temporal del Mock.
- Cotización rechazada, vencida, no confirmada o usada no puede ejecutar.
- Una cotización confirmada se reevalúa antes de transaction.approve.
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
- [ ] Implementar página /aprobar/[token] con expiración y confirmación/rechazo.
- [ ] Implementar la segunda reevaluación antes de transaction.approve.
- [ ] Crear recibos para ejecutado, bloqueado, rechazado y expirado.
- [ ] Conectar navegación raíz e historial de recibos.
- [ ] Hacer una ronda de salud de integración cada 2–3 horas.

## 🔗 Cómo te conectas con los demás slices

- **Slice 1** te entrega evaluar(), el adapter de Belo Mock, sus cotizaciones y ejecución. Tú compones el flujo y persistes estados, sin reimplementar reglas.
- **Slice 2** provee reglas activas y sus nombres/orígenes; se muestran en la tarjeta y recibo.
- **Slice 3** crea las Propuestas que llegas a evaluar y enlaza desde el Resumen al control humano.
- **Tú** eres el punto de coordinación para cambios de contrato, migraciones, mocks compartidos, root navigation y estado de main.

## 🏁 Definition of Done

- [ ] El contrato y la migración están disponibles para el equipo desde el Día 0.
- [ ] Una Propuesta del ingreso USD 800 recorre evaluar → tarjeta → cotización → approvalUrl → confirmar → reevaluar → ejecutar → recibo.
- [ ] Un estado bloqueado/rechazado/expirado también termina en recibo y no mueve saldo.
- [ ] approvalUrl vence a los 15 minutos y no admite uso doble.
- [ ] La navegación raíz permite llegar al resumen, control de aprobación e historial.
- [ ] Se registraron varias rondas de integración y main corre antes de grabar.
