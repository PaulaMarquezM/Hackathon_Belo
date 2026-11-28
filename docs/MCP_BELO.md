# Integración con el MCP real de Belo

Ver también: [ARQUITECTURA.md](ARQUITECTURA.md) · [CONTRATO_DATOS.md](CONTRATO_DATOS.md) · [WORKFLOW_EQUIPO.md](WORKFLOW_EQUIPO.md).

> **Decisión del equipo:** la demo usa el **MCP real de Belo** para saldos y para ejecutar una operación de verdad con monto chico. El **Belo Mock** se mantiene detrás de la misma interfaz como respaldo, para desarrollo sin red y para que la demo no dependa de un login, un 429 o un link vencido.

## 1. Qué ofrece el MCP real

| Dato | Valor |
|---|---|
| URL | `https://b2b.belo.app/mcp` |
| Transporte | MCP sobre HTTP (streamable) |
| Autenticación | OAuth con registro dinámico de cliente. No hay client ID ni secreto. |
| Login | Mail de la cuenta de Belo: Google si es Gmail, o código por correo. |
| Requisitos por persona | Cuenta de Belo con identidad verificada y mail dado de alta para la hackathon por el equipo de Belo. |

**Capacidades documentadas por Belo:**

- **Consultar:** saldos, direcciones de depósito, movimientos, contactos y alcancías.
- **Operar:** transferir a otra cuenta de Belo (belotag o mail), a CVU, CBU o alias, o a una dirección cripto; convertir monedas; retirar por pix.

**Permisos:** en la pantalla de permisos, "Consultar" viene tildado y "Operar" viene destildado. Para que la app pueda convertir hay que tildar convertir monedas, y lo que se necesite de transferir. Si falta un permiso, la herramienta responde que no hay permisos: hay que desconectar y volver a conectar.

**Cómo se aprueba una operación en Belo:**

1. El cliente pide una cotización.
2. Belo devuelve un link de aprobación. En esa página la persona ve destino, monto y comisión, pide un código por correo y confirma con ese código.
3. **Al confirmar, Belo ejecuta la operación.** El cliente se entera solo y sigue.
4. El link vence a los 15 minutos y la cotización se actualiza sola. Si venció, se pide una nueva.

> ⚠️ **Pendiente — Slice 1, primera hora:** los nombres exactos de las herramientas, sus parámetros y la forma de las respuestas todavía no están relevados. Conectar el MCP en Claude Code o en otro cliente (`claude mcp add --transport http belo https://b2b.belo.app/mcp`), listar las herramientas y pegar en la sección 7 de este archivo el nombre, el input y un ejemplo de output real de cada una, sin datos personales. Hasta entonces, el contrato de dominio de [CONTRATO_DATOS.md](CONTRATO_DATOS.md) no cambia.

## 2. Diferencias con lo que habíamos supuesto

| Supuesto del plan original | Realidad del MCP de Belo | Consecuencia |
|---|---|---|
| Siete herramientas del reto (`auth.sign_in`, `account.balances`, `account.activity`, `account.yields`, `exchange.fx`, `card.manage`, `transaction.approve`). | Herramientas propias de Belo: saldos, movimientos, contactos, alcancías, transferir, convertir, pix. | El adapter traduce de las herramientas reales a nuestras interfaces de dominio. Nuestros nombres quedan como **operaciones internas**, no como herramientas públicas. |
| `auth.sign_in` simulado. | OAuth real por persona. | Hace falta un flujo OAuth en el servidor de Next (sección 4). |
| `transaction.approve` lo llama nuestra app después de la confirmación. | **Belo ejecuta al confirmar con el código.** Nuestra app no tiene un "ejecutar" propio. | La **reevaluación final** se mueve a justo antes de entregar el link de Belo (sección 5). |
| Confirmación simulada en `/aprobar/[token]`. | Confirmación real en la página de Belo, con código por mail. | `/aprobar/[token]` pasa a ser la pantalla de evidencia propia que lleva al link de Belo y espera el resultado. |
| `card.manage` para congelar la tarjeta. | No aparece entre las capacidades documentadas. | El cierre de la demo (duplicado → congelar tarjeta) queda en **modo mock**, o se muestra solo como alerta y propuesta sin ejecución. |
| `account.yields` con rendimiento de referencia. | Hay alcancías; no hay tasas documentadas. | El rendimiento de referencia sigue saliendo del seed. Las alcancías se pueden mostrar como dato real P1. |
| Historial de 90 días de un freelancer. | La cuenta real de cada persona no tiene ese historial. | **Modelo híbrido:** simulador, detecciones, resumen y chat siguen sobre el seed. El MCP real aporta saldos en vivo y la operación ejecutada. |

