"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { dictionaries, type Lang } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import { LangSwitcher } from "./LangSwitcher";

type LoginViewProps = {
  lang: Lang;
  onLangChange: (next: Lang) => void;
  onSuccess: () => void;
};

export function LoginView({ lang, onLangChange, onSuccess }: LoginViewProps) {
  const t = dictionaries[lang];
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        setLoading(false);
        return;
      }
      onSuccess();
    } catch {
      setError("Network error while signing in");
      setLoading(false);
    }
  };

  return (
    <div className="hero-grid min-h-screen flex flex-col items-center justify-center bg-graphite px-5 py-12">
      <div className="fixed top-4 right-4 z-20">
        <LangSwitcher lang={lang} onChange={onLangChange} />
      </div>

      <div className="relative z-10 w-full max-w-sm panel p-6 sm:p-7">
        <div className="flex items-center gap-3 pb-5 border-b border-line">
          <img src="/logos/relayone.png" alt="RelayOne" className="h-9 w-9 rounded-lg border border-line object-cover shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-[-0.03em] text-bone leading-none">
              RelayOne
            </h1>
            <p className="text-xs text-fog mt-1">{t.brandTagline}</p>
          </div>
        </div>

        <div className="mt-5 mb-4">
          <h2 className="text-sm font-bold tracking-[-0.02em] text-bone">{t.loginTitle}</h2>
          <p className="text-xs text-fog mt-1">{t.loginSubtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="field-label block mb-1.5">{t.passwordLabel}</label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="relay-input w-full pl-3.5 pr-10 py-2.5 text-sm"
                autoComplete="current-password"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fog hover:text-bone p-1 transition-colors"
                aria-label="Toggle password visibility"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error ? (
            <div className="rounded-control bg-bad/10 border border-bad/30 px-3 py-2 text-xs text-bad">
              {error}
            </div>
          ) : null}

          <Button3D type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
            <Lock className="h-4 w-4" />
            <span>{loading ? "..." : t.loginBtn}</span>
          </Button3D>
        </form>

        <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-[11px] text-dim">
          <span>{t.loginHint}</span>
          <a href="/check" className="text-accent hover:underline font-medium">
            /check
          </a>
        </div>
      </div>
    </div>
  );
}
