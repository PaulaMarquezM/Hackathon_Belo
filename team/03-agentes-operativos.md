# Slice 3 — Agentes Operativos: Ahorro, Suscripciones, Seguridad y Analista

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md).

## 📍 Estado al cierre (28 nov 2026)

- ✅ **Orquestador y agentes:** ahorro e inversión (reparto de USD 800 → USD 180 a USDC), suscripciones, seguridad y analista. 38 tests.
- ✅ **Resumen y chat:** en Inicio y en `/operaciones`, con preguntas frecuentes calculadas por código.
- ✅ **Helper de IA:** `generarConIA`, con modelo por uso, registro de tokens y costo, y respaldo determinista.
- ✅ **Mejoras finales:** aplicar las reglas activas, retomar la misma cotización y filtros por consulta.
- ⏳ **Congelar la tarjeta:** falta un botón en la alerta "Posible cobro duplicado" que prepare la propuesta `congelar_tarjeta` y la mande a Propuestas. Es el tramo 2:15–2:40 del guion.
- Estado general: [docs/ESTADO_Y_ESCALA.md](../docs/ESTADO_Y_ESCALA.md).

## 🎯 Tu misión en una frase

Construir las capacidades visibles que interpretan eventos y preguntas financieras: un orquestador que elige el especialista, agentes que producen propuestas JSON estrictas y pantallas de Resumen y Chat cuyos números son calculados por código.

## 📦 Contexto del producto

Este slice da utilidad inmediata al agente. La persona debe poder abrir el resumen y entender por qué sus suscripciones exceden el tope, qué gasto parece duplicado, cómo se repartió un ingreso y cuánto gastó en una semana.

La parte importante es la disciplina: el modelo no calcula totales, no decide seguridad y no mueve dinero. El código extrae hechos de Movimiento, Saldo, Regla y AlertaSeguridad; la IA los convierte en lenguaje claro o en una Propuesta con la forma exacta. Toda Propuesta pasa después al motor de Slice 1 y al control humano de Slice 4.

---

## 🧠 Prompt listo para Codex

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo.

~~~text
ROL
Eres un ingeniero full-stack con experiencia en IA aplicada responsable de los
“Agentes Operativos” de AgenticAIX4Belo. Construyes orquestar(), los agentes de
ahorro/inversión, suscripciones, seguridad y analista, más las pantallas Resumen y
Chat. Trabajas con Next.js, TypeScript, Vercel AI SDK y Zod en un monorepo con
cuatro owners.

CONTEXTO OBLIGATORIO
Lee antes de programar:
- apps/web/lib/contrato/types.ts
- apps/web/lib/contrato/schemas.ts
- apps/web/lib/contrato/mocks.ts
- docs/CONTRATO_DATOS.md

Solo las entidades del contrato son válidas. Ningún agente tiene permiso para
invocar exchange.fx, card.manage o transaction.approve. El código calcula los
números y el modelo explica/proporciona JSON validado.
Trabajas exclusivamente dentro de:
- packages/agentes/ (incluye el helper de IA compartido)
- apps/web/app/(operaciones)/
- apps/web/app/api/eventos/
- apps/web/app/api/orquestar/
- apps/web/app/api/resumen/
- apps/web/app/api/chat/
- apps/web/components/operaciones/

OBJETIVO FUNCIONAL P0 — debe funcionar para la demo
0. PRIMER MERGE: crear el helper de IA en packages/agentes, el único punto por
   donde pasa toda llamada al modelo (también las de Slice 2). Usa Vercel AI SDK
   con `@ai-sdk/openai` y dos modelos, configurables por entorno:
   - IA_MODELO_RAPIDO=gpt-4o-mini para orquestador, analista, suscripciones,
     seguridad y ahorro;
   - IA_MODELO_DILEMAS=gpt-4o solo para dilemas → reglas.
   Registra en cada llamada modelo, tokens de entrada y salida y costo calculado
   con la tabla de docs/COSTOS.md. Para la demo, los registros viven en memoria del
   servidor.
1. Implementar orquestar(entrada). Para eventos conocidos, enruta con código:
   ingreso → ahorro_inversion; cobro → primero seguridad y/o suscripciones según
   detección. Para chat libre, usa una clasificación breve validada para enviar a
   analista, suscripciones, seguridad o ahorro_inversion.
