import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Belo Permisos",
  description: "Demo de aprobación humana para operaciones simuladas.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