## 3. Diseño: una interfaz, dos adapters

~~~text
packages/belo/
  src/
    adapter.ts        → interfaz BeloAdapter (dominio, tipos del contrato)
    mock/             → implementación con seed.json, cotización y aprobación simuladas
    real/             → cliente MCP contra https://b2b.belo.app/mcp + OAuth
    index.ts          → crearAdapter(modo) según BELO_MODE
~~~

~~~typescript
export interface BeloAdapter {
  modo: "real" | "mock";
  saldos(): Promise<Saldo[]>;
  movimientos(desde: string, hasta: string): Promise<Movimiento[]>;
  cotizarConversion(req: ExchangeFxRequest): Promise<ExchangeFxResponse>;
  cotizarTransferencia(req: CotizarTransferenciaRequest): Promise<CotizacionOperacion>;
  estadoCotizacion(cotizacionId: string): Promise<CotizacionOperacion>;
}
~~~

Reglas del diseño:

- **Variable `BELO_MODE=real|mock`**, leída solo en servidor. Por defecto es `mock`, para que nadie dependa del login para desarrollar.
- Slices 2, 3 y 4 **solo hablan con `BeloAdapter`**. Nadie importa el SDK de MCP fuera de `packages/belo/src/real/`.
- El adapter real valida con Zod cada respuesta del MCP antes de traducirla. Si el formato no coincide, lanza un error legible y no inventa datos.
- `packages/motor` sigue sin importar MCP, Next ni Supabase.
- **Tope de monto real:** el adapter real rechaza cualquier cotización por encima de `BELO_MONTO_MAX_REAL` (sugerido: USD 5). Es una barrera de código independiente de las reglas del usuario, porque se mueve dinero real.
- La UI muestra siempre un distintivo "Belo real" o "Simulado" según `adapter.modo`.

## 4. OAuth desde el servidor de Next

La app actúa como **cliente MCP** con OAuth. Se usa el cliente del SDK oficial (`@modelcontextprotocol/sdk`, transporte HTTP streamable con un `OAuthClientProvider`), que soporta registro dinámico y PKCE.

| Pieza | Dónde | Dueño |
|---|---|---|
| `GET /api/belo/conectar` | Inicia OAuth: registro dinámico y redirección al login de Belo. | Slice 1 |
| `GET /api/belo/oauth/callback` | Recibe el código, lo canjea por tokens y vuelve a la app. | Slice 1 |
| `GET /api/belo/estado` | Devuelve `{ modo, conectado }` para la UI. | Slice 1 |
| Botón "Conectar Belo" | Pantalla de inicio o de control. | Slice 4 (navegación raíz) |

Manejo de tokens:

- Los tokens se guardan **solo en servidor**: en una cookie httpOnly cifrada o en memoria del proceso para la demo local. Nunca en `localStorage`, en el repo, en logs ni en Supabase sin acuerdo del equipo.
- La URL de callback depende del entorno: `http://localhost:3000/api/belo/oauth/callback` en local. Si se despliega en Vercel, se registra la URL del deploy.
- Desconectar es quitar los tokens. Belo invalida el acceso en 15 minutos. Para cortarlo al instante hay que avisarle al equipo de Belo.
- Cada persona se conecta con **su propia** cuenta. Nadie comparte el login ni el código del mail.

## 5. Flujo de aprobación con Belo real

