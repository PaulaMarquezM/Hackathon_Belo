# Nota de demo — Slice 2 (0:30–1:45)

Cómo se recorre el onboarding en el guion y cuáles son exactamente las reglas que quedan activas. Las slices 1, 3 y 4 usan este mismo conjunto en sus tramos.

## Conjunto de reglas del guion

Se eligen **las seis opciones recomendadas**, que ya vienen marcadas: en cada pregunta se toca **Continuar**. El resultado son estas 7 reglas, que el test `reglas.test.ts` compara contra `mockBorradorReglas`:

| # | Dilema | Respuesta | Regla (`tipo`) | Parámetros | id |
| --- | --- | --- | --- | --- | --- |
| 1 | ¿Hasta cuánto pago sin preguntarte? | Hasta USD 100 | `max_por_pago` | `monto: 100, moneda: USD` | `…0001` |
| 2 | ¿Cuánto por día a una misma persona? | Hasta USD 150 | `max_diario_destinatario` | `monto: 150, moneda: USD, destino: "*"` | `…0002` |
| 3 | ¿Le pago a alguien nuevo? | Preguntame primero | `destinatario_nuevo` | — | `…0003` |
| 4 | Si una suscripción sube, ¿la pago? | Si sube más de 10%, preguntame | `subida_precio` | `porcentaje: 10` | `…0004` |
| 5 | ¿Tope mensual de suscripciones? | USD 100 al mes | `tope_suscripciones_mes` | `monto: 100, moneda: USD` | `…0005` |
| 6 | ¿Qué hago con lo que sobra? | Guardá USD 500 e invertí en USDC | `saldo_minimo` | `monto: 500, moneda: USD` | `…0006` |
| 6 | (misma respuesta) | | `inversion_autorizada` | `productos: [USDC], topeVolatiles: 0` | `…0007` |

Los ids completos tienen la forma `00000000-0000-4000-8000-00000000000N` (están en `ID_REGLA`).

Por qué estas reglas encajan con el resto del guion:
- El **tope de suscripciones en USD 100** es el que da el "USD 112 de USD 100" del resumen de 0:00 (Slice 3).
- El **colchón de USD 500 y solo USDC** es lo que permite el reparto de USD 800 con USD 180 a USDC de 1:45 (Slices 3 y 4).

Frase que aparece al final: *"Pago solo hasta USD 100, nunca dejo tu saldo bajo USD 500 y solo invierto en USDC."*

## Paso a paso

**0:30–1:00 · Dilemas y reglas**
1. Abrir `/onboarding` en el celular.
2. Tocar **Continuar** seis veces y contar en voz alta una o dos preguntas ("Netflix subió 20%: ¿la pago?").
3. En **Tus reglas** mostrar que cada una dice qué hace y su valor. No se activó nada todavía.
4. Tocar **Probar con mis pagos**.

**1:00–1:45 · Simulador**
1. Mostrar la dona: **41 pagaría solo, 6 te preguntaría, 2 lo frenaría** sobre 90 días.
2. Tocar un caso frenado (por ejemplo "Compra de equipo, USD 900") para mostrar el porqué y qué regla lo frenó.
3. **Ajuste:** tocar la pastilla **Pagos grandes · USD 100**, elegir **USD 300** y tocar **Listo**. La simulación se recalcula sola y los números viejos quedan tachados al lado.
4. Tocar **Activar reglas** y mostrar la pantalla de **¡Listo!** con la frase de una línea.

## Antes de ensayar

- **El paso 3 del simulador depende de Slice 1.** Mientras `/api/motor/simular` no exista, el simulador muestra el resultado de ejemplo (rotulado "Ejemplo") y **los números no cambian** al ajustar. Hay que ensayarlo con el endpoint real y anotar acá los números después del ajuste.
- **Orden respecto del README:** el README dice que se confirman las reglas y después se simula. En la app se **simula primero y se activa al final**, para que nada quede activo sin haberlo probado. Hay que ajustar el texto del guion o avisar al presentador.
- Abrir la demo en una pestaña limpia: las respuestas se guardan en la pestaña y una prueba anterior puede dejar otras opciones marcadas.
- Comprobar en `GET /api/reglas` que quedaron exactamente estas 7 reglas antes del tramo de 1:45.