2. Agente de ahorro/inversión: ante el ingreso fixture de USD 800, calcula con
   código impuestos configurados, gastos fijos, colchón intocable y excedente.
   Produce Propuesta JSON para conversión a USDC por USD 180 solo si la regla de
   producto/autorización existe. Muestra la tasa de referencia del 3% anual que
   devuelve account.yields (seed de Slice 1) y el rendimiento estimado calculado
   por código, aclarando que es variable y tiene riesgo; no uses “te recomiendo
   comprar”. Con Belo conectado, usa la tasa real (`yield.rate`) en vez del 3%.
   Por defecto propone solo stablecoins (USDC o USDT). BTC, ETH, SOL u oro
   (XAU₮) solo si la persona los autorizó en inversion_autorizada y dentro de su
   tope de volátiles. Muestra el precio y el costo de la conversión (spread) que
   devuelve el adapter. Nunca uses precios para predecir o recomendar (ver
   docs/MCP_BELO.md §7.2).
3. Agente de suscripciones: calcula recurrentes, monto mensual y aumentos desde
   movimientos. Debe identificar Netflix +20% del seed y comparar USD 112 contra
   el tope de USD 100. El modelo redacta alerta; el cálculo y la comparación son
   deterministas.
4. Agente de seguridad: recibe detección hecha por Slice 1. Redacta una alerta
   simple para duplicado o comercio nuevo y puede crear Propuesta de congelar
   tarjeta, sin ejecutar card.manage.
5. Agente analista: responder al menos cinco preguntas frecuentes con totales
   calculados por código, por ejemplo: cuánto gasté esta semana, cuánto llevo en
   suscripciones, cuál fue mi mayor gasto, cuánto recibí y qué comercios son nuevos.
   En chat, el modelo solo explica el resultado y devuelve fuentes de movimientos.
6. Construir los componentes de Resumen: saldos, alerta de Netflix, alerta de
   seguridad, resumen de suscripciones y acceso visible a la propuesta de ingreso.
   Se exportan como componentes para la pantalla de inicio única que arma Slice 4.
7. Construir el componente de Chat con respuestas de analista, estados de carga y
   respuestas predeterminadas si el proveedor IA falla. También va en la pantalla
   de inicio.
7b. Construir la tarjeta "Costo de IA": tokens y costo de la sesión, y la
   proyección "costo de IA por usuario al mes" (llamadas medidas × 30 por mes).
   Antes de grabar, actualizar docs/COSTOS.md con las cifras medidas.
8. Exponer POST /api/eventos, POST /api/orquestar, GET /api/resumen y
   POST /api/chat. Valida requests y responses con Zod.

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
9. Persistir los registros de uso de IA en Supabase (requiere acuerdo: sería una
   sexta tabla).
10. Añadir explicación de por qué un agente fue seleccionado para una pregunta de chat.

FUERA DE ALCANCE
- Implementar reglas, detecciones, saldos, simulador o adapter de Belo (MCP real y mock): Slice 1.
- Dilemas, edición/confirmación de reglas: Slice 2.
- Decidir/aprobar, cotizar, ejecutar, persistir Decision o emitir Recibo: Slice 4.
- Recomendación financiera personalizada, operaciones reales y herramientas que
  mueven dinero.

ENDPOINTS QUE IMPLEMENTAS
- POST /api/eventos
- POST /api/orquestar
- GET /api/resumen
- POST /api/chat

REQUISITOS TÉCNICOS
- Cada agente tiene prompt propio y schema de salida propio dentro de packages/agentes.
  Usa generateObject o salida estructurada; no parsees prosa para crear Propuesta.
- Antes de llamar al modelo, construye un contexto pequeño y calculado por código.
  No envíes los 90 días completos ni secretos. Objetivo: unas 30 llamadas por
  usuario al mes, con prompts cortos.
- Nadie llama al modelo sin pasar por el helper de IA: así se elige el modelo
  correcto y se registran los tokens.
- Los costos salen de los tokens reales que devuelve el proveedor y de la tabla de
  precios de docs/COSTOS.md; no inventes cifras.
- Resumen, chat y tarjeta de costo se usan bien en celular (375 px). Textos en
  español simple, sin jerga.