~~~text
Propuesta (Slice 3)
  → evaluar() #1                                  (Slice 4 → motor)
  → tarjeta Aprobar/Revisar si es Preguntar       (Slice 4)
  → evaluar() #2 con saldo real actual            (Slice 4 → motor)
  → adapter.cotizarConversion()                   (Slice 4 → packages/belo)
  → /aprobar/[cotizacionId]: evidencia propia      (Slice 4)
       regla aplicada, motivo, monto, comisión, vencimiento
       botón "Aprobar en Belo" → abre el link de Belo
  → la persona confirma en Belo con el código del mail  → Belo ejecuta
  → adapter.estadoCotizacion() hasta ejecutada/rechazada/expirada
  → Recibo                                         (Slice 4)
~~~

- **La segunda reevaluación ocurre antes de mostrar el link de Belo**, porque después de confirmar ya no se puede frenar. Si la cotización se actualizó y cambió el monto, se reevalúa con el monto nuevo antes de habilitar el botón.
- En modo real, `POST /api/aprobaciones/:cotizacionId/confirmar` y `/ejecutar` no confirman ni ejecutan nada. Solo consultan el estado en Belo y, cuando hay estado final, crean el recibo. En modo mock conservan su comportamiento simulado.
- Para detectar la confirmación, la página consulta `GET /api/aprobaciones/:cotizacionId` cada pocos segundos mientras la cotización esté pendiente. No hay workers ni colas.
- Si el link vence, se muestra "Pedir nueva cotización", que vuelve a pasar por `evaluar()`.

## 6. Guion de demo con dinero real

- **La historia sigue siendo la misma:** el ingreso de USD 800, el reparto y los USD 180 a USDC se explican con los números del seed.
- **La ejecución real usa un monto chico.** Se dispara una operación separada y claramente rotulada, por ejemplo "Conversión real de demo: USD 1 → USDC", que respeta `BELO_MONTO_MAX_REAL`. Nunca se cambia el monto de una propuesta en silencio.
- **Decisión pendiente del equipo:** qué cuenta se usa en la demo en vivo y en el video, y qué monto exacto.
- **Saldo necesario:** solo en modo real. La cuenta de quien prueba o presenta necesita unos pocos USD en la moneda de origen para cubrir el monto chico y la comisión de Belo, más algo de margen para los ensayos (cada ensayo completo ejecuta una conversión real). En modo mock no hace falta saldo: sale del seed. Belo no menciona una cuenta de pruebas; consultarlo con su equipo.
- **Privacidad en pantalla:** los saldos reales de quien presenta quedan grabados en el video. Si no se quiere eso, se muestra el saldo parcial o se graba la parte del saldo en modo mock.
- **Plan B:** si Belo da 429, el login falla o el mail tarda, se cambia a `BELO_MODE=mock` y se sigue con la misma UI. Ensayar el cambio al menos una vez.
- Conectarse unos minutos antes de presentar: el acceso dura mientras el token sea válido, y en la red del evento puede haber esperas.

## 7. Inventario de herramientas reales

Completar en cuanto alguien conecte el MCP. Sin saldos, mails, CVU ni ningún otro dato personal en los ejemplos.

| Herramienta real | Permiso necesario | Input | Output (forma) | Se usa para |
|---|---|---|---|---|
| _pendiente_ | Consultar | | | saldos |
| _pendiente_ | Consultar | | | movimientos |
| _pendiente_ | Operar: convertir | | | cotizar conversión USD → USDC |
| _pendiente_ | — | | | estado de cotización o aprobación |

## 8. Problemas frecuentes

| Lo que se ve | Qué hacer |
|---|---|
| "No encontramos tu cuenta de belo" | Se entró con una cuenta de Google cuyo mail no es el de Belo. Entrar con el código por correo usando el mail de Belo. |
| "No pudimos iniciar sesión con esa cuenta" | El mail no está dado de alta para la hackathon. Avisar al equipo de Belo. |
| No llega el código | Revisar spam y esperar un minuto antes de pedir otro: hay un tope de pedidos seguidos. |
| 429 / demasiados intentos | Mucha gente en la misma red. Esperar un minuto y reintentar, o pasar a modo mock. |
| "No tenés permisos" en una herramienta | No se tildó en la pantalla de permisos. Desconectar y volver a conectar. |
