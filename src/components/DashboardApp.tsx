"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  Activity,
  AlertTriangle,
  Globe,
  KeyRound,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Server,
  Settings2,
  Sliders,
  Terminal,
  Wrench,
  X
} from "lucide-react";
import { dictionaries, type Lang } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import { ConsoleLogPanel, ControlsPanel, SystemPanel, TunnelPanel } from "./ControlsSystemPanel";
import { KeysPanel } from "./KeysPanel";
import { LangSwitcher } from "./LangSwitcher";
import { OverviewPanel } from "./OverviewPanel";
import { PlaygroundPanel } from "./PlaygroundPanel";
import { CombosPanel, ProvidersPanel } from "./ProvidersCombosPanel";
import { ToolsPanel } from "./ToolsPanel";
import type {
  ApiKeyItem,
  BlacklistItem,
  ComboItem,
  ConsoleLogEntry,
  GatewayLiveEvent,
  OverviewData,
  ProviderItem,
  UsageRange
} from "./types";

type TabKey = "overview" | "keys" | "providers" | "combos" | "playground" | "tools" | "controls" | "console" | "tunnel" | "system";

type ToastItem = {
  id: number;
  message: string;
};

type DashboardAppProps = {
  lang: Lang;
  onLangChange: (next: Lang) => void;
  onLogout: () => void;
};

