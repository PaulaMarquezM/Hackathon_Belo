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

1. El cliente cotiza (`belo_preview_swap`). No se mueve plata.
2. El cliente pide la aprobación (`belo_confirm_swap`). En la cuenta propia, Belo le manda una **notificación en la app de Belo** y la persona aprueba o rechaza ahí (verificado el 28/11, ver 7.1). La documentación de Belo también describe un link de aprobación con código por correo para otros casos.
3. **Al aprobar, Belo ejecuta la operación.** El cliente consulta el estado con `belo_get_transaction`.
4. La aprobación vence (15 minutos según Belo). Si venció, se cotiza de nuevo.

> ✅ **Inventario relevado el 28/11** con una cuenta real conectada solo con permiso de Consultar (sección 7). Hay hallazgos que cambian partes del plan: ver la sección 7.1.

## 2. Diferencias con lo que habíamos supuesto

| Supuesto del plan original | Realidad del MCP de Belo | Consecuencia |
|---|---|---|
| Siete herramientas del reto (`auth.sign_in`, `account.balances`, `account.activity`, `account.yields`, `exchange.fx`, `card.manage`, `transaction.approve`). | Herramientas propias de Belo: saldos, movimientos, contactos, alcancías, transferir, convertir, pix. | El adapter traduce de las herramientas reales a nuestras interfaces de dominio. Nuestros nombres quedan como **operaciones internas**, no como herramientas públicas. |
| `auth.sign_in` simulado. | OAuth real por persona. | Hace falta un flujo OAuth en el servidor de Next (sección 4). |
| `transaction.approve` lo llama nuestra app después de la confirmación. | **Belo ejecuta cuando la persona aprueba en su app.** Nuestra app no tiene un "ejecutar" propio. | La **reevaluación final** se mueve a justo antes de pedir la aprobación (sección 5). |
| Confirmación simulada en `/aprobar/[token]`. | Aprobación real en la app de Belo (notificación). | `/aprobar/[token]` pasa a ser la pantalla de evidencia propia que pide la aprobación y espera el resultado. |
| `card.manage` para congelar la tarjeta. | No aparece entre las capacidades documentadas. | El cierre de la demo (duplicado → congelar tarjeta) queda en **modo mock**, o se muestra solo como alerta y propuesta sin ejecución. |
| `account.yields` con rendimiento de referencia. | `belo_get_balances` trae la tasa anual real de cada moneda (7.1). | En modo real se muestra la tasa de Belo; en mock, el 3% de referencia del seed. |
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
- La URL de callback depende del entorno: `http://localhost:3000/api/belo/oauth/callback` en local. **Belo solo acepta direcciones locales o dominios autorizados:** con los dominios de Vercel (`https://agenticaix4belo.vercel.app` y el anterior `https://belo-permisos.vercel.app`) responde `400 invalid_redirect_uri`. Por eso Vercel corre en `BELO_MODE=mock` y el tramo con dinero real se hace desde localhost, hasta que Belo autorice el dominio.
- Desconectar es quitar los tokens. Belo invalida el acceso en 15 minutos. Para cortarlo al instante hay que avisarle al equipo de Belo.
- Cada persona se conecta con **su propia** cuenta. Nadie comparte el login ni el código del mail.

## 5. Flujo de aprobación con Belo real

```mermaid
sequenceDiagram
    actor P as Persona
    participant A as Aplicación
    participant M as Motor de reglas
    participant B as Belo
    A->>M: Evaluar la propuesta de los agentes
    alt Bloquear
        A-->>P: Mostrar recibo bloqueado
    else Preguntar o permitir
        opt El motor pide revisión
            A-->>P: Mostrar regla y motivo
            P->>A: Aceptar la propuesta
        end
        A->>M: Reevaluar con el saldo actual
        opt La propuesta sigue habilitada
            A->>B: belo_preview_swap
            B-->>A: Cotización y vencimiento
            A-->>P: Mostrar regla, monto, precio y comisión
            P->>A: Aprobar en Belo
            A->>M: Reevaluar antes de solicitar aprobación
            opt La regla lo permite y la cotización sigue vigente
                A->>B: belo_confirm_swap
                B-->>P: Solicitar aprobación en Belo
                P->>B: Aprobar o rechazar
                loop Mientras la operación esté pendiente
                    A->>B: belo_get_transaction
                    B-->>A: Estado de la operación
                end
                A-->>P: Mostrar recibo con el resultado
            end
        end
    end
```

- **La reevaluación final ocurre antes de `belo_confirm_swap`**, porque después de que la persona aprueba ya no se puede frenar. Si la cotización venció, se vuelve a cotizar y a evaluar.
- En modo real, `POST /api/aprobaciones/:cotizacionId/confirmar` y `/ejecutar` no confirman ni ejecutan nada. Solo consultan el estado en Belo y, cuando hay estado final, crean el recibo. En modo mock conservan su comportamiento simulado.
- Para detectar la confirmación, la página consulta `GET /api/aprobaciones/:cotizacionId` cada pocos segundos mientras la cotización esté pendiente. No hay workers ni colas.
- Si el link vence, se muestra "Pedir nueva cotización", que vuelve a pasar por `evaluar()`.

