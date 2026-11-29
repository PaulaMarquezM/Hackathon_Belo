# Costos estimados — AgenticAIX4Belo

Ver también: [ARQUITECTURA.md](ARQUITECTURA.md) (modelos de IA) · [MCP_BELO.md](MCP_BELO.md).

> Estimación para el pitch: **cuánto le cuesta a la empresa cada usuario activo por mes**. Son números aproximados, calculados con precios de lista de la API de OpenAI. Antes de presentar, se reemplazan por los tokens reales medidos en la app (sección 4).

## 1. La idea clave para el pitch

La mayor parte del producto **no usa IA**: el motor de reglas, el simulador de 90 días, las detecciones de duplicados y suscripciones, la aprobación y los recibos son código. La IA solo redacta explicaciones y traduce los dilemas a reglas. Por eso el costo por usuario es de centavos.

> **≈ USD 0,04 de IA por usuario activo al mes** (≈ USD 0,11 con un margen ×3 por reintentos y prompts más largos).

> **Medido en la app (28 nov):** una llamada real de dilemas → reglas con GPT-4o usó **2.112 tokens de entrada y 917 de salida: USD 0,01445**, contra USD 0,01425 estimados. La estimación se sostiene.

## 2. Modelos y precios

| Uso | Modelo | Entrada (USD / 1M tokens) | Salida (USD / 1M tokens) |
|---|---|---|---|
| Casi todo: chat, alertas, explicaciones, clasificación del chat | GPT-4o mini (`gpt-4o-mini`) | 0,15 | 0,60 |
| Solo dilemas → reglas | GPT-4o (`gpt-4o`) | 2,50 | 10,00 |

## 3. Cálculo por usuario activo al mes (objetivo: unas 30 llamadas)

Los prompts reciben **resúmenes calculados por código**, no los 90 días de movimientos completos. Por eso la entrada es chica.

| Llamada | Modelo | Veces por mes | Tokens entrada / salida por llamada | Costo por llamada | Costo al mes |
|---|---|---|---|---|---|
| Dilemas → reglas (onboarding y un ajuste) | GPT-4o | 2 | 2.500 / 800 | USD 0,01425 | USD 0,02850 |
| Chat del analista | GPT-4o mini | 10 | 1.500 / 300 | USD 0,000405 | USD 0,00405 |
| Clasificación del chat (elegir agente) | GPT-4o mini | 10 | 400 / 20 | USD 0,000072 | USD 0,00072 |
| Alertas de suscripciones y seguridad | GPT-4o mini | 4 | 800 / 200 | USD 0,000240 | USD 0,00096 |
| Explicación de propuestas de ahorro e inversión | GPT-4o mini | 4 | 1.000 / 300 | USD 0,000330 | USD 0,00132 |
| **Total** | | **30** | | | **≈ USD 0,03555** |

Lo que cuesta cero en IA: motor `evaluar()`, simulador, detecciones, reparto del ingreso, tarjeta de aprobación y recibos.

**Dato para el pitch:** el 80% del costo es la llamada a GPT-4o de los dilemas, que ocurre casi solo en el onboarding. Un usuario que ya configuró sus reglas cuesta menos de USD 0,01 al mes.

## 4. Escala

| Usuarios activos | IA al mes (estimado) | IA al mes (con margen ×3) |
|---|---|---|
| 1.000 | USD 36 | USD 107 |
| 10.000 | USD 356 | USD 1.067 |
| 100.000 | USD 3.555 | USD 10.665 |

**Infraestructura:**
- **Hackathon:** el plan gratuito de Vercel alcanza. Supabase también tiene plan gratuito.
- **Producción:** Vercel y Supabase pasan a planes pagos de costo fijo mensual. Verificar los precios vigentes antes de poner cifras en el pitch.
- **MCP de Belo:** no le cuesta nada a la app. Las comisiones de cada operación las muestra Belo en su link de aprobación y las paga quien opera.

## 5. Cómo se mide en la app

- Toda llamada de IA pasa por un solo helper de `packages/agentes` (Slice 3), que registra modelo, tokens de entrada, tokens de salida y costo calculado con la tabla de la sección 2.
- Para la demo, los registros viven en memoria del servidor y en logs. Persistirlos en Supabase es P1 y necesita acuerdo, porque sería una sexta tabla.
- Una tarjeta "Costo de IA" en `/operaciones` (se sacó de Inicio para no recargarlo) muestra el costo de la sesión y la proyección "costo de IA por usuario al mes" (llamadas medidas × 30 por mes).
- Antes de grabar, se reemplazan las cifras de la sección 3 por las medidas.
