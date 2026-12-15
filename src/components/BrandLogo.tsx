"use client";

import { Cpu } from "lucide-react";

type BrandLogoProps = {
  brand: string;
  size?: "sm" | "md" | "lg";
};

const LOGO_FILES: Record<string, string> = {
  openai: "/logos/openai.png",
  anthropic: "/logos/anthropic.png",
  openrouter: "/logos/openrouter.png",
  gemini: "/logos/gemini.png",
  deepseek: "/logos/deepseek.png",
  groq: "/logos/groq.png",
  mistral: "/logos/mistral.png",
  xai: "/logos/xai.png",
  opencode: "/logos/opencode.png",
  cursor: "/logos/cursor.png",
  cline: "/logos/cline.png",
  aider: "/logos/aider.png",
  hermes: "/logos/hermes.png"
};

function resolveBrandKey(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes("anthropic") || s.includes("claude")) return "anthropic";
  if (s.includes("openai") || s.includes("codex") || s.includes("gpt") || s.includes("o3")) return "openai";
  if (s.includes("openrouter")) return "openrouter";
  if (s.includes("gemini") || s.includes("google")) return "gemini";
  if (s.includes("deepseek")) return "deepseek";
  if (s.includes("groq")) return "groq";
  if (s.includes("mistral") || s.includes("codestral")) return "mistral";
  if (s.includes("xai") || s.includes("grok")) return "xai";
  if (s.includes("opencode")) return "opencode";
  if (s.includes("cursor")) return "cursor";
  if (s.includes("cline") || s.includes("roo")) return "cline";
  if (s.includes("aider")) return "aider";
  if (s.includes("hermes")) return "hermes";
  return "custom";
}

export function BrandLogo({ brand, size = "md" }: BrandLogoProps) {
  const key = resolveBrandKey(brand);
  const logoSrc = LOGO_FILES[key];

  const boxCls =
    size === "sm"
      ? "h-6 w-6 rounded-lg p-1"
      : size === "lg"
      ? "h-11 w-11 rounded-xl p-1.5"
      : "h-9 w-9 rounded-xl p-1.5";
  const iconCls = size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-6 w-6" : "h-5 w-5";

  if (logoSrc) {
    return (
      <div className={`${boxCls} bg-white/95 border border-edge flex items-center justify-center shrink-0 overflow-hidden`}>
        <img
          src={logoSrc}
          alt={brand}
          className="h-full w-full object-contain"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div className={`${boxCls} bg-slateaccent/15 border border-slateaccent/35 flex items-center justify-center shrink-0`}>
      <Cpu className={`${iconCls} text-slateaccent`} />
    </div>
  );
}
