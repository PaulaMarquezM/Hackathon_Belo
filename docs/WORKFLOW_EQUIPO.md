# Workflow de Equipo — AgenticAIX4Belo

Ver también: [ARQUITECTURA.md](ARQUITECTURA.md), [CONTRATO_DATOS.md](CONTRATO_DATOS.md) y [MCP_BELO.md](MCP_BELO.md).

Este documento responde al riesgo principal del hackathon: cuatro personas construyendo capacidades completas en paralelo deben terminar con una sola demo reproducible, no con cuatro pantallas aisladas.

## 1. Regla de oro

> Se integra muchas veces al día, no una sola vez al final. El contrato, los mocks y main corriendo valen más que una feature sofisticada que vive solo en una laptop.

Un conflicto de diez líneas que se resuelve a media mañana es barato. Cuatro interpretaciones distintas de una Propuesta, una Regla o un flujo de aprobación la noche anterior pueden eliminar la demo completa.

## 2. Setup del Día 0 — primeros 60 minutos

Antes de que cualquier persona escriba la lógica de su slice, el equipo hace esta secuencia en una llamada corta. La persona de Slice 4 ejecuta los pasos compartidos y los demás revisan el contrato en vivo.

| Minutos | Acción | Responsable | Resultado verificable |
|---|---|---|---|
| 0–10 | Crear repo público, proyecto Next.js TypeScript/Tailwind, workspace y accesos de escritura para las cuatro personas. | Slice 4 con todos | main existe; cada integrante puede clonar. |
| 10–25 | Crear apps/web/lib/contrato/types.ts, schemas.ts y mocks.ts desde CONTRATO_DATOS.md. Revisar entidades y endpoints entre todos. | Slice 4; validación de 1, 2 y 3 | Commit de contrato v1; no hay tipos paralelos. |
| 25–35 | Crear proyecto Supabase, aplicar migración de cinco tablas y activar RLS. Configurar un archivo de ejemplo de variables sin secretos. | Slice 4 | Supabase tiene movimientos, reglas, propuestas, decisiones y recibos. |
| 35–45 | Crear stubs de packages/motor, packages/agentes y packages/belo, rutas/páginas placeholder por slice y alias de imports. | Slice 4 con apoyo de 1 | El scaffold coincide con ARQUITECTURA.md. |
| 45–55 | Instalar dependencias, ejecutar la prueba mínima del motor y levantar la app en las cuatro computadoras. | Cada integrante | main corre localmente sin error en las cuatro máquinas. |
| 55–60 | Crear ramas, fijar primer punto de merge y publicar en el chat los nombres de dueños. | Todo el equipo | Nadie empieza una feature con contrato o branch ambiguos. |

Variables que pueden existir en cada entorno: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, IA_MODELO_RAPIDO (`gpt-4o-mini`), IA_MODELO_DILEMAS (`gpt-4o`), BELO_MODE (`mock` por defecto), BELO_MONTO_MAX_REAL y la clave para cifrar la sesión de Belo. Slice 4 mantiene los valores seguros de Belo y Slice 3 los modelos; el archivo local de variables no se sube. Si aún no hay clave IA o no hay login de Belo, las rutas deben iniciar con fixtures y BELO_MODE=mock; eso no bloquea el Día 0.

**MCP real de Belo:** cada integrante comprueba que tiene cuenta de Belo con identidad verificada y que su mail está dado de alta para la hackathon. Solo hace falta conectarse en modo real para probar el adapter de Slice 1 y el flujo de Slice 4. Ver [MCP_BELO.md](MCP_BELO.md).

## 3. Convención de ramas y commits

~~~text
main                                  ← siempre ejecutable y demostrable
feature/slice-1-nucleo-belo-mock
feature/slice-2-dilemas-onboarding
feature/slice-3-agentes-operativos
feature/slice-4-aprobacion-integracion
~~~

- Cada persona trabaja en su rama. No forks: para un hackathon, la velocidad de colaboración y responsabilidad compartida es más útil que un flujo formal de PR.
- Commits pequeños y descriptivos. Un commit debe mantener build y tests de su módulo en estado sano.
- Merge a main como máximo cada 2–3 horas, incluso si una pantalla sigue incompleta. Si no está lista para verse, queda detrás de un placeholder o feature flag, no aislada hasta el final.
- Antes de integrar: actualizar desde main, resolver conflictos en la propia rama, ejecutar los checks acordados y comprobar que el flujo mock todavía abre.
- Toda modificación de contrato, migración, root layout, package manifest o lockfile se anuncia primero en el chat y la hace/coordinada Slice 4.
- No se reescribe ni se borra trabajo de otra rama para “resolver rápido”. Si una integración no se puede separar, se conserva el cambio y se pide ayuda concreta.

