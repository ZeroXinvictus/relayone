#!/usr/bin/env node
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn, spawnSync } = require("child_process");

const rootDir = path.resolve(__dirname, "..");
const packagedAppDir = path.join(rootDir, "app");
const isPackagedNpm = fs.existsSync(path.join(packagedAppDir, "server.js"));
const dataDir = process.env.RELAYONE_DATA_DIR
  ? path.resolve(process.env.RELAYONE_DATA_DIR)
  : isPackagedNpm
  ? path.join(os.homedir(), ".relayone")
  : path.join(rootDir, "data");
const dbPath = path.join(dataDir, "relayone.sqlite");
const configPath = path.join(dataDir, "relayone.config.json");

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
}

function parseFlag(args, name, fallback) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

function printHelp() {
  console.log(`
RelayOne CLI — Local AI Gateway

Usage:
  relayone start [--port 20128] [--dev] [--tunnel]   Start RelayOne gateway & dashboard
  relayone tunnel [--port 20128]                     Start standalone cloudflared quick tunnel
  relayone status [--port 20128]                     Check running gateway health
  relayone keys list                                 List all API keys and token balances
  relayone keys create <name> <token_limit>          Create a new API key with quota
  relayone keys topup <id> <add_tokens>              Add token quota to an existing key
  relayone reset-password                            Reset admin password back to 123456
  relayone backup <output.json>                      Export SQLite3 data to JSON snapshot
  relayone restore <input.json>                      Restore SQLite3 data from JSON snapshot
`);
}

function openDb() {
  ensureDataDir();
  if (!fs.existsSync(dbPath)) {
    console.error("Database not initialized yet. Run 'relayone start' first.");
    process.exit(1);
  }
  try {
    const BetterSqlite = require("better-sqlite3");
    return new BetterSqlite(dbPath);
  } catch {
    const { DatabaseSync } = require("node:sqlite");
    return new DatabaseSync(dbPath);
  }
}

