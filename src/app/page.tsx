"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { DashboardApp } from "@/components/DashboardApp";
import { LoginView } from "@/components/LoginView";

export default function HomePage() {
  const [lang, setLang] = useState<Lang>("id");
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem("relayone_lang") : null;
    if (saved === "id" || saved === "en") {
      setLang(saved);
    }
    fetch("/api/auth/me")
      .then((res) => setAuthed(res.ok))
      .catch(() => setAuthed(false));
  }, []);

  const handleLangChange = (next: Lang) => {
    setLang(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("relayone_lang", next);
    }
  };

  if (authed === null) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="h-9 w-9 rounded-full border-2 border-edge border-t-slateaccent animate-spin" />
      </div>
    );
  }

  if (!authed) {
    return (
      <LoginView
        lang={lang}
        onLangChange={handleLangChange}
        onSuccess={() => setAuthed(true)}
      />
    );
  }

  return (
    <DashboardApp
      lang={lang}
      onLangChange={handleLangChange}
      onLogout={() => setAuthed(false)}
    />
  );
}
