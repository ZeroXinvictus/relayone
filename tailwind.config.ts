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
        graphite: "#202126",
        slate: "#292a30",
        raised: "#32343b",
        line: "#40424a",
        bone: "#ebe7dd",
        fog: "#a6a8b0",
        dim: "#74767f",
        accent: "#9db0ff",
        ok: "#9fd3ae",
        bad: "#f08a8f",
        warn: "#e5c07b",
        canvas: "#202126",
        surface: "#292a30",
        muted: "#32343b",
        edge: "#40424a",
        ink: "#ebe7dd",
        ash: "#a6a8b0",
        slateaccent: "#9db0ff",
        mint: "#9fd3ae",
        coral: "#f08a8f",
        ambermute: "#e5c07b"
      },
      borderRadius: {
        panel: "20px",
        control: "14px"
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', "system-ui", "-apple-system", "sans-serif"],
        display: ['"Plus Jakarta Sans Variable"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "SFMono-Regular", "monospace"]
      }
    }
  },
  plugins: []
};

export default config;
