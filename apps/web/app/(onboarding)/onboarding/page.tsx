import type { Metadata } from "next";

import { FlujoOnboarding } from "@/components/onboarding/FlujoOnboarding";

export const metadata: Metadata = {
  title: "Armá tus reglas · AgenticAIX4Belo",
};

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  return (
    <div className="min-h-dvh bg-fondo">
      <FlujoOnboarding inicio={ver === "simulador" ? "simulador" : ver === "preguntas" ? undefined : "reglas"} />
    </div>
  );
}