- Las propuestas creadas deben comenzar en borrador o pendiente_evaluacion y cumplir
  exactamente el schema Propuesta. Guarda/retorna el agente de origen.
- Si la IA no valida, reintenta una vez con corrección y luego devuelve fixture
  estable. La pantalla no debe quedar bloqueada.
- Las cifras visibles salen de funciones deterministas pequeñas y testeables:
  calcularResumen, detectarSuscripciones, calcularRepartoIngreso y responderPregunta.
- Usa mockResumen, mockPropuestaIngreso, mockAlertaDuplicado y mockRespuestaChat
  al principio para avanzar sin esperar al MCP real.

CRITERIOS DE ACEPTACIÓN
- El Resumen evidencia Netflix +20%, suscripciones USD 112/100 y al menos una alerta
  de seguridad con datos del seed.
- El ingreso USD 800 produce un reparto explicable y Propuesta válida; no ejecuta
  dinero ni cambia saldos.
- Cinco preguntas frecuentes retornan números correctos aunque el proveedor IA esté
  apagado.
- Cada llamada de IA queda registrada con modelo y tokens, y la tarjeta muestra el
  costo proyectado por usuario al mes.
- La propuesta de ahorro muestra la tasa (real de Belo o 3% en mock), el precio y el costo de la conversión, variable y con riesgo, y solo productos autorizados.
- La salida del modelo nunca es usada como hecho financiero sin validación/cálculo.
- Ningún archivo de este slice llama una herramienta monetaria de Belo Mock.
- pnpm dev funciona con tu rama integrada.

ENTREGABLE
Código funcional en feature/slice-3-agentes-operativos, prompts/schemas versionados,
fixtures publicados desde el primer día y merges pequeños a main cada 2–3 horas.
Deja documentado en el PR cuál función calculó cada cifra usada en la demo.
~~~

---

## ✅ Checklist humano

- [ ] Leer contrato y verificar qué campos puede crear/leer el Slice 3.
- [ ] Publicar fixtures de resumen, propuesta de ingreso, alerta de duplicado y chat.
- [ ] Publicar el helper de IA con los dos modelos y el registro de tokens en el primer merge.
- [ ] Crear funciones puras de cálculo antes de escribir prompts.
- [ ] Implementar orquestar() para eventos conocidos por código.
- [ ] Crear prompts cortos y schemas separados para analista, suscripciones, seguridad y ahorro/inversión.
- [ ] Hacer que el ingreso USD 800 proponga el reparto con excedente USD 180 de forma reproducible.
- [ ] Verificar Netflix +20% y suscripciones USD 112 vs USD 100 contra el seed real.
- [ ] Implementar Resumen con fallback mock y un Chat con cinco preguntas frecuentes, como componentes para la pantalla de inicio.
- [ ] Construir la tarjeta "Costo de IA" y actualizar docs/COSTOS.md con lo medido antes de grabar.
- [ ] Confirmar que ninguna salida de este slice ejecuta, cotiza o aprueba dinero.

## 🔗 Cómo te conectas con los demás slices

- **Slice 1** provee movimientos, saldos, tasas, detecciones y evaluación posterior. Tú consumes hechos y no los recalculas de forma incompatible.
- **Slice 2** provee reglas activas que se incluyen como contexto limitado para reparto y explicaciones, pero no las cambias.
- **Slice 4** recibe tus Propuestas para evaluar, cotizar, aprobar y convertir en recibos. Coordina con él el link desde Resumen hacia la tarjeta de decisión.

## 🏁 Definition of Done

- [ ] Resumen abre con datos mock y con datos reales del seed sin cambiar los componentes.
- [ ] Netflix +20%, USD 112/100 y un duplicado se pueden señalar visualmente en menos de 20 segundos.
- [ ] Evento ingreso USD 800 termina en una Propuesta válida, nunca en una operación ejecutada.
- [ ] Chat responde cinco preguntas frecuentes con cifras calculadas y explicación simple.
- [ ] Cada salida IA está validada por Zod y tiene fallback demostrable.
- [ ] Los tramos 0:00–0:30, la propuesta de 1:45–2:15 y la alerta de 2:15–2:40 del guion pueden ejecutarse sin apoyo de otro slice.
- [ ] Resumen y chat se usan bien en celular.
- [ ] El costo de IA por usuario al mes se muestra con tokens medidos.
