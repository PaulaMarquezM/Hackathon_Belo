import type { Metadata } from "next";

import { FlujoOnboarding } from "@/components/onboarding/FlujoOnboarding";

export const metadata: Metadata = {
  title: "Armá tus reglas · AgenticAIX4Belo",
};

export default function OnboardingPage() {
  return (
    <div className="min-h-dvh bg-fondo">
      <FlujoOnboarding />
    </div>
  );
}
