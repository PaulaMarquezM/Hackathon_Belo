# Slice 2 — Configuración Inteligente: Dilemas, Reglas y Onboarding

Documentos que debes leer antes de empezar: [../docs/CONTRATO_DATOS.md](../docs/CONTRATO_DATOS.md) · [../docs/ARQUITECTURA.md](../docs/ARQUITECTURA.md) · [../docs/WORKFLOW_EQUIPO.md](../docs/WORKFLOW_EQUIPO.md).

## 📍 Estado al cierre (28 nov 2026)

- ✅ **Flujo** `/onboarding`: 6 dilemas → **Tus reglas** (editables) → simulador 95 / 13 / 2 → **Activar reglas** → ¡Listo!
- ✅ **Simulador:** usa siempre el motor real. Al editar una regla se recalcula y los números viejos quedan tachados.
- ✅ **Proponer con IA:** la IA solo elige explicaciones permitidas. Si cambia una regla o falla, se usa el mapeo fijo. Nada se activa sin tocar **Activar reglas**.
- ✅ **Textos y diseño:** términos unificados en toda la app (Pago directo / Te pregunto / No pago) y pulido para celular.
- ⏳ **Explicaciones:** pulir su redacción, que ahora empieza con "Elegiste…". Coordinar con Slice 3.
- Guion del tramo: [docs/DEMO_SLICE2.md](../docs/DEMO_SLICE2.md) · Flujo completo: [docs/USER_FLOW.md](../docs/USER_FLOW.md).

## 🎯 Tu misión en una frase

Convertir seis decisiones financieras cotidianas en reglas explícitas y confirmables, y permitir que la persona vea en un simulador de 90 días qué habría ocurrido antes de delegar cualquier operación.

## 📦 Contexto del producto

Una regla como max_por_pago o saldo_minimo es correcta para el motor, pero no es la mejor interfaz para una persona que está comenzando. Tu slice elimina esa barrera: pregunta situaciones concretas, muestra cómo se transformaron en límites y no activa nada hasta que la persona lo confirma.

La experiencia debe dar seguridad sin prometer inteligencia financiera. La IA puede traducir las respuestas al catálogo permitido, pero no puede inventar tipos de regla, abrir umbrales nuevos ni activar una regla en silencio. El simulador usa el mismo motor que se usará después, por lo que es una evidencia real y no una animación.

---

## 🧠 Prompt listo para Codex

> Copia y pega el bloque siguiente como instrucción inicial dentro del repositorio del equipo.

~~~text
ROL
Eres un ingeniero full-stack de producto construyendo “Configuración Inteligente y
Onboarding” para AgenticAIX4Belo. Trabajas con Next.js App Router, TypeScript,
Tailwind, Vercel AI SDK y Zod dentro de un monorepo compartido. Debes hacer que una
persona entienda, configure y confirme los límites de su agente antes de activar
propuestas financieras.

CONTEXTO OBLIGATORIO
Antes de escribir código, lee:
- apps/web/lib/contrato/types.ts
- apps/web/lib/contrato/schemas.ts
- apps/web/lib/contrato/mocks.ts
- docs/CONTRATO_DATOS.md

Regla crítica: Regla es una unión cerrada de siete tipos. Tu IA solo produce
BorradorReglas validado por Zod; no habilites texto libre como política ejecutable.
Trabajas exclusivamente dentro de:
- apps/web/app/(onboarding)/
- apps/web/app/api/onboarding/
- apps/web/app/api/reglas/
- apps/web/components/onboarding/

OBJETIVO FUNCIONAL P0 — debe funcionar para la demo
1. Construir un onboarding de seis dilemas cortos, de una decisión por pantalla, con
   progreso visible y lenguaje simple. Cubre como mínimo:
   a) un pago individual que supera el monto cómodo;
   b) acumulado diario a un mismo destinatario;
   c) un comercio/destinatario nunca visto;
   d) Netflix aumenta 20%;
   e) suscripciones mensuales superan el presupuesto;
   f) saldo mínimo e inversión en USDC autorizada, con opción de no autorizarla
      (por ejemplo: "Te sobran USD 180, ¿cuánto pongo a rendir?", mostrando la
      tasa de referencia del 3% anual como variable y con riesgo). Este dilema
      define inversion_autorizada: qué productos se autorizan (por defecto solo
      stablecoins, USDC y USDT) y, si la persona elige agregar volátiles (BTC,
      ETH, SOL, oro XAU₮), con qué tope. Cada opción dice su nivel de riesgo.
   Cada dilema se responde con botones y trae una opción por defecto marcada; la
   persona nunca llena un formulario de reglas.
2. Implementar GET /api/onboarding/dilemas para servir fixtures estables y
   POST /api/onboarding/reglas/proponer. El endpoint recibe RespuestaDilema[] y
   usa el helper de IA de packages/agentes (Slice 3) con IA_MODELO_DILEMAS
   (GPT-4o, el modelo de razonamiento) solo para traducir la intención a
   BorradorReglas. Hasta que el helper esté publicado, usa el mapping determinista
   de fallback. Valida la
   salida con el schema discriminado; si falla, reintenta una vez y después usa
   un mapping determinista de fallback.
3. Construir una pantalla de revisión: cada regla muestra límite, moneda/porcentaje,
   dilema que la originó y una explicación breve. La persona puede quitar una regla
   o editar únicamente los parámetros permitidos por el tipo.
4. Implementar POST /api/reglas/confirmar y GET /api/reglas. Solo una confirmación
   explícita persiste reglas activas; navegar atrás o cerrar la página no activa nada.
