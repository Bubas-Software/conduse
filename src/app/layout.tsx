import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Conduse | Gestão condominial", template: "%s | Conduse" },
  icons: { icon: "/portal.svg" },
  description: "Reservas, avisos e contas do seu condomínio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}<SpeedInsights /></body></html>;
}
