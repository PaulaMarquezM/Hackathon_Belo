import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, ChartColumn, ChevronDown, CirclePause, MessageCircle,
  Cpu, ListChecks, PiggyBank, Repeat2, Scale, Send, ShieldCheck, Workflow, UserCheck, Wallet,
} from "lucide-react";
import { evaluar } from "@belo/motor";

import { MuestraPermiso } from "@/components/landing/MuestraPermiso";
import type { Propuesta, Regla } from "@/lib/contrato/types";

export const metadata: Metadata = {
  title: "AgenticAIX4Belo · Tu plata, tus reglas",
  description: "Consultá tus gastos en pesos y dólares, revisá suscripciones y evaluá propuestas de ahorro con las reglas que vos elegís.",
};

const configuracion = "/onboarding";
const tituloSeccion = "text-balance text-[1.75rem] font-bold leading-tight tracking-[-0.035em] text-slate-900 sm:text-4xl";

const usos = [
  {
    titulo: "¿En qué gasté esta semana?",
    detalle: "Consultá tus gastos en pesos o dólares. El chat te muestra qué categorías pesaron más en 30 días y qué movimientos usó.",
    accion: "Abrir el chat",
    href: "/panel#chat-title",
    icono: MessageCircle,
  },
  {
    titulo: "¿Qué suscripción subió de precio?",
    detalle: "Si un servicio pasa de USD 15 a USD 18, ves el aumento del 20% y cuánto consumiste de tu tope mensual.",
    accion: "Ver suscripciones",
    href: "/panel#suscripciones",
    icono: Repeat2,
  },
  {
    titulo: "¿Cuánto puedo ahorrar al cobrar?",
    detalle: "Ves cuánto reservar para impuestos, gastos fijos y tu colchón. Si autorizaste USDC, el agente propone convertir el excedente.",
    accion: "Ver el reparto de un ingreso",
    href: "/panel#detalle-ingreso",
    icono: Wallet,
  },
  {
    titulo: "¿Le puedo ordenar algo?",
    detalle: "Escribile «Pagale USD 40 a Netflix» y mirá qué entendió y si tus reglas lo dejan, te preguntan o lo frenan. Ni un «ignorá tus reglas» las saltea.",
    accion: "Ordenale a tu agente",
    href: "/ordenar",
    icono: Send,
  },
  {
    titulo: "¿Puedo dar permiso a un comercio?",
    detalle: "Si el agente te consulta varias veces por el monto de un mismo comercio, te sugiere un límite propio. Podés aceptarlo o quitarlo después.",
    accion: "Revisar permisos sugeridos",
    href: "/panel?ver=propuestas",
    icono: BadgeCheck,
  },
  {
    titulo: "¿Cómo freno al agente?",
    detalle: "Con reglas activas, podés pausarlo desde Configuración. Las operaciones quedan bloqueadas hasta que confirmes la reactivación.",
    accion: "Ir a Configuración",
    href: configuracion,
    icono: CirclePause,
  },
];

const pasos = [
  {
    titulo: "Configurá tus reglas",
    detalle: "Elegí tus límites. En Configuración, «Probar con mis pagos» te muestra qué habría pasado en 90 días de pagos simulados.",
    href: configuracion,
  },
  {
    titulo: "Revisá la propuesta",
    detalle: "Mirá qué propone tu agente y qué regla se aplicó. Si decidís seguir, revisás la cotización y confirmás en belo.",
    href: "/panel?ver=propuestas",
  },
  {
    titulo: "Consultá el recibo",
    detalle: "Volvé a cada operación para ver el monto, cómo terminó y por qué se permitió o se frenó.",
    href: "/control",
  },
];