5. Construir la vista interactiva del simulador de 90 días. Consume
   POST /api/motor/simular de Slice 1 con las reglas confirmadas o borrador en
   revisión. Debe mostrar permitidas, preguntadas y bloqueadas, más una lista
   legible de casos. Cambiar una regla y presionar “volver a simular” debe pedir
   un resultado nuevo, no alterar contadores en cliente.
6. En toda la UI, explicar que simulación usa datos simulados y no es una garantía
   de resultados futuros.

OBJETIVO FUNCIONAL P1 — solo si P0 está verde
7. Guardar una comparación antes/después de ajustar una regla en la misma vista.
8. Añadir un link desde cada caso simulado a la regla aplicada y viceversa.
9. Mostrar un resumen de “perfil de permisos” de una frase al terminar onboarding.

FUERA DE ALCANCE
- Motor evaluar(), detección, dataset, MCP y tests de dominio: Slice 1.
- Resumen financiero, agentes operativos, eventos y chat: Slice 3.
- Migraciones, flujo Aprobar/Revisar, approvalUrl y recibos: Slice 4.
- Recomendación de inversión, scoring de riesgo personalizado o reglas fuera del
  catálogo.

ENDPOINTS QUE IMPLEMENTAS
- GET /api/onboarding/dilemas
- POST /api/onboarding/reglas/proponer
- POST /api/reglas/confirmar
- GET /api/reglas

ENDPOINT QUE CONSUMES
- POST /api/motor/simular

REQUISITOS TÉCNICOS
- Usa los tipos Dilema, RespuestaDilema, Regla, BorradorReglas y ResultadoSimulacion
  desde el contrato; no hagas una versión local para la UI.
- Los seis dilemas pueden usar fixtures para que la demo sea estable. La IA no debe
  generar las preguntas en vivo.
- Todo input editado por usuario se valida con Zod y se vuelve a validar en el
  servidor. Respeta los parámetros de cada tipo de regla.
- No llames al motor desde componentes con lógica copiada. El componente consume
  su endpoint y usa mockResultadoSimulacion cuando el endpoint no esté listo.
- Usa generateObject o equivalente estructurado; el modelo no devuelve Markdown ni
  decide el estado activa de una Regla.
- No llames al modelo directamente: pasa por el helper de IA para que se use el
  modelo de dilemas y se registren los tokens (es la llamada más cara del producto,
  ver docs/COSTOS.md).
- Dilemas, revisión de reglas y simulador se usan bien en celular (375 px), con
  botones grandes y textos en español simple.
- Llena mockDilemas y mockBorradorReglas en el primer día si Slice 4 aún no los
  creó como fixtures base.

CRITERIOS DE ACEPTACIÓN
- La persona puede recorrer seis dilemas, revisar reglas y confirmar un conjunto
  válido sin texto técnico obligatorio.
- Toda regla mostrada valida contra el catálogo de siete tipos.
- Ninguna regla queda activa antes de POST /api/reglas/confirmar.
- El simulador muestra cifras reales devueltas por Slice 1 y cambia al editar una
  regla y ejecutarlo nuevamente.
- Si el modelo falla o responde un tipo inválido, el onboarding sigue con fallback
  y no persiste un objeto inconsistente.
- pnpm dev funciona con tu rama integrada.

ENTREGABLE
Código funcional en feature/slice-2-dilemas-onboarding, páginas demo listas,
fixtures publicados y merges pequeños a main cada 2–3 horas. Incluye una nota de
prueba indicando el conjunto de reglas exacto usado en el guion del demo.
~~~

---

## ✅ Checklist humano

- [ ] Leer los cuatro documentos compartidos antes de crear la primera pantalla.
- [ ] Definir texto final y opciones de los seis dilemas con el equipo, sin lenguaje ambiguo.
- [ ] Publicar mockDilemas y mockBorradorReglas desde el primer merge.
- [ ] Construir el flujo secuencial con progreso, retroceso y estado local seguro.
- [ ] Implementar traducción IA estructurada y fallback determinista.
- [ ] Hacer visible el origen de cada regla y sus parámetros editables permitidos.
- [ ] Implementar confirmación explícita y validar que cancelar no persiste reglas.
- [ ] Construir el simulador sobre POST /api/motor/simular con estados loading/error.
- [ ] Ensayar un ajuste concreto, por ejemplo subir max_por_pago, y comprobar que se recalcula.
- [ ] Revisar textos: no prometer rendimiento, ahorro garantizado ni recomendación de inversión.

## 🔗 Cómo te conectas con los demás slices

- **Slice 1** es la única fuente de cálculo de simulación y de catálogo ejecutable. Recibes mocks temprano y luego su endpoint; no duplicas evaluar().
- **Slice 3** consume las reglas activas como contexto de propuesta, pero no puede modificarlas.
- **Slice 4** persiste el esquema de reglas y muestra sus nombres en decisiones/recibos. Coordina únicamente cambios de contrato, no UX interna.

## 🏁 Definition of Done

- [ ] Los seis dilemas se completan sin depender de una llamada IA en vivo.
- [ ] El usuario puede ver, editar parámetros válidos, quitar y confirmar reglas.
- [ ] Todas las reglas confirmadas son instancias Zod válidas del catálogo cerrado.
- [ ] El simulador muestra contadores y casos sobre 90 días con un cambio observable tras un ajuste.
- [ ] La interfaz deja claro que se trata de historial y dinero simulados.
- [ ] El tramo 0:30–1:45 de la demo puede ejecutarse de memoria y sin ayuda de otro slice.
- [ ] Onboarding y simulador se usan bien en celular.
- [ ] La traducción de dilemas usa GPT-4o a través del helper de IA.
