import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Conduse | Gestão condominial", template: "%s | Conduse" },
  description: "Gestão condominial simples para o Graziela Veloso.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}<SpeedInsights /></body></html>;
}
