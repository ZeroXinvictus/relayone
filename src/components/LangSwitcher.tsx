"use client";

import type { Lang } from "@/lib/i18n";

type LangSwitcherProps = {
  lang: Lang;
  onChange: (next: Lang) => void;
};

export function LangSwitcher({ lang, onChange }: LangSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Language"
      className="inline-flex items-center rounded-control border border-line bg-graphite p-1"
    >
      <button
        type="button"
        role="radio"
        aria-checked={lang === "id"}
        onClick={() => onChange("id")}
        className={`flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
          lang === "id"
            ? "bg-bone text-graphite"
            : "text-fog hover:text-bone"
        }`}
      >
        <span>ID</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={lang === "en"}
        onClick={() => onChange("en")}
        className={`flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
          lang === "en"
            ? "bg-bone text-graphite"
            : "text-fog hover:text-bone"
        }`}
      >
        <span>EN</span>
      </button>
    </div>
  );
}
