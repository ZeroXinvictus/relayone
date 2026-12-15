"use client";

import type { Lang } from "@/lib/i18n";

type LangSwitcherProps = {
  lang: Lang;
  onChange: (next: Lang) => void;
};

export function LangSwitcher({ lang, onChange }: LangSwitcherProps) {
  return (
    <div className="inline-flex items-center rounded-xl bg-muted/90 p-1 border border-edge">
      <button
        type="button"
        onClick={() => onChange("id")}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
          lang === "id"
            ? "bg-surface text-ink shadow-sm border border-edge"
            : "text-ash hover:text-ink border border-transparent"
        }`}
      >
        <span role="img" aria-label="Indonesia">
          🇮🇩
        </span>
        <span>ID</span>
      </button>
      <button
        type="button"
        onClick={() => onChange("en")}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
          lang === "en"
            ? "bg-surface text-ink shadow-sm border border-edge"
            : "text-ash hover:text-ink border border-transparent"
        }`}
      >
        <span role="img" aria-label="English">
          🇺🇸
        </span>
        <span>EN</span>
      </button>
    </div>
  );
}
