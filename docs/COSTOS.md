# Costos estimados — Belo Permisos

Ver también: [ARQUITECTURA.md](ARQUITECTURA.md) (modelos de IA) · [MCP_BELO.md](MCP_BELO.md).

> Estimación para el pitch: **cuánto le cuesta a la empresa cada usuario activo por mes**. Son números aproximados, calculados con precios de lista de la API de Claude de noviembre de 2026. Antes de presentar, se reemplazan por los tokens reales medidos en la app (sección 4).

## 1. La idea clave para el pitch

La mayor parte del producto **no usa IA**: el motor de reglas, el simulador de 90 días, las detecciones de duplicados y suscripciones, la aprobación y los recibos son código. La IA solo redacta explicaciones y traduce los dilemas a reglas. Por eso el costo por usuario es de centavos.

> **≈ USD 0,03 de IA por usuario activo al mes** (≈ USD 0,10 con un margen ×3 por reintentos y prompts más largos).

## 2. Modelos y precios

| Uso | Modelo | Entrada (USD / 1M tokens) | Salida (USD / 1M tokens) |
|---|---|---|---|
| Casi todo: chat, alertas, explicaciones, clasificación del chat | Claude Haiku 5.5 (`claude-haiku-5-5`) | 0,10 | 0,50 |
| Solo dilemas → reglas | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2,00 | 10,00 |

## 3. Cálculo por usuario activo al mes (objetivo: unas 30 llamadas)

Los prompts reciben **resúmenes calculados por código**, no los 90 días de movimientos completos. Por eso la entrada es chica.

| Llamada | Modelo | Veces por mes | Tokens entrada / salida por llamada | Costo por llamada | Costo al mes |
|---|---|---|---|---|---|
| Dilemas → reglas (onboarding y un ajuste) | Sonnet 5.5 | 2 | 2.500 / 800 | USD 0,0130 | USD 0,0260 |
| Chat del analista | Haiku 5.5 | 10 | 1.500 / 300 | USD 0,0003 | USD 0,0030 |
| Clasificación del chat (elegir agente) | Haiku 5.5 | 10 | 400 / 20 | USD 0,00005 | USD 0,0005 |
| Alertas de suscripciones y seguridad | Haiku 5.5 | 4 | 800 / 200 | USD 0,00018 | USD 0,0007 |
| Explicación de propuestas de ahorro e inversión | Haiku 5.5 | 4 | 1.000 / 300 | USD 0,00025 | USD 0,0010 |
| **Total** | | **30** | | | **≈ USD 0,031** |

Lo que cuesta cero en IA: motor `evaluar()`, simulador, detecciones, reparto del ingreso, tarjeta de aprobación y recibos.

**Dato para el pitch:** el 84% del costo es la llamada a Sonnet de los dilemas, que ocurre casi solo en el onboarding. Un usuario que ya configuró sus reglas cuesta menos de USD 0,01 al mes.

## 4. Escala

| Usuarios activos | IA al mes (estimado) | IA al mes (con margen ×3) |
|---|---|---|
| 1.000 | USD 31 | USD 93 |
| 10.000 | USD 310 | USD 930 |
| 100.000 | USD 3.100 | USD 9.300 |

**Infraestructura:**
- **Hackathon:** el plan gratuito de Vercel alcanza. Supabase también tiene plan gratuito.
- **Producción:** Vercel y Supabase pasan a planes pagos de costo fijo mensual. Verificar los precios vigentes antes de poner cifras en el pitch.
- **MCP de Belo:** no le cuesta nada a la app. Las comisiones de cada operación las muestra Belo en su link de aprobación y las paga quien opera.

## 5. Cómo se mide en la app

- Toda llamada de IA pasa por un solo helper de `packages/agentes` (Slice 3), que registra modelo, tokens de entrada, tokens de salida y costo calculado con la tabla de la sección 2.
- Para la demo, los registros viven en memoria del servidor y en logs. Persistirlos en Supabase es P1 y necesita acuerdo, porque sería una sexta tabla.
- Una tarjeta "Costo de IA" en la pantalla de inicio muestra el costo de la sesión y la proyección "costo de IA por usuario al mes" (llamadas medidas × 30 por mes).
- Antes de grabar, se reemplazan las cifras de la sección 3 por las medidas.
