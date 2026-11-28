import { ChevronLeft, MessageCircle } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { importe } from "@belo/agentes/calculos";
import { COOKIE_SESION_IA, resumirUsoIA } from "@belo/agentes/ia";
import { Chat } from "@/components/operaciones/Chat";
import { CostoIA } from "@/components/operaciones/CostoIA";
import { Resumen } from "@/components/operaciones/Resumen";
import { cargarDatosOperativos } from "../_lib/datos";

export default async function OperacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  const [datos, parametros, cookie] = await Promise.all([cargarDatosOperativos(), searchParams, cookies()]);
  const chat = parametros.vista === "chat";
  const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(datos.al),
  );
  const fechaFuente = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" });
  const uso = resumirUsoIA(cookie.get(COOKIE_SESION_IA)?.value);
  return (
    <main className="mx-auto min-h-dvh max-w-md bg-[#FAFAFA] px-5 pb-8 text-slate-900">
      <header className="flex h-14 items-center justify-between">
        <Link
          href={chat ? "/operaciones" : "/"}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-medium text-slate-600"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          {chat ? "Resumen" : "Inicio"}
        </Link>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          Demo
        </span>
      </header>
      <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-tight">
        {chat ? "Chat" : "Tu resumen"}
      </h1>
      <p className="mb-5 mt-1 text-[15px] text-slate-600">
        {chat ? "Preguntá por tus movimientos." : "Tus movimientos al " + fecha + "."}
      </p>
      {chat ? (
        <Chat
          movimientos={Object.fromEntries(
            datos.movimientos.map((m) => [
              m.id,
              fechaFuente.format(new Date(m.fecha)) + " · " + m.destino + " · " + importe(m.monto, m.moneda),
            ]),
          )}
        />
      ) : (
        <Resumen datos={datos} />
      )}
      <div className="mt-5">
        <CostoIA uso={uso} />
      </div>
      {!chat && (
        <footer className="sticky bottom-0 mt-4 bg-[#FAFAFA] py-3">
          <Link
            href="/operaciones?vista=chat"
            className="flex h-14 items-center justify-center gap-2 rounded-full bg-[#5300DA] font-semibold text-white hover:bg-[#4300B2]"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            Preguntar en el chat
          </Link>
        </footer>
      )}
    </main>
  );
}