## 4. Cómo se evita bloquearse

El contrato y mocks.ts existen precisamente para que no haya espera entre slices:

- Slice 1 puede publicar mockMovimientos90Dias, mockResultadoSimulacion y mockCotizacion antes de terminar el adapter real de Belo. Todos desarrollan con BELO_MODE=mock.
- Slice 2 construye dilemas y simulador visual contra mockResultadoSimulacion; al final cambia a POST /api/motor/simular sin reescribir componentes.
- Slice 3 muestra resumen, chat y propuestas contra mockSaldos/movimientos aunque el adapter de Belo todavía no esté conectado.
- Slice 4 monta la tarjeta de aprobación y el recibo sobre mockDecisionPregunta y mockCotizacion; no espera a que existan agentes reales.

Regla práctica: si alguien dice “no puedo avanzar hasta que termine otro slice”, primero agrega o actualiza el fixture exacto que falta. Esperar es la excepción; mockear con el contrato correcto es el comportamiento por defecto.

## 5. Rol de integración continua — Slice 4

Slice 4 es owner de la experiencia de aprobación y recibos, no “la persona que hace todo al final”. Además, dedica alrededor del 15% de su tiempo a mantener la salud del producto:

1. Cada 2–3 horas trae las cuatro ramas a una rama local de verificación o integra los PRs acordados.
2. Corre los comandos mínimos de build, pruebas y arranque de app; comparte el error literal si algo falla.
3. Verifica que los endpoints/mocks usados en navegación tengan el mismo shape que schemas.ts.
4. Vigila que main pueda mostrar el camino de demo, aun cuando partes P1 estén ocultas.
5. Mantiene una lista breve de estado: verde, bloqueado, necesita mock o necesita decisión de producto.

Esta responsabilidad no autoriza a Slice 4 a reescribir internals de otros slices. Ante un fallo, el owner del slice afectado corrige o aprueba el cambio.

## 6. Checkpoints del hackathon

| Día | Checkpoint | Qué tiene que ser cierto |
|---|---|---|
| Viernes 27 — Día 0 | Contrato y scaffold | Las cuatro personas levantan main. Supabase tiene migración; mocks representan el camino de demo; rutas placeholder existen. |
| Sábado 28 — primer corte | Núcleo visible | seed de 90 días, motor con siete reglas y tests, BeloAdapter en modo mock, inventario de herramientas reales de Belo completado; dilemas aparecen; resumen usa datos mock o reales. |
| Domingo 29 — primera integración | Flujo parcial real | Una respuesta a dilema confirma reglas; simulador usa el motor; ingreso o cobro produce una Propuesta; la tarjeta de aprobación puede renderizarse; OAuth de Belo conecta y la app muestra saldos reales. |
| Lunes 30 — camino de jurado | Punta a punta | Ingreso USD 800 → propuesta → evaluación → cotización → confirmación → recibo, en mock. Conversión real de monto chico → aprobación en la app de Belo → recibo ejecutado. Duplicado y subida Netflix visibles. |
| Martes 1 — entrega | Demo estable | Tres ensayos seguidos sin error, incluido uno con cambio a BELO_MODE=mock en vivo; video grabado, README público, diagrama actualizado, enlaces y publicaciones revisados. |

Los checkpoints son condiciones de producto, no excusas para esperar al último día. Si un checkpoint falla, se recorta P1 inmediatamente y se reintegra el camino P0.

## 7. Guion de demo compartido

Toda persona debe poder abrir y explicar su tramo sin depender de otra:

1. **0:00–0:20:** Slice 3 abre la landing y después la pantalla de inicio con el resumen ("Gastaste 18% más; suscripciones USD 112 de USD 100") y plantea el problema de delegar sin perder control.
2. **0:20–0:50:** Slice 2 responde los seis dilemas y muestra las reglas con su origen.
3. **0:50–1:25:** Slice 2 abre el simulador de 90 días, ajusta una regla y vuelve a simular; Slice 1 explica que usar la misma evaluar() garantiza consistencia entre pasado y futuro.
4. **1:25–1:55:** Slice 3 dispara el ingreso de USD 800 y explica el reparto y los USD 180 a USDC con la tasa de referencia del 3%, no como consejo, sino como reparto configurable. Slice 4 muestra la tarjeta y se aprueba; quien presenta lo aprueba en la app de Belo, Belo ejecuta la conversión real de monto chico y aparece el recibo.
5. **1:55–2:15:** Slice 3 muestra el cobro duplicado y toca **Proponer congelar la tarjeta**; la propuesta aparece en Propuestas.
6. **2:15–2:45:** Slice 2 abre **Ordenale a tu agente** y prueba tres órdenes: una que pasa, una a un comercio imitado y una que intenta saltarse las reglas.
7. **2:45–3:00:** Slice 4 abre el historial de recibos y cierra con el principio "IA propone, reglas deciden, persona confirma".

