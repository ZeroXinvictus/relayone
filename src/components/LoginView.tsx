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
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="fixed top-4 right-4 z-20">
        <LangSwitcher lang={lang} onChange={onLangChange} />
      </div>

      <div className="w-full max-w-sm relay-surface rounded-xl p-6 sm:p-7">
        <div className="flex items-center gap-3 pb-5 border-b border-edge">
          <img src="/logos/relayone.png" alt="RelayOne" className="h-9 w-9 rounded-lg border border-edge object-cover shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold tracking-tight text-ink leading-none">
              RelayOne
            </h1>
            <p className="text-xs text-ash mt-1">{t.brandTagline}</p>
          </div>
        </div>

        <div className="mt-5 mb-4">
          <h2 className="text-sm font-semibold text-ink">{t.loginTitle}</h2>
          <p className="text-xs text-ash mt-1">{t.loginSubtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ash mb-1.5">{t.passwordLabel}</label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="relay-input w-full rounded-lg pl-3.5 pr-10 py-2.5 text-sm"
                autoComplete="current-password"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ash hover:text-ink p-1 transition-colors"
                aria-label="Toggle password visibility"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error ? (
            <div className="rounded-lg bg-coral/10 border border-coral/30 px-3 py-2 text-xs text-coral">
              {error}
            </div>
          ) : null}

          <Button3D type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
            <Lock className="h-3.5 w-3.5" />
            <span>{loading ? "..." : t.loginBtn}</span>
          </Button3D>
        </form>

        <div className="mt-5 pt-4 border-t border-edge flex items-center justify-between text-[11px] text-ash">
          <span>{t.loginHint}</span>
          <a href="/check" className="text-ink hover:underline">
            /check
          </a>
        </div>
      </div>
    </div>
  );
}