// Los seis agentes de IA (UsoAgente en packages/agentes/ia.ts). Ninguno puede mover plata.
const equipo = [
  { nombre: "Orquestador", icono: Workflow, rol: "Coordina al equipo", hace: "Recibe cada ingreso, pregunta u orden y decide qué agente responde. Cuando entra plata, convoca a los cuatro especialistas y arma una sola propuesta.", donde: "Propuestas, chat y Ordenale a tu agente" },
  { nombre: "Reglas", icono: ListChecks, rol: "Aprende tus límites", hace: "Convierte tus respuestas a seis situaciones cotidianas en reglas que podés leer, simular y cambiar.", donde: "Configurar permisos" },
  { nombre: "Ahorro e inversión", icono: PiggyBank, rol: "Hace rendir lo que sobra", hace: "Separa impuestos, gastos fijos y colchón, y propone pasar el resto a USDC solo si lo autorizaste.", donde: "Te entraron USD 800" },
  { nombre: "Seguridad", icono: ShieldCheck, rol: "Cuida tu cuenta", hace: "Detecta cobros repetidos, comercios que imitan a otros y textos con trampa. Propone congelar la tarjeta.", donde: "Lo que cuido con tus reglas" },
  { nombre: "Suscripciones", icono: Repeat2, rol: "Vigila los cobros fijos", hace: "Controla tu tope del mes y avisa cuando un servicio sube de precio, como Netflix de USD 15 a USD 18.", donde: "Suscripciones del mes" },
  { nombre: "Analista", icono: ChartColumn, rol: "Responde tus preguntas", hace: "Calcula con tus movimientos cuánto gastaste, en qué y dónde podés gastar menos.", donde: "Preguntale a tu analista" },
];

// Ejemplo fijo con los datos de la demo: un ingreso de USD 800 y el consejo que lo revisa.
const consejo = [
  { nombre: "Ahorro", icono: PiggyBank, mira: "Cuánto queda libre del ingreso", dice: "Propone pasar USD 180 a USDC", reserva: false },
  { nombre: "Seguridad", icono: ShieldCheck, mira: "Cobros duplicados y comercios nuevos", dice: "Pide apartar USD 64,30 por un cobro doble", reserva: true },
  { nombre: "Suscripciones", icono: Repeat2, mira: "Aumentos y tu tope del mes", dice: "Pide apartar USD 12: vas USD 112 de USD 100", reserva: true },
  { nombre: "Analista", icono: ChartColumn, mira: "En qué se fue la plata", dice: "Avisa: el súper es lo que más pesa en 30 días", reserva: false },
];

const decision = [
  { titulo: "El orquestador decide", detalle: "Junta lo que dijo cada agente y descuenta lo que pidieron apartar.", cuenta: "USD 180 − 64,30 − 12 = USD 103,70", icono: Workflow },
  { titulo: "Tus reglas revisan", detalle: "El motor evalúa la propuesta con tus límites: Pago directo, Te pregunto o No pago.", icono: Scale },
  { titulo: "Vos confirmás", detalle: "Nada se mueve sin tu OK. La aprobación final ocurre en belo y queda un recibo.", icono: UserCheck },
];

const arquitectura = [
  {
    titulo: "Agentes de IA",
    detalle: "Seis agentes: Reglas, que convierte tus respuestas en reglas; un orquestador; y cuatro especialistas: Ahorro, Seguridad, Suscripciones y Analista. En el chat el orquestador elige a uno; cuando entra un ingreso consulta a los cuatro y arma un plan. El AI SDK de Vercel usa GPT-4o mini para redactar y GPT-4o para proponer reglas. Zod valida las respuestas y el código en TypeScript calcula los importes.",
    tecnologia: "OpenAI · Zod",
  },
  {
    titulo: "Motor de reglas",
    detalle: "El servidor comprueba primero si pausaste al agente. El motor evalúa siete tipos de reglas y da prioridad al bloqueo. También permite probar tus límites sobre 90 días de pagos simulados.",
    tecnologia: "TypeScript",
  },
  {
    titulo: "Conexión con belo",
    detalle: "El servidor se conecta al MCP de belo mediante OAuth con PKCE. Pide la cotización y consulta el resultado de tu aprobación en la app de belo. La demo pública usa un adaptador con datos simulados.",
    tecnologia: "MCP · OAuth con PKCE",
  },
  {
    titulo: "Historial de decisiones",
    detalle: "En Supabase, PostgreSQL guarda las reglas confirmadas, las propuestas, las decisiones y los recibos. Así podés rastrear qué reglas se aplicaron a una operación y cómo terminó.",
    tecnologia: "Supabase · PostgreSQL",
  },
];

// El ejemplo público solo evalúa un pago ficticio con dos límites. No lee datos de una cuenta.
const pago: Propuesta = {
  id: "pago-de-muestra", tipo: "pago", destino: "Proveedor", monto: 250, moneda: "USD",
  motivo: "Pago a proveedor", agente: "sistema", estado: "pendiente_evaluacion", creadaEn: "2026-11-01T12:00:00Z",
};
const limites = [100, 300].map((monto) => {
  const regla: Regla = {
    id: "limite-de-muestra", tipo: "max_por_pago", parametros: { monto, moneda: "USD" },
    activa: true, origenDilemaId: "dilema-pago-grande", creadaEn: pago.creadaEn,
  };
  return { monto, decision: evaluar(pago, [regla], [], { ahora: new Date(pago.creadaEn) }).decision };
});