function startTunnelProcess(port) {
  const check = spawnSync("cloudflared", ["--version"], { shell: false });
  if (check.status !== 0) {
    console.error("[RelayOne] cloudflared binary not found on this machine. Install cloudflared to use --tunnel.");
    return null;
  }
  console.log(`[RelayOne] Starting cloudflared quick tunnel -> http://127.0.0.1:${port}`);
  const cf = spawn("cloudflared", ["tunnel", "--url", `http://127.0.0.1:${port}`, "--no-autoupdate"], {
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const regex = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;
  const onData = (buf) => {
    const match = buf.toString("utf8").match(regex);
    if (match) {
      console.log(`[RelayOne] Tunnel Public URL: ${match[0]}`);
    }
  };
  cf.stdout.on("data", onData);
  cf.stderr.on("data", onData);
  return cf;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = !args[0] || args[0].startsWith("-") ? "start" : args[0];

  if (cmd === "help" || cmd === "--help" || cmd === "-h") {
    printHelp();
    return;
  }

  if (cmd === "start") {
    const port = Number(parseFlag(args, "--port", "20128")) || 20128;
    const useDev = args.includes("--dev");
    const useTunnel = args.includes("--tunnel");
    ensureDataDir();
    const standalonePackaged = path.join(packagedAppDir, "server.js");
    const standaloneLocal = path.join(rootDir, ".next", "standalone", "server.js");
    const nextDistBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
    const baseEnv = {
      ...process.env,
      PORT: String(port),
      HOSTNAME: parseFlag(args, "--host", "0.0.0.0"),
      RELAYONE_DATA_DIR: dataDir
    };

    let server;
    if (!useDev && fs.existsSync(standalonePackaged)) {
      console.log(`[RelayOne] Launching gateway on http://localhost:${port}`);
      console.log(`[RelayOne] Data directory: ${dataDir}`);
      server = spawn(process.execPath, [standalonePackaged], {
        cwd: packagedAppDir,
        stdio: "inherit",
        env: baseEnv
      });
    } else if (!useDev && fs.existsSync(standaloneLocal)) {
      console.log(`[RelayOne] Launching gateway on http://localhost:${port}`);
      console.log(`[RelayOne] Data directory: ${dataDir}`);
      server = spawn(process.execPath, [standaloneLocal], {
        cwd: path.dirname(standaloneLocal),
        stdio: "inherit",
        env: baseEnv
      });
    } else if (fs.existsSync(nextDistBin)) {
      const nextMode = useDev ? "dev" : "start";
      if (!useDev && !fs.existsSync(path.join(rootDir, ".next", "BUILD_ID"))) {
        console.error("[RelayOne] Production build not found. Run 'npm run build' first or use '--dev'.");
        process.exit(1);
      }
      console.log(`[RelayOne] Launching gateway on http://localhost:${port} (${nextMode})`);
      server = spawn(process.execPath, [nextDistBin, nextMode, "-p", String(port)], {
        cwd: rootDir,
        stdio: "inherit",
        env: baseEnv
      });
    } else {
      console.error("[RelayOne] Next.js runtime not found. Please reinstall RelayOne.");
      process.exit(1);
    }

    let cf = null;
    if (useTunnel) {
      setTimeout(() => {
        cf = startTunnelProcess(port);
      }, 2500);
    }

    const shutdown = () => {
      if (cf) cf.kill("SIGTERM");
      server.kill("SIGTERM");
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    return;
  }

  if (cmd === "tunnel") {
    const port = Number(parseFlag(args, "--port", "20128")) || 20128;
    const cf = startTunnelProcess(port);
    if (!cf) process.exit(1);
    process.on("SIGINT", () => {
      cf.kill("SIGTERM");
      process.exit(0);
    });
    return;
  }

  if (cmd === "status") {
    const port = Number(parseFlag(args, "--port", "20128")) || 20128;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const data = await res.json();
      console.log(JSON.stringify(data, null, 2));
    } catch {
      console.error(`[RelayOne] Gateway is not reachable on http://127.0.0.1:${port}`);
      process.exit(1);
    }
    return;
  }

  if (cmd === "reset-password") {
    ensureDataDir();
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync("123456", salt, 64).toString("hex");
    const cfg = {
      passwordSalt: salt,
      passwordHash: hash,
      sessionSecret: crypto.randomBytes(32).toString("hex"),
      defaultPort: 20128,
      defaultLang: "id",
      updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), { mode: 0o600 });
    console.log("[RelayOne] Admin password reset to default: 123456");
    return;
  }

  if (cmd === "keys") {
    const sub = args[1] || "list";
    const db = openDb();
    if (sub === "list") {
      const rows = db.prepare("SELECT id, name, key_value, token_limit, tokens_used, enabled FROM api_keys").all();
      console.table(rows);
      return;
    }
    if (sub === "create") {
      const name = args[2];
      const limit = Number(args[3]);
      if (!name || !Number.isFinite(limit) || limit < 1) {
        console.error("Usage: relayone keys create <name> <token_limit>");
        process.exit(1);
      }
      const id = `key_${crypto.randomBytes(8).toString("hex")}`;
      const keyVal = `r1_sk_${crypto.randomBytes(24).toString("hex")}`;
      const now = new Date().toISOString();
      db.prepare(
        "INSERT INTO api_keys (id, name, key_value, token_limit, tokens_used, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 1, ?, ?)"
      ).run(id, name, keyVal, Math.floor(limit), now, now);
      console.log(JSON.stringify({ id, name, key_value: keyVal, token_limit: Math.floor(limit) }, null, 2));
      return;
    }
    if (sub === "topup") {
      const id = args[2];
      const add = Number(args[3]);
      if (!id || !Number.isFinite(add) || add < 1) {
        console.error("Usage: relayone keys topup <id> <add_tokens>");
        process.exit(1);
      }
      const res = db
        .prepare("UPDATE api_keys SET token_limit = token_limit + ?, updated_at = ? WHERE id = ?")
        .run(Math.floor(add), new Date().toISOString(), id);
      if (res.changes === 0) {
        console.error("API key ID not found");
        process.exit(1);
      }
      console.log(`[RelayOne] Added +${Math.floor(add)} tokens to ${id}`);
      return;
    }
  }

  if (cmd === "backup") {
    const out = args[1] || `relayone-backup-${Date.now()}.json`;
    const db = openDb();
    const snapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      providers: db.prepare("SELECT * FROM providers").all(),
      combos: db.prepare("SELECT * FROM combos").all(),
      api_keys: db.prepare("SELECT * FROM api_keys").all(),
      ip_blacklist: db.prepare("SELECT * FROM ip_blacklist").all(),
      settings: db.prepare("SELECT * FROM settings").all(),
      usage_logs: db.prepare("SELECT * FROM usage_logs ORDER BY id DESC LIMIT 5000").all()
    };
    fs.writeFileSync(path.resolve(out), JSON.stringify(snapshot, null, 2));
    console.log(`[RelayOne] Backup exported to ${path.resolve(out)}`);
    return;
  }

  if (cmd === "restore") {
    const input = args[1];
    if (!input || !fs.existsSync(path.resolve(input))) {
      console.error("Usage: relayone restore <backup.json>");
      process.exit(1);
    }
    const snap = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
    const db = openDb();
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM providers").run();
      db.prepare("DELETE FROM combos").run();
      db.prepare("DELETE FROM api_keys").run();
      db.prepare("DELETE FROM ip_blacklist").run();
      db.prepare("DELETE FROM settings").run();
      for (const r of snap.providers || []) {
        db.prepare(
          "INSERT INTO providers (id, name, type, base_url, api_keys_json, models_json, enabled, last_status, last_checked_at, rr_index, created_at) VALUES (@id, @name, @type, @base_url, @api_keys_json, @models_json, @enabled, @last_status, @last_checked_at, @rr_index, @created_at)"
        ).run(r);
      }
      for (const r of snap.combos || []) {
        db.prepare(
          "INSERT INTO combos (id, name, targets_json, enabled, created_at) VALUES (@id, @name, @targets_json, @enabled, @created_at)"
        ).run(r);
      }
      for (const r of snap.api_keys || []) {
        db.prepare(
          "INSERT INTO api_keys (id, name, key_value, token_limit, tokens_used, enabled, created_at, updated_at) VALUES (@id, @name, @key_value, @token_limit, @tokens_used, @enabled, @created_at, @updated_at)"
        ).run(r);
      }
      for (const r of snap.ip_blacklist || []) {
        db.prepare("INSERT INTO ip_blacklist (ip, reason, created_at) VALUES (@ip, @reason, @created_at)").run(r);
      }
      for (const r of snap.settings || []) {
        db.prepare("INSERT INTO settings (key, value_json) VALUES (@key, @value_json)").run(r);
      }
    });
    tx();
    console.log(`[RelayOne] Restored backup from ${path.resolve(input)}`);
    return;
  }

  printHelp();
}

main();