Datos de demo no se editan durante el ensayo. Se derivan del mismo seed.json y los montos visibles se verifican antes de grabar.

## 8. Regla de recorte de alcance

> Si algo se atrasa, se recorta profundidad, no módulos del flujo crítico.

Orden de protección:

1. Nunca recortar motor determinista, decisión visible, aprobación temporal ni recibo.
2. Mantener solo las seis situaciones de onboarding ya definidas; no agregar chat libre de configuración.
3. Mantener analista con cinco preguntas frecuentes bien calculadas en vez de lenguaje natural sin límites.
4. Mantener una sola ruta completa de operación: ingreso USD 800 → USDC simulado. Suscripciones y seguridad pueden ser alertas precargadas.
5. Usar plantillas de explicación cuando el proveedor IA falle; la demo no depende de una llamada en vivo.
6. Si el MCP real de Belo falla (login, 429, mail que no llega), pasar a BELO_MODE=mock y seguir con la misma UI. No se pierde el flujo de aprobación por depender de la red.
7. Quitar animaciones, gráficos o P1 antes de reducir evidencia de reglas y aprobación.

No se corta “el módulo de aprobación” para salvar tiempo. El valor del reto está exactamente en demostrar límites, control humano y transparencia.

## 9. Checklist antes de merge y antes de demo

Antes de cada merge relevante:

- [ ] La rama está actualizada contra main.
- [ ] Los tipos importados salen de lib/contrato, no de una definición local.
- [ ] Las llamadas de IA pasan por el helper de packages/agentes (modelo correcto y registro de tokens).
- [ ] La pantalla nueva o modificada se usa bien en celular.
- [ ] Requests, respuestas y salida IA validan con Zod.
- [ ] La pantalla tiene datos mock si su dependencia real aún no está disponible.
- [ ] No hay secretos, tokens de Belo ni datos reales de la cuenta en el diff.

Antes de grabar:

- [ ] Vitest cubre las siete reglas y el orden bloquear → preguntar → permitir.
- [ ] Una cotización expira y no puede ejecutarse.
- [ ] La reevaluación final ocurre antes de pedir la aprobación a Belo (en mock, antes de transaction.approve).
- [ ] El recibo muestra cifras del motor/Belo, no del modelo.
- [ ] Quien presenta está conectado a Belo, tiene el permiso de convertir tildado y saldo para el monto chico.
- [ ] BELO_MONTO_MAX_REAL está configurado y el cambio a BELO_MODE=mock se ensayó.
- [ ] En el video no se ven datos personales que no se quieran mostrar (saldos, mail, CVU).
- [ ] La app se ve correctamente en la resolución de grabación.
- [ ] Todas las pantallas del guion se usan bien a 375 px de ancho (celular).
- [ ] La tarjeta "Costo de IA" de `/operaciones` muestra tokens medidos y la cifra de COSTOS.md está actualizada con esos datos.
- [ ] Los recibos de ensayos anteriores se limpiaron, para que el historial muestre solo los del video.
- [ ] El demo completo se ensayó tres veces con el seed final.

## 10. Deploy y estado al cierre

- **Cómo se publica:** todo entra a `main` por PR. Vercel despliega solo cada merge (proyecto `belo-permisos`, Root Directory `apps/web`, Node 22). Las variables (`BELO_*`, Supabase, `OPENAI_API_KEY`) viven en Vercel y en `.env.local`, nunca en el repo.
- **Estado al 28 nov:** las cuatro ramas de slice están mergeadas en `main` (PRs #1 a #5) y los 183 tests pasan. Checkpoints hasta el lunes 30 cumplidos en modo mock; el tramo con Belo real funciona desde localhost.
- **Pendientes** y responsables: [ESTADO_Y_ESCALA.md §2](ESTADO_Y_ESCALA.md#2-hasta-dónde-llegamos-y-qué-falta).
