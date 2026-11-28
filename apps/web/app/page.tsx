import Link from "next/link";

const destinos = [
  ["Resumen y operaciones", "/operaciones", "Slice 3 — placeholder"],
  ["Onboarding y reglas", "/onboarding", "Slice 2 — placeholder"],
  ["Diagnósticos", "/nucleo", "Slice 1 — placeholder"],
  ["Control humano", "/control", "Slice 4 — placeholder"],
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-12">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">Belo Permisos</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">Scaffold compartido — Día 0</h1>
      <p className="mt-4 max-w-2xl text-slate-600">
        Las rutas ya existen para que cada slice avance contra el mismo contrato y fixtures compartidos.
      </p>
      <nav aria-label="Módulos de la demo" className="mt-8 grid gap-4 sm:grid-cols-2">
        {destinos.map(([titulo, href, detalle]) => (
          <Link
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500 hover:shadow"
            href={href}
            key={href}
          >
            <span className="block font-semibold">{titulo}</span>
            <span className="mt-1 block text-sm text-slate-600">{detalle}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}