export function DashboardApp({ lang, onLangChange, onLogout }: DashboardAppProps) {
  const t = dictionaries[lang];
  const [tab, setTab] = useState<TabKey>("overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [origin, setOrigin] = useState("");
  const [isDefaultPass, setIsDefaultPass] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [liveEvent, setLiveEvent] = useState<GatewayLiveEvent | null>(null);
  const [usageRange, setUsageRange] = useState<UsageRange>("all");
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLogEntry[]>([]);
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 5 | 15>(0);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [combos, setCombos] = useState<ComboItem[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistItem[]>([]);
  const toastSeq = useRef(1);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const drawerBackdropRef = useRef<HTMLButtonElement | null>(null);

  const openMobileMenu = useCallback(() => {
    setDrawerMounted(true);
    setMobileOpen(true);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    if (!drawerMounted) return;
    const panel = drawerPanelRef.current;
    const backdrop = drawerBackdropRef.current;
    if (!panel || !backdrop) return;

    gsap.killTweensOf([panel, backdrop]);
    const navButtons = panel.querySelectorAll("[data-nav-item]");
    gsap.killTweensOf(navButtons);

    if (mobileOpen) {
      const tl = gsap.timeline();
      tl.fromTo(
        backdrop,
        { opacity: 0 },
        { opacity: 1, duration: 0.28, ease: "power2.out" },
        0
      );
      tl.fromTo(
        panel,
        { xPercent: -100, opacity: 0.75 },
        { xPercent: 0, opacity: 1, duration: 0.36, ease: "power3.out" },
        0
      );
      if (navButtons.length > 0) {
        tl.fromTo(
          navButtons,
          { opacity: 0, x: -16 },
          {
            opacity: 1,
            x: 0,
            duration: 0.32,
            stagger: 0.028,
            ease: "power3.out",
            clearProps: "transform,opacity"
          },
          0.08
        );
      }
    } else {
      const tl = gsap.timeline({
        onComplete: () => setDrawerMounted(false)
      });
      tl.to(
        panel,
        { xPercent: -100, opacity: 0.7, duration: 0.24, ease: "power2.in" },
        0
      );
      tl.to(
        backdrop,
        { opacity: 0, duration: 0.22, ease: "power2.in" },
        0
      );
    }
  }, [mobileOpen, drawerMounted]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    const titleEl = titleRef.current;
    if (titleEl) {
      gsap.killTweensOf(titleEl);
      gsap.fromTo(
        titleEl,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.32, ease: "power3.out", clearProps: "transform,opacity" }
      );
    }

    const container = contentRef.current;
    if (!container) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        container,
        { opacity: 0, y: 16, scale: 0.992 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.42,
          ease: "power3.out",
          clearProps: "transform,opacity"
        }
      );

      const rootChild = container.firstElementChild;
      const sections = rootChild ? Array.from(rootChild.children).slice(0, 10) : [];
      if (sections.length > 1) {
        gsap.fromTo(
          sections,
          { opacity: 0, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.48,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "transform,opacity"
          }
        );
      }
    }, container);

    return () => ctx.revert();
  }, [tab]);

  const notify = useCallback((message: string) => {
    const id = toastSeq.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const fetchAll = useCallback(async () => {
    const [meRes, ovRes, kRes, pRes, cRes, bRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch(`/api/admin/overview?range=${usageRange}`),
      fetch("/api/admin/keys"),
      fetch("/api/admin/providers"),
      fetch("/api/admin/combos"),
      fetch("/api/admin/blacklist")
    ]);
    if (ovRes.status === 401 || meRes.status === 401) {
      onLogout();
      return;
    }
    if (meRes.ok) {
      const me = (await meRes.json()) as { default_password?: boolean };
      setIsDefaultPass(Boolean(me.default_password));
    }
    if (ovRes.ok) setOverview((await ovRes.json()) as OverviewData);
    if (kRes.ok) setKeys(((await kRes.json()) as { keys: ApiKeyItem[] }).keys || []);
    if (pRes.ok) setProviders(((await pRes.json()) as { providers: ProviderItem[] }).providers || []);
    if (cRes.ok) setCombos(((await cRes.json()) as { combos: ComboItem[] }).combos || []);
    if (bRes.ok) setBlacklist(((await bRes.json()) as { items: BlacklistItem[] }).items || []);
  }, [onLogout, usageRange]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    const es = new EventSource("/api/admin/events");
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.addEventListener("connected", () => setSseConnected(true));
    es.addEventListener("console_snapshot", (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as { logs?: ConsoleLogEntry[] };
        if (Array.isArray(parsed.logs)) setConsoleLogs(parsed.logs);
      } catch {
        return;
      }
    });
    es.addEventListener("console_log", (ev: MessageEvent) => {
      try {
        const entry = JSON.parse(String(ev.data)) as ConsoleLogEntry;
        setConsoleLogs((prev) => [...prev.slice(-199), entry]);
      } catch {
        return;
      }
    });
    es.addEventListener("console_cleared", () => {
      setConsoleLogs([]);
    });
    es.addEventListener("gateway_request", (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as GatewayLiveEvent;
        setLiveEvent(parsed);
        fetchAll();
      } catch {
        fetchAll();
      }
    });
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [fetchAll]);

  useEffect(() => {
    if (autoRefreshSec === 0 || tab !== "overview") return;
    const timer = setInterval(() => {
      fetchAll();
    }, autoRefreshSec * 1000);
    return () => clearInterval(timer);
  }, [autoRefreshSec, tab, fetchAll]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  };

  const navGroups: Array<{
    title: string;
    items: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }>;
  }> = [
    {
      title: t.navGroupGateway,
      items: [
        { key: "overview", label: t.navOverview, icon: <Activity className="h-4 w-4" /> },
        { key: "playground", label: t.navPlayground, icon: <MessageSquare className="h-4 w-4" /> },
        { key: "tools", label: t.navTools, icon: <Wrench className="h-4 w-4" /> }
      ]
    },
    {
      title: t.navGroupRouting,
      items: [
        { key: "keys", label: t.navKeys, icon: <KeyRound className="h-4 w-4" />, badge: keys.length },
        { key: "providers", label: t.navProviders, icon: <Server className="h-4 w-4" />, badge: providers.length },
        { key: "combos", label: t.navCombos, icon: <Layers className="h-4 w-4" />, badge: combos.length }
      ]
    },
    {
      title: t.navGroupOps,
      items: [
        { key: "controls", label: t.navControls, icon: <Sliders className="h-4 w-4" /> },
        { key: "console", label: "Console Log", icon: <Terminal className="h-4 w-4" />, badge: consoleLogs.length },
        { key: "tunnel", label: t.navTunnel, icon: <Globe className="h-4 w-4" /> },
        { key: "system", label: t.navSystem, icon: <Settings2 className="h-4 w-4" /> }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  const renderSidebarContent = (showClose = false) => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 h-14 border-b border-edge">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/logos/relayone.png" alt="RelayOne" className="h-7 w-7 rounded-md border border-edge object-cover shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-[-0.03em] text-bone leading-none">RelayOne</div>
            <div className="text-[11px] text-ash mt-0.5">{t.brandTagline}</div>
          </div>
        </div>
        {showClose ? (
          <button
            type="button"
            onClick={closeMobileMenu}
            className="rounded-md bg-muted border border-edge p-1 text-ash hover:text-ink active:scale-90 transition-all"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 p-3 space-y-5 overflow-y-auto scroll-thin">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ash/75">
              {group.title}
            </div>
            {group.items.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  data-nav-item="true"
                  type="button"
                  onClick={() => {
                    setTab(item.key);
                    closeMobileMenu();
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-200 active:scale-[0.98] ${
                    active
                      ? "bg-muted text-ink border border-edge shadow-sm translate-x-0.5"
                      : "text-ash hover:text-ink hover:bg-muted/50 border border-transparent hover:translate-x-0.5"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={active ? "text-accent" : "text-ash"}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === "number" ? (
                    <span className="font-mono text-[10px] text-ash tabular-nums">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-edge">
        <Button3D variant="neutral" size="sm" className="w-full" onClick={handleLogout}>
          <LogOut className="h-3.5 w-3.5" />
          <span>{t.logout}</span>
        </Button3D>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-surface border-r border-edge sticky top-0 h-screen">
        {renderSidebarContent(false)}
      </aside>

      {drawerMounted ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            ref={drawerPanelRef}
            className="w-64 bg-surface border-r border-edge h-full shadow-2xl will-change-transform"
          >
            {renderSidebarContent(true)}
          </div>
          <button
            ref={drawerBackdropRef}
            type="button"
            className="flex-1 bg-black/70 backdrop-blur-sm will-change-[opacity]"
            onClick={closeMobileMenu}
            aria-label="Close navigation"
          />
        </div>
      ) : null}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-canvas/90 backdrop-blur-md border-b border-edge px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => (mobileOpen ? closeMobileMenu() : openMobileMenu())}
              className="lg:hidden rounded-lg bg-muted border border-edge p-1.5 text-ink hover:border-ash/60 active:scale-90 transition-all"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <h1 ref={titleRef} className="text-sm font-bold tracking-[-0.025em] text-bone">
              {allNavItems.find((n) => n.key === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-surface border border-edge px-2.5 py-1.5 text-xs text-ash"
              title="Server-Sent Events live stream"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  sseConnected ? "bg-mint animate-pulse" : "bg-ambermute"
                }`}
              />
              <span>{sseConnected ? "Live SSE" : "Reconnecting"}</span>
            </span>
            <button
              type="button"
              onClick={() => setTab("tunnel")}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-surface border border-edge px-2.5 py-1.5 text-xs text-ash hover:text-ink transition-colors"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  overview?.tunnel.running ? "bg-mint" : "bg-ash/50"
                }`}
              />
              <span>{overview?.tunnel.running ? t.tunnelRunning : t.tunnelStopped}</span>
            </button>
            <LangSwitcher lang={lang} onChange={onLangChange} />
          </div>
        </header>

        <main className="hero-grid flex-1 px-5 py-5 sm:px-6 sm:py-6 max-w-6xl w-full mx-auto space-y-5">
          {isDefaultPass ? (
            <div className="relay-fade-up rounded-xl bg-ambermute/10 border border-ambermute/30 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs">
              <div className="flex items-center gap-2 text-ambermute">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{t.defaultPassWarning}</span>
              </div>
              <Button3D variant="neutral" size="sm" onClick={() => setTab("system")}>
                {t.changeNowBtn}
              </Button3D>
            </div>
          ) : null}

          <div key={tab} ref={contentRef}>
            {tab === "overview" ? (
              <OverviewPanel
                data={overview}
                providers={providers}
                t={t}
                origin={origin}
                sseConnected={sseConnected}
                liveEvent={liveEvent}
                usageRange={usageRange}
                onUsageRangeChange={setUsageRange}
                autoRefreshSec={autoRefreshSec}
                onAutoRefreshChange={setAutoRefreshSec}
                onRefresh={fetchAll}
              />
            ) : null}
            {tab === "keys" ? (
              <KeysPanel keys={keys} requireApiKey={overview?.settings.require_api_key ?? true} t={t} onRefresh={fetchAll} onNotify={notify} />
            ) : null}
            {tab === "providers" ? (
              <ProvidersPanel providers={providers} t={t} onRefresh={fetchAll} onNotify={notify} />
            ) : null}
            {tab === "combos" ? (
              <CombosPanel
                mediaAdapters={overview?.settings.media_adapters}
                combos={combos}
                providers={providers}
                t={t}
                onRefresh={fetchAll}
                onNotify={notify}
              />
            ) : null}
            {tab === "playground" ? (
              <PlaygroundPanel providers={providers} combos={combos} keys={keys} t={t} onRefresh={fetchAll} />
            ) : null}
            {tab === "tools" ? (
              <ToolsPanel
                keys={keys}
                origin={origin}
                tunnelUrl={overview?.tunnel.running ? overview.tunnel.url || null : null}
                lang={lang}
                t={t}
              />
            ) : null}
            {tab === "controls" ? (
              <ControlsPanel
                promptInjection={overview?.settings.prompt_injection || { enabled: false, content: "" }}
                tokenCache={overview?.settings.token_cache || { enabled: true, ttlMinutes: 1440 }}
                tokenSaver={overview?.settings.token_saver || { compressToolOutputs: true, efficiencyMode: "off" }}
                debugLogging={overview?.settings.debug_logging || { enabled: false }}
                webhook={
                  overview?.settings.webhook_notifications || {
                    enabled: false,
                    discordUrl: "",
                    telegramBotToken: "",
                    telegramChatId: "",
                    notifyLowQuota: true,
                    notifyProviderDown: true
                  }
                }
                cooldowns={overview?.cooldowns || []}
                pricing={overview?.pricing || []}
                cacheEntries={overview?.totals.cache_entries || 0}
                blacklist={blacklist}
                t={t}
                onRefresh={fetchAll}
                onNotify={notify}
              />
            ) : null}
            {tab === "console" ? (
              <ConsoleLogPanel
                logs={consoleLogs}
                sseConnected={sseConnected}
                onClear={async () => {
                  await fetch("/api/admin/logs/console", { method: "DELETE" });
                  setConsoleLogs([]);
                  notify("Console cleared");
                }}
              />
            ) : null}
            {tab === "tunnel" ? (
              <TunnelPanel
                tunnel={overview?.tunnel || null}
                t={t}
                onRefresh={fetchAll}
                onNotify={notify}
              />
            ) : null}
            {tab === "system" ? (
              <SystemPanel t={t} onRefresh={fetchAll} onNotify={notify} />
            ) : null}
          </div>
        </main>
      </div>

      {toasts.length > 0 ? (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
          {toasts.map((item) => (
            <div
              key={item.id}
              className="relay-toast-in pointer-events-auto rounded-lg bg-surface border border-edge px-3.5 py-2.5 text-xs text-ink shadow-xl flex items-center justify-between gap-2"
            >
              <span className="truncate">{item.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== item.id))}
                className="text-ash hover:text-ink shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
