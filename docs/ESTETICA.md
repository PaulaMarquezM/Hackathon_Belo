# Estética de AgenticAIX4Belo

Todas las pantallas tienen que verse como **una pantalla más de la app de Belo**. La referencia es el onboarding de la Slice 2 (`/onboarding`, PR #1): antes de diseñar algo, abrilo en el celular y copiá sus piezas. No inventen otro estilo.

> Los colores y componentes que se nombran acá (`violeta`, `menta`, `fondo`, `components/onboarding/ui.tsx`) llegan a `main` cuando se mergea el PR #1. Hasta entonces, trabajen sobre esa rama o copien de ahí.

## 1. Colores

Tomados del logo de belo.app. Están en `apps/web/tailwind.config.ts`.

| Uso | Clase Tailwind | Valor |
| --- | --- | --- |
| Color principal: botones, selección, links, íconos | `violeta` | `#5300DA` |
| Hover o pulsado del principal | `violeta-700` | `#4300B2` |
| Fondo de íconos y pastillas suaves | `violeta-50` / `violeta-100` | `#F4EEFF` / `#E7DBFF` |
| Acento positivo: "Recomendado", "Pago directo" | `menta-50` + `menta-800` | `#E5FFF7` / `#007A55` |
| Fondo de pantalla | `fondo` | `#FAFAFA` |
| Tarjetas | `bg-white` | `#FFFFFF` |
| Texto principal / secundario | `text-slate-900` / `text-slate-500` | |

Colores de decisión (siempre los mismos en toda la app):

| Decisión | Texto | Color |
| --- | --- | --- |
| permitir | "Pago directo" / "Pagado" | menta (`#00D99A` en gráficas) |
| preguntar | "Te pregunto" / "Esperando tu OK" | ámbar (`amber-50` + `amber-700`, `#F5A524`) |
| bloquear | "No pago" / "Frenado" | rosa (`rose-50` + `rose-600`, `#F43F5E`) |

**No usar:** verde esmeralda, botones negros (`slate-900`), fondos de color fuerte de pantalla completa, degradados de color ni bordes grises marcados en las tarjetas. La menta **nunca** se usa como color de texto sobre blanco: no se lee.

## 2. Tipografía

- **Inter** para todo (`next/font/google`, variable `--font-inter`, ya en `layout.tsx`).
- Título de pantalla: `text-[26px] font-bold leading-tight tracking-tight text-slate-900`.
- Bajada: `text-[15px] text-slate-500`, **una sola línea**.
- Título de fila o tarjeta: `text-[15px] font-semibold`. Subtítulo: `text-[13px] text-slate-500`.
- Números destacados: `font-bold tabular-nums`.
- **No usar** antetítulos en MAYÚSCULAS con letras separadas ("TUS ÚLTIMOS 90 DÍAS"). Se ven a "plantilla de IA".

## 3. Estructura de una pantalla

Usen `Pantalla` de `components/onboarding/ui.tsx`:

```
┌─────────────────────────────┐
│ <   ━━━━ ━━━ ━━━            │  ← flecha atrás y pasos opcionales
│                             │
│ (ícono en círculo)          │  ← opcional, 64 px, violeta-50
│ Título corto                │  ← 26 px bold
│ Bajada de una línea         │  ← 15 px gris
│                             │
│ ┌─────────────────────────┐ │
│ │ (o) Título     Valor  > │ │  ← filas blancas, rounded-2xl, sombra suave
│ │     subtítulo           │ │
│ └─────────────────────────┘ │
│            …                │
│ ( ████ Botón principal ███ )│  ← píldora violeta fija abajo
└─────────────────────────────┘
```

- Ancho máximo `max-w-md`, márgenes laterales `px-5`.
- **Mobile first, a 375 px.** Si se ve bien en el celular, recién ahí se mira el escritorio.
- Una sola acción principal por pantalla, abajo y fija. Si hay una secundaria, va como link violeta de texto, no como segundo botón grande.

## 4. Componentes (copiar, no reinventar)

| Pieza | Cómo se ve | Dónde está |
| --- | --- | --- |
| `Pantalla` | Encabezado con `<`, contenido y pie fijo | `components/onboarding/ui.tsx` |
| `Titulo` | Título y bajada | `ui.tsx` |
| `IconoCirculo` | Ícono lucide dentro de un círculo `violeta-50`; tonos `menta` / `ambar` / `rosa` | `ui.tsx` |
| `BotonPrincipal` | Píldora `h-14 rounded-full bg-violeta`, ancho completo | `ui.tsx` |
| `Hoja` | Hoja que sube desde abajo para ajustar o confirmar algo | `ui.tsx` |
| Fila | `rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]`, ícono a la izquierda, valor violeta y `ChevronRight` a la derecha | `FlujoOnboarding.tsx` (`FilaRegla`) |
| Opción elegible | Fila con círculo de check a la derecha y `ring-2 ring-violeta` cuando está elegida | `PasoDilema.tsx` |
| Pastilla | `rounded-full px-4 py-2`; elegida `bg-violeta text-white`, si no `bg-violeta-50 text-violeta` | `HojaRegla.tsx` |
| Etiqueta de estado | `rounded-full px-2 py-0.5 text-[11px] font-semibold` con el color de la decisión | `Simulador.tsx` |
| Gráfica | Dona SVG con el total en el centro y leyenda con puntos de color | `Simulador.tsx` (`Dona`) |

Íconos: **solo `lucide-react`**, `h-5 w-5` en filas, `strokeWidth={2}`. No usen emojis.

## 5. Interacción: todo con toques

- **Elegir es tocar.** Nada de inputs numéricos ni de escribir montos. Los valores se ajustan con pastillas de valores rápidos y botones `−` / `+` dentro de una `Hoja`.
- En las listas de opciones, tocar una opción elige y avanza. Igual tiene que haber un botón **Continuar** para seguir con la opción que ya está marcada.
- Para volver, siempre la flecha `<` arriba a la izquierda.
- Los detalles se esconden: una fila se expande al tocarla (por ejemplo, el porqué de una decisión). No se muestra todo de entrada.
- Si un cambio necesita recalcular algo (por ejemplo, la simulación), se recalcula solo al cerrar la hoja, sin botón de "volver a calcular".
- Zonas táctiles de al menos 44 px; las filas de 64 a 72 px.

## 6. Cómo escribir los textos

- **Pocas palabras.** Título con 7 palabras como máximo; bajada y subtítulos en una línea.
- Español rioplatense con **vos**, como Belo: "Tocá", "Pagá", "Preguntame".
- Primero la pregunta o la acción, después el ejemplo: "¿Hasta cuánto pago sin preguntarte?" / "Ej.: un proveedor te cobra USD 250."
- Con números, no con conceptos: "Más de USD 100, te pregunto" y no "Se aplicará un umbral de aprobación".
- Nada de jerga técnica ni de IA: no "regla 3 activada", no "el modelo determinó". Decí qué pasó y por qué en una frase.
- Sin pastillas "Demo" ni "Ejemplo". Si algo es simulado, se dice en una sola línea gris donde importa (ej.: "Con datos simulados." debajo del gráfico), no con avisos.
- Las decisiones se nombran igual en toda la app (simulador, propuestas, recibos, modo ataque): **Pago directo**, **Te pregunto** y **No pago**.
- Botones con verbos cortos: "Continuar", "Probar con mis pagos", "Activar reglas", "Aprobar", "Rechazar".

## 7. Checklist antes de abrir un PR con pantallas

- [ ] Se ve bien a 375 px y usa `Pantalla`, `Titulo` y `BotonPrincipal`.
- [ ] Solo `violeta`, `menta`, `fondo` y los colores de decisión; nada esmeralda ni botones negros.
- [ ] No hay antetítulos en mayúsculas ni párrafos de más de una línea.
- [ ] Todo se ajusta con toques; no hay `<input type="number">`.
- [ ] Hay flecha `<` para volver y una sola acción principal abajo.
- [ ] Los íconos son de lucide dentro de `IconoCirculo`.
- [ ] No hay pastillas "Demo" ni "Ejemplo".