## 6. Guion de demo con dinero real

- **La historia sigue siendo la misma:** el ingreso de USD 800, el reparto y los USD 180 a USDC se explican con los números del seed.
- **La ejecución real usa un monto chico.** Se dispara una operación separada y claramente rotulada, por ejemplo "Conversión real de demo: USD 1 → USDC", que respeta `BELO_MONTO_MAX_REAL`. Nunca se cambia el monto de una propuesta en silencio.
- **Decisión pendiente del equipo:** qué cuenta se usa en la demo en vivo y en el video, y qué monto exacto.
- **Saldo necesario:** solo en modo real. La cuenta de quien prueba o presenta necesita unos pocos USD en la moneda de origen para cubrir el monto chico y la comisión de Belo, más algo de margen para los ensayos (cada ensayo completo ejecuta una conversión real). En modo mock no hace falta saldo: sale del seed. Belo no menciona una cuenta de pruebas; consultarlo con su equipo.
- **Privacidad en pantalla:** los saldos reales de quien presenta quedan grabados en el video. Si no se quiere eso, se muestra el saldo parcial o se graba la parte del saldo en modo mock.
- **Plan B:** si Belo da 429, el login falla o la notificación no llega, se cambia a `BELO_MODE=mock` y se sigue con la misma UI. Ensayar el cambio al menos una vez.
- Conectarse unos minutos antes de presentar: el acceso dura mientras el token sea válido, y en la red del evento puede haber esperas.

## 7. Inventario de herramientas reales

Relevado en una sesión de prueba del MCP real. Sin datos personales. Los nombres de permiso son los que piden las herramientas; en la pantalla de Belo se ven como "Consultar" y "Operar".

| Herramienta real | Permiso | Input | Output (forma) | Se usa para |
|---|---|---|---|---|
| `belo_get_balances` | `account:read` | — | Por moneda: `currencyCode`, `name`, `type` (crypto, stablecoin, fiat_token), `decimals`, `available`, `earned { total, today, month }` y, si rinde, `yield { rate }` (por ejemplo `"2.32%"`) | Saldos y **tasa real de rendimiento** |
| `belo_list_transactions` | `transactions:read` | `from`, `to` (ISO-8601), `currency`, `type` (deposit, withdrawal, swap, transfer, pix_payout), `page`, `limit` (≤ 100) | Movimientos con `status`, `metadata`, `receipt` (contraparte, débitos, comisión, impuestos, conversión) y `pagination { total, nextPage }` | Movimientos reales |
| `belo_get_transaction` | `transactions:read` | `transactionId` (UUID) | Una transacción con su estado: `awaiting_approval`, `pending`, `success` o `failed`, y `approval` (`awaiting`, `approved`, `rejected`, `expired`) | **Consultar el estado** después de confirmar |
| `belo_preview_swap` | `swaps:execute` (Operar: convertir) | `pairCode` (por ejemplo `"USDT/ARGt"`), `type` (BUY o SELL respecto de la moneda base), `quoteAmount` (string decimal), `quoteCurrency` | Transacción con `id`, `price`, montos de las dos monedas y `expiresAt`. **No mueve plata** | Cotizar una conversión |
| `belo_confirm_swap` | `swaps:execute` | `transactionId`, `waitForApproval` | En cuenta propia: `awaiting_approval` con `approvalExpiresAt`, y la persona aprueba o rechaza **en la app de Belo** con una notificación. Si no, devuelve un link de Belo para revisar y confirmar | Pedir la aprobación. Irreversible una vez aprobada |
| `belo_list_vaults`, `belo_get_vault` | `vaults:read` | `currencyCode` / `vaultId` | Alcancías con nombre, saldo, `rate`, `isYieldActive` y lo ganado | Alcancías (P1). Solo lectura: no se puede mover plata a una alcancía |
| `belo_list_contacts`, `belo_get_contact` | `contacts:read` | `search`, `addressType` / `contactId` | Agenda de destinatarios con su tipo de dirección | Fuera del alcance de la demo |
| `belo_get_deposit_addresses` | `deposits:read` | `currency` | Direcciones para fondear la cuenta | Cargar saldo para las pruebas |
| `belo_get_transfer_networks` | `transfers:read` | `currency` | Redes con mínimo, máximo y comisión | Fuera del alcance de la demo |
| `belo_find_pix_recipient`, `belo_get_pix_payout_price` | `pix:read` | clave pix / `brlAmount` | Titular de la clave / precio | Fuera del alcance de la demo |

