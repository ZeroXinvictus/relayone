import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Syne } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap"
});

const display = Syne({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
  display: "swap"
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap"
});

export const metadata: Metadata = {
  title: "RelayOne — Local AI Gateway",
  description: "Self-hosted AI gateway for OpenAI, Anthropic, custom providers, combos, token quotas, and cloudflared tunnel."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${display.variable} ${mono.variable}`}>
      <body className="bg-canvas text-ink font-sans antialiased selection:bg-slateaccent/30 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