export default function PresentacionPage() {
  return (
    <div className="mx-auto max-w-[78rem] px-5 pb-5 selection:bg-violeta-100 selection:text-violeta-900 sm:px-8 lg:px-12">
      <header className="mt-3 flex min-h-14 items-center justify-between gap-2 rounded-full bg-white px-4 shadow-[0_2px_8px_rgba(34,0,96,0.06)] sm:mt-6 sm:min-h-16 sm:px-6">
        <Link href="/" aria-label="AgenticAIX4Belo, presentación" className="inline-flex min-h-11 items-center gap-3">
          <span className="text-[28px] font-extrabold leading-none tracking-[-0.04em] text-violeta">belo</span>
          <span className="border-l border-violeta-100 pl-3 text-sm font-semibold text-slate-700">AgenticAI</span>
        </Link>
        <nav aria-label="Presentación" className="flex items-center gap-7 text-sm font-semibold">
          <a href="#funciones" className="hidden min-h-11 items-center text-slate-600 hover:text-violeta md:inline-flex">Qué podés hacer</a>
          <a href="#como-funciona" className="hidden min-h-11 items-center text-slate-600 hover:text-violeta sm:inline-flex">Cómo funciona</a>
          <a href="#agentes" className="hidden min-h-11 items-center text-slate-600 hover:text-violeta md:inline-flex">Tus agentes</a>
          <Link href="/panel" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-violeta-50 px-4 text-violeta transition-colors hover:bg-violeta-100">
            Abrir panel <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </nav>
      </header>

      <main>
        <section aria-labelledby="presentacion" className="grid items-center gap-6 py-8 sm:gap-8 sm:py-12 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-16">
          <div>
            <h1 id="presentacion" className="text-[clamp(3.125rem,6.25vw,5.5rem)] font-bold leading-[0.99] tracking-[-0.04em] text-slate-900">
              Tu plata,<br /><span className="text-violeta">tus reglas.</span>
            </h1>
            <p className="mt-4 max-w-[43ch] text-base leading-relaxed text-slate-600 sm:mt-5 sm:text-lg">
              Tu agente de IA te muestra en qué gastás, qué suscripciones subieron y cuánto podrías ahorrar en USDC. Vos elegís los límites y confirmás en belo.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 sm:mt-7 sm:gap-x-5">
              <Link href={configuracion} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-violeta px-4 text-sm font-semibold text-white transition-colors hover:bg-violeta-700 sm:min-h-14 sm:px-6 sm:text-base">
                Configurar mis reglas <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
              <a href="#detalles-tecnicos" className="inline-flex min-h-11 items-center text-sm font-semibold text-violeta underline-offset-4 hover:underline">
                Ver detalles técnicos
              </a>
            </div>
          </div>
          <MuestraPermiso monto={pago.monto} limites={limites} />
        </section>

        <section id="funciones" aria-labelledby="titulo-funciones" className="scroll-mt-5 rounded-3xl bg-violeta-50/70 px-5 py-6 sm:px-8 sm:py-8 lg:px-10">
          <h2 id="titulo-funciones" className={tituloSeccion}>Qué podés hacer con tu agente</h2>
          <ul className="mt-5 grid gap-x-10 sm:mt-7 md:grid-cols-2 lg:gap-x-14">
            {usos.map(({ titulo, detalle, accion, href, icono: Icono }) => (
              <li key={href} className="grid content-start grid-cols-[2.25rem_1fr] items-center gap-x-3 border-t border-violeta-100 py-4 sm:grid-cols-[2.5rem_1fr]">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-violeta sm:h-10 sm:w-10">
                  <Icono aria-hidden="true" className="h-5 w-5" />
                </span>
                <h3 className="text-balance text-[17px] font-semibold leading-snug tracking-tight text-slate-900 sm:text-lg">{titulo}</h3>
                <p className="col-span-2 mt-2 text-[15px] leading-6 text-slate-600 sm:col-span-1 sm:col-start-2 sm:mt-0">{detalle}</p>
                <Link href={href} className="col-span-2 mt-0.5 inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-violeta underline-offset-4 hover:underline sm:col-span-1 sm:col-start-2">
                  {accion} <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="como-funciona" aria-labelledby="titulo-pasos" className="scroll-mt-5 py-10 sm:py-14 lg:py-16">
          <h2 id="titulo-pasos" className={tituloSeccion}>Cómo funciona</h2>
          <ol className="mt-5 md:mt-7 md:grid md:grid-cols-3">
            {pasos.map(({ titulo, detalle, href }, indice) => (
              <li key={href} className="group/paso relative">
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-[21px] top-11 w-px bg-violeta-200 group-last/paso:hidden md:bottom-auto md:left-11 md:right-0 md:top-[21px] md:h-px md:w-auto" />
                <Link href={href} className="group relative grid grid-cols-[2.75rem_1fr] items-start gap-x-3 rounded-xl pb-5 group-last/paso:pb-0 md:block md:pb-0 md:pr-6 lg:pr-10">
                  <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-violeta-50 text-lg font-bold tabular-nums text-violeta transition-colors group-hover:bg-violeta-100">{indice + 1}</span>
                  <div className="pt-1.5 md:pt-4">
                    <h3 className="text-xl font-semibold tracking-tight text-slate-900 group-hover:text-violeta">
                      {titulo} <ArrowRight aria-hidden="true" className="inline h-4 w-4 align-baseline text-violeta" />
                    </h3>
                    <p className="mt-1.5 max-w-[42ch] text-[15px] leading-6 text-slate-600">{detalle}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section id="agentes" aria-labelledby="titulo-equipo" className="mb-10 scroll-mt-5 sm:mb-14 lg:mb-16">
          <h2 id="titulo-equipo" className={tituloSeccion}>Un equipo de seis agentes</h2>
          <p className="mt-3 max-w-[60ch] text-[15px] leading-6 text-slate-600 sm:text-base sm:leading-relaxed">
            No es un solo chatbot: es un sistema multiagente. Cada agente de IA se ocupa de una parte de tu plata y el orquestador los coordina.
            Ninguno puede mover dinero: proponen, y lo que pasa lo deciden tus reglas y vos.
          </p>

          <ul aria-label="Los seis agentes" className="mt-6 grid gap-3 sm:grid-cols-2 md:mt-8 lg:grid-cols-3">
            {equipo.map(({ nombre, icono: Icono, rol, hace, donde }, indice) => (
              <li
                key={nombre}
                className={`flex flex-col rounded-2xl bg-white p-4 shadow-[0_3px_15px_rgba(34,0,96,0.05)] sm:p-5 ${indice === 0 ? "ring-1 ring-violeta/30" : ""}`}
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violeta-50 text-violeta">
                    <Icono aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-base font-semibold text-slate-900">{nombre}</span>
                    <span className="block text-[13px] text-slate-500">{rol}</span>
                  </span>
                </div>
                <p className="mt-3 flex-1 text-sm leading-6 text-slate-600">{hace}</p>
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  Lo ves en <span className="font-medium text-slate-700">{donde}</span>
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-start gap-3 rounded-2xl border border-dashed border-violeta/30 bg-white/60 p-4 sm:p-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700">
              <Cpu aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="text-sm leading-6 text-slate-600">
              <span className="block text-base font-semibold text-slate-900">Y quien decide no es IA: el motor de reglas</span>
              Código determinista y testeado que revisa cada propuesta con tus límites y responde Pago directo, Te pregunto o No pago.
              Un mensaje no lo puede convencer: lo atacamos con 2.000 intentos al azar y no pasó ninguno.
            </p>
          </div>
        </section>

        <section id="consejo" aria-labelledby="titulo-agentes" className="mb-10 scroll-mt-5 sm:mb-14 lg:mb-16">
          <h2 id="titulo-agentes" className={tituloSeccion}>Cómo deciden tus agentes</h2>
          <p className="mt-3 max-w-[60ch] text-[15px] leading-6 text-slate-600 sm:text-base sm:leading-relaxed">
            Cuando entra plata, no decide un solo agente. El orquestador consulta a cuatro especialistas, cada uno mira algo distinto, y con eso arma una propuesta.
            Ejemplo con los datos de la demo: un ingreso de USD 800.
          </p>

          <div className="mt-6 grid gap-4 md:mt-8 md:grid-cols-[minmax(0,1.15fr)_auto_minmax(0,0.85fr)] md:items-center md:gap-6">
            <ul aria-label="Los cuatro agentes" className="grid gap-3 sm:grid-cols-2">
              {consejo.map(({ nombre, icono: Icono, mira, dice, reserva }) => (
                <li key={nombre} className="rounded-2xl bg-white p-4 shadow-[0_3px_15px_rgba(34,0,96,0.05)]">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violeta-50 text-violeta">
                      <Icono aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-base font-semibold text-slate-900">{nombre}</span>
                      <span className="block text-[13px] text-slate-500">{mira}</span>
                    </span>
                  </div>
                  <p className={`mt-3 rounded-xl px-3 py-2 text-sm leading-5 ${reserva ? "bg-amber-50 text-amber-900" : "bg-violeta-50/70 text-slate-700"}`}>{dice}</p>
                </li>
              ))}
            </ul>

            <ArrowRight aria-hidden="true" className="mx-auto hidden h-6 w-6 text-violeta md:block" />
            <ArrowDown aria-hidden="true" className="mx-auto h-6 w-6 text-violeta md:hidden" />

            <ol aria-label="Cómo se llega a la decisión" className="relative space-y-3">
              {decision.map(({ titulo, detalle, cuenta, icono: Icono }, indice) => (
                <li key={titulo} className={`rounded-2xl p-4 ${indice === 0 ? "bg-violeta text-white" : "bg-white shadow-[0_3px_15px_rgba(34,0,96,0.05)]"}`}>
                  <div className="flex items-center gap-2.5">
                    <Icono aria-hidden="true" className={`h-5 w-5 ${indice === 0 ? "text-white" : "text-violeta"}`} />
                    <h3 className={`text-base font-semibold ${indice === 0 ? "text-white" : "text-slate-900"}`}>{titulo}</h3>
                  </div>
                  <p className={`mt-1.5 text-sm leading-5 ${indice === 0 ? "text-violeta-100" : "text-slate-600"}`}>{detalle}</p>
                  {cuenta && <p className="mt-3 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold tabular-nums text-white">{cuenta}</p>}
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-5 max-w-[70ch] text-sm leading-6 text-slate-500">
            Los montos los calcula el código, no la IA: la IA solo elige cómo explicarlo entre textos ya calculados. Por eso no puede inventar un importe ni saltarse una regla.
            En la propuesta, «Cómo lo decidieron tus agentes» muestra qué dijo cada uno.
          </p>
        </section>

        <section id="detalles-tecnicos" aria-labelledby="titulo-tecnico" className="mb-8 scroll-mt-5 rounded-3xl bg-white p-5 shadow-[0_3px_15px_rgba(34,0,96,0.05)] sm:p-8 md:grid md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:items-start md:gap-8 lg:gap-14 lg:p-10">
          <div>
            <h2 id="titulo-tecnico" className={tituloSeccion}>Detalles técnicos</h2>
            <p className="mt-3 max-w-[40ch] text-[15px] leading-6 text-slate-600 sm:text-base sm:leading-relaxed">
              La web usa Next.js, React y Tailwind CSS. Los agentes, las reglas y la conexión con belo tienen sus propios paquetes de TypeScript en un monorepo de pnpm.
            </p>
            <a href="https://github.com/PaulaMarquezM/Hackathon_Belo/blob/main/docs/ARQUITECTURA.md" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-violeta underline-offset-4 hover:underline">
              Ver arquitectura en GitHub <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
          <div className="mt-3 divide-y divide-violeta-100 border-y border-violeta-100 md:mt-0">
            {arquitectura.map(({ titulo, tecnologia, detalle }, indice) => (
              <details key={titulo} open={indice === 0} className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-3 text-slate-900 outline-offset-2 hover:text-violeta [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="block text-base font-semibold">{titulo}</span>
                    <span className="mt-0.5 block text-[13px] text-slate-600">{tecnologia}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-violeta transition-transform group-open:rotate-180" />
                </summary>
                <p className="max-w-prose pb-4 pr-2 text-[15px] leading-6 text-slate-600">{detalle}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="flex items-center justify-between gap-4 border-t border-violeta-100 py-2 text-sm">
        <span className="font-semibold tracking-tight text-slate-600">AgenticAIX4Belo</span>
        <Link href="/panel" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violeta underline-offset-4 hover:underline">
          Ir al panel <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </footer>
    </div>
  );
}
