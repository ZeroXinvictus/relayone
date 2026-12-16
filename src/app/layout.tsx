import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "RelayOne — Local AI Gateway",
  description: "Self-hosted AI gateway for OpenAI, Anthropic, custom providers, combos, token quotas, and cloudflared tunnel."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#202126"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="bg-graphite text-bone">
      <body className="bg-graphite text-bone font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
