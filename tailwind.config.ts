import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#14161B",
        surface: "#1C1F26",
        muted: "#252932",
        edge: "#323744",
        ink: "#F1F3F6",
        ash: "#9CA3B2",
        slateaccent: "#8E9DB5",
        mint: "#34D399",
        coral: "#F87171",
        ambermute: "#FBBF24"
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-jakarta)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"]
      },
      boxShadow: {
        soft: "0 8px 24px -12px rgba(0, 0, 0, 0.45)",
        panel: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 8px 24px -16px rgba(0,0,0,0.5)"
      }
    }
  },
  plugins: []
};

export default config;
