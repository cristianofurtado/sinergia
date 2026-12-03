import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://energiaprospectar.com.br"),
  alternates: {
    canonical: "./",
  },
  title: "Energia Prospectar | Assine sua Energia, Mercado Livre & Gestão Inteligente",
  description:
    "Plataforma de gestão de Energia e ecossistema para clientes B2B e consultores em todo o Brasil. Economize de 10% a 30% na conta de luz sem obras ou investimentos.",
  keywords: [
    "Energia Prospectar",
    "Assine sua Energia",
    "Economia na Conta de Luz",
    "Receba Créditos de Energia Solar",
    "Geração Distribuída",
    "Mercado Livre de Energia",
    "Energia Solar por Assinatura",
    "Desconto na Conta de Luz",
    "Consultores de Energia",
  ],
  authors: [{ name: "Energia Prospectar" }],
  icons: {
    icon: "/logo-emblem.png",
    apple: "/logo-vertical.png",
  },
  robots: "index, follow",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    title: "Energia Prospectar | Assinatura de Energia & Economia na Conta de Luz",
    description:
      "Plataforma de gestão de Energia e ecossistema para clientes B2B e consultores em todo o Brasil.",
    siteName: "Energia Prospectar",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Lê o nonce por requisição gerado pelo proxy.ts para habilitar CSP estrita sem 'unsafe-inline' em script-src
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="pt-BR" className="scroll-smooth" data-csp-nonce={nonce ? "active" : undefined}>
      <body className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-amber-100 selection:text-amber-900">
        {children}
      </body>
    </html>
  );
}
