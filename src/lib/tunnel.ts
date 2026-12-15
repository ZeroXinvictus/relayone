import { spawn, spawnSync, type ChildProcess } from "child_process";

export type TunnelState = {
  running: boolean;
  installed: boolean;
  url: string | null;
  pid: number | null;
  port: number;
  error: string | null;
  startedAt: string | null;
};

type TunnelGlobal = {
  proc: ChildProcess | null;
  state: TunnelState;
};

const g = globalThis as typeof globalThis & {
  __relayOneTunnel?: TunnelGlobal;
};

function isCloudflaredInstalled(): boolean {
  const res = spawnSync("cloudflared", ["--version"], {
    shell: false,
    timeout: 4000,
    encoding: "utf8"
  });
  return res.status === 0;
}

function getStore(): TunnelGlobal {
  if (!g.__relayOneTunnel) {
    g.__relayOneTunnel = {
      proc: null,
      state: {
        running: false,
        installed: isCloudflaredInstalled(),
        url: null,
        pid: null,
        port: Number(process.env.PORT || 20128),
        error: null,
        startedAt: null
      }
    };
  }
  return g.__relayOneTunnel;
}

export function getTunnelStatus(): TunnelState {
  const store = getStore();
  store.state.installed = isCloudflaredInstalled();
  return { ...store.state };
}

export async function startCloudflaredTunnel(portInput?: number): Promise<TunnelState> {
  const store = getStore();
  if (store.proc && store.state.running) {
    return { ...store.state };
  }

  const installed = isCloudflaredInstalled();
  store.state.installed = installed;
  if (!installed) {
    store.state.error = "Binary cloudflared tidak ditemukan di mesin ini. Pasang cloudflared terlebih dahulu.";
    return { ...store.state };
  }

  const safePort = Number.isInteger(portInput) && portInput! > 0 && portInput! < 65536
    ? portInput!
    : Number(process.env.PORT || 20128);

  store.state = {
    running: true,
    installed: true,
    url: null,
    pid: null,
    port: safePort,
    error: null,
    startedAt: new Date().toISOString()
  };

  const child = spawn("cloudflared", ["tunnel", "--url", `http://127.0.0.1:${safePort}`, "--no-autoupdate"], {
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });

  store.proc = child;
  store.state.pid = child.pid ?? null;

  const urlRegex = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;

  const handleChunk = (chunk: Buffer) => {
    const text = chunk.toString("utf8");
    const match = text.match(urlRegex);
    if (match && !store.state.url) {
      store.state.url = match[0];
    }
  };

  child.stdout?.on("data", handleChunk);
  child.stderr?.on("data", handleChunk);
  child.on("exit", (code) => {
    store.proc = null;
    store.state.running = false;
    store.state.pid = null;
    if (!store.state.url && code !== 0 && code !== null) {
      store.state.error = `cloudflared berhenti dengan kode ${code}`;
    }
  });

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline && store.state.running && !store.state.url) {
    await new Promise((r) => setTimeout(r, 250));
  }

  return { ...store.state };
}

export function stopCloudflaredTunnel(): TunnelState {
  const store = getStore();
  if (store.proc) {
    try {
      store.proc.kill("SIGTERM");
    } catch {
      store.proc = null;
    }
    store.proc = null;
  }
  store.state.running = false;
  store.state.pid = null;
  store.state.url = null;
  store.state.startedAt = null;
  store.state.error = null;
  return { ...store.state };
}