Las herramientas para transferir y pagar por pix (`belo_preview_transfer`, `belo_preview_pix_payout` y sus confirmaciones) no aparecieron con esta conexión. Se ven al conectar con el permiso de Operar correspondiente.

### 7.1. Hallazgos que cambian el plan

1. **La aprobación no siempre es con código por mail.** Para la cuenta propia, `belo_confirm_swap` deja la operación en `awaiting_approval` y la persona la aprueba **en la app de Belo, con una notificación**. El link de Belo solo aparece en otros casos. Para la demo: tener la app de Belo abierta en el celular de quien presenta. La app consulta `belo_get_transaction` hasta `success`, `failed` o vencida.
2. **El flujo real es preview → confirm → consultar estado.** `belo_preview_swap` cotiza sin mover plata, `belo_confirm_swap` pide la aprobación y `belo_get_transaction` da el resultado. La reevaluación final del motor va justo antes de `belo_confirm_swap`.
3. **No hay "USD" como moneda.** Los dólares son stablecoins (USDT, USDC) y los pesos argentinos son `ARGt`. Para la demo, "ingreso de USD 800 → USDC" se traduce a una conversión entre pares que existan, por ejemplo `USDT/ARGt` o entre stablecoins. **Pendiente (Slice 1):** confirmar con un preview qué pares existen para llegar a USDC.
4. **Belo da tasas de rendimiento reales.** `belo_get_balances` devuelve `yield.rate` por moneda; para USDC era 2,32% anual el 28/11. Con Belo conectado, la propuesta de ahorro puede mostrar la tasa real en vez del 3% de referencia, siempre como variable y con riesgo. En modo mock sigue el 3%.
5. **Los montos son strings decimales.** Nunca se convierten a número con coma flotante: el adapter los valida con Zod y convierte con cuidado al tipo del contrato.
6. **Para cotizar hace falta el permiso de Operar → convertir.** `belo_preview_swap` pide `swaps:execute` aunque no mueva plata. La conexión de la app tiene que pedirlo.

### 7.2. Opciones de inversión y precios

En la app de Belo se ven cotizaciones en USDT de stablecoins (USDC), criptos (BTC, ETH, SOL), oro tokenizado (XAU₮) y monedas latinoamericanas tokenizadas (ARGt, BRAt, COLt, MEXt, CHLt, BOLt, PERt). **No son acciones de bolsa.**

**Cómo las usa el agente de ahorro e inversión:**

- **Por defecto propone solo stablecoins** (USDC o USDT): menor volatilidad y tasa real visible.
- **BTC, ETH, SOL o XAU₮ solo si la persona los autorizó** en la regla `inversion_autorizada` (`productos`) y dentro de `topeVolatiles`. Si no, el motor bloquea.
- Muestra **tasa real de Belo** (`yield.rate`), **precio y spread** de la conversión (ejemplo del 28/11: vender USDC daba 0,99 USDT, alrededor de 1% de costo) y riesgo explícito.
- **Nunca usa precios para predecir ni recomendar** ("comprá BTC porque subió"). Presenta la opción autorizada, con tasa variable y riesgo, y la persona decide.

**Cómo se obtienen los datos:**

| Dato | Modo real | Modo mock |
|---|---|---|
| Tasa anual por moneda | `yield.rate` de `belo_get_balances` | 3% para USDC y valores fijos en el seed |
| Precio de una conversión | `belo_preview_swap` (no hay herramienta solo de precios). Crea una cotización que vence y necesita `swaps:execute`; no mueve plata | Precios fijos en el seed |
| Riesgo por producto | Tabla fija del contrato: stablecoins bajo, ARGt y monedas LatAm medio, BTC/ETH/SOL/XAU₮ alto | Igual |

Para no abusar de `belo_preview_swap`, el adapter pide el precio solo al armar una propuesta concreta y lo reutiliza hasta su `expiresAt`.

## 8. Problemas frecuentes

| Lo que se ve | Qué hacer |
|---|---|
| "No encontramos tu cuenta de belo" | Se entró con una cuenta de Google cuyo mail no es el de Belo. Entrar con el código por correo usando el mail de Belo. |
| "No pudimos iniciar sesión con esa cuenta" | El mail no está dado de alta para la hackathon. Avisar al equipo de Belo. |
| No llega el código | Revisar spam y esperar un minuto antes de pedir otro: hay un tope de pedidos seguidos. |
| `400 invalid_redirect_uri` al conectar desde Vercel | Belo no tiene autorizado ese dominio. Usar localhost para el modo real o pedir a Belo que agregue el dominio. |
| 429 / demasiados intentos | Mucha gente en la misma red. Esperar un minuto y reintentar, o pasar a modo mock. |
| "No tenés permisos" en una herramienta | No se tildó en la pantalla de permisos. Desconectar y volver a conectar. |
