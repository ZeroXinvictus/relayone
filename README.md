<div align="center">
  <img src="public/logos/relayone.png" alt="RelayOne Logo" width="84" height="84" />
  <h1>RelayOne</h1>
  <p><strong>Self-hosted AI Gateway, Token Quota Manager &amp; Real-Time Routing Control Plane</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Next.js-14.2-14161B?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 14" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-14161B?style=flat-square&logo=typescript&logoColor=8E9DB5" alt="TypeScript" />
    <img src="https://img.shields.io/badge/SQLite3-WAL-14161B?style=flat-square&logo=sqlite&logoColor=34D399" alt="SQLite WAL" />
    <img src="https://img.shields.io/badge/Three.js-0.170-14161B?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
    <img src="https://img.shields.io/badge/Docker-Ready-14161B?style=flat-square&logo=docker&logoColor=8E9DB5" alt="Docker Ready" />
    <img src="https://img.shields.io/badge/License-MIT-14161B?style=flat-square&color=34D399" alt="MIT License" />
  </p>
</div>

<p align="center">
  <img src="public/preview.png" alt="RelayOne Dashboard Preview" width="100%" />
</p>

---

**RelayOne** is a self-hosted local AI gateway that unifies OpenAI-compatible and Anthropic-compatible APIs behind one endpoint. Route requests across multiple upstream providers with automatic combo fallbacks, enforce per-key token quotas and RPM limits, compress noisy tool outputs before they hit paid APIs, and inspect live traffic through a real-time Server-Sent Events (SSE) stream and 3D routing topology.

## Architecture

```mermaid
flowchart LR
  C["Clients & Coding Agents<br/>(Claude Code, Cursor, Cline, Codex, Hermes)"] --> G["RelayOne Gateway<br/>/v1/chat/completions · /v1/messages"]
  G --> S["RTK Token Saver &<br/>Efficiency Modes"]
  S --> K["Token Cache &<br/>Quota / RPM Guard"]
  K --> R["Combo Fallback &<br/>Key Round-Robin + Cooldown"]
  R --> P1["OpenAI / DeepSeek / Groq / xAI"]
  R --> P2["Anthropic / Gemini / Mistral / OpenRouter"]
  R --> P3["Custom OpenAI-Compatible Endpoints"]
  G -.->|"Live SSE (/api/admin/events)"| UI["Dashboard · 3D Topology · Debug Inspector"]
```

## Key Features

- **Bidirectional OpenAI & Anthropic Gateway**: Serve `/v1/chat/completions`, `/v1/messages`, and `/v1/models` with streaming SSE translation across 8 built-in providers plus unlimited custom endpoints and one-click **Fetch Models**.
- **Combos & Auto-Fallback**: Chain multiple providers and models under one alias with per-target **Thinking Level** (`off`, `low`, `medium`, `high`), automatic upstream key rotation, and HTTP `429`/`5xx` auto-cooldown.
- **True Real-Time SSE & 3D Topology**: Authenticated `/api/admin/events` SSE stream pushes live `gateway_request` events straight to the dashboard and fires real-time 3D routing pulses in Three.js along the exact active provider path.
- **RTK Token Saver & Output Efficiency Modes**: Strips ANSI escape codes, collapses repetitive tool/log lines, truncates oversized diffs before forwarding upstream, and reports saved tokens via `x-relayone-saved-tokens`. Includes toggleable **Terse (Caveman)** and **Minimal (YAGNI)** output modes.
- **Request/Response Debug Inspector**: Optional SQLite payload logging with automatic API key redaction (`[REDACTED_KEY]`), 8 KB payload capping, and full combo `fallback_trace` inspection from the Overview log table.
- **API Key Governance & Public Balance Check**: Enforce token quotas, expiration dates, per-key RPM rate limits, model whitelists, IP blacklists, Telegram/Discord low-quota & provider-down webhooks, and a public `/check` balance portal.
- **Built-in Coding Agent Setup**: Copy-ready configurations for **Claude Code**, **Cursor**, **Cline**, **Codex CLI**, **Windsurf**, **OpenCode**, and **Hermes Agent**.
- **Zero-Config Public Exposure**: Built-in `cloudflared` quick tunnel manager (`--tunnel`) plus one-click JSON backup/restore, CSV log export, and SQLite log retention pruning.

## Quick Start

### Option 1: Docker Compose (Recommended)

```bash
git clone https://github.com/ZeroXinvictus/relayone.git
cd relayone
docker compose up -d --build
```

RelayOne listens on `http://localhost:20128` with persistent SQLite storage mounted at `./data`.

### Option 2: Local Node.js & CLI

Requires **Node.js 18+** (Node 20 LTS recommended).

```bash
npm install
npm run build
node bin/relayone.js start --port 20128
```

Start with an automatic Cloudflare quick tunnel (requires `cloudflared` installed):

```bash
node bin/relayone.js start --port 20128 --tunnel
```

### Default Admin Login

- **Dashboard URL**: `http://localhost:20128`
- **Public Key Check**: `http://localhost:20128/check`
- **Default Password**: `123456` (change immediately in **System → Change Password**, or set `RELAYONE_DEFAULT_PASSWORD` before first boot)

## Gateway API Reference

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/v1/chat/completions` | `POST` | OpenAI-compatible chat completions (JSON & SSE streaming) |
| `/v1/messages` | `POST` | Anthropic-compatible messages API (JSON & SSE streaming) |
| `/v1/models` | `GET` | Unified list of enabled provider models and combo aliases |
| `/api/check-key` | `GET` / `POST` | Public API key quota, remaining tokens, and usage check |
| `/api/health` | `GET` | Lightweight healthcheck for Docker and reverse proxies |
| `/api/admin/events` | `GET` | Authenticated Server-Sent Events stream for live telemetry |

### Example Request

```bash
curl http://localhost:20128/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer r1_sk_YOUR_API_KEY" \
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "Hello from RelayOne"}]
  }'
```

Response headers include `x-relayone-cache` (`HIT` / `MISS`), `x-relayone-provider`, and `x-relayone-saved-tokens`.

## CLI Commands

```bash
node bin/relayone.js start [--port 20128] [--dev] [--tunnel]
node bin/relayone.js tunnel [--port 20128]
node bin/relayone.js status [--port 20128]
node bin/relayone.js keys list
node bin/relayone.js keys create "Team Key" 100000
node bin/relayone.js keys topup <key_id> 50000
node bin/relayone.js reset-password
node bin/relayone.js backup backup.json
node bin/relayone.js restore backup.json
```

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `20128` | HTTP listen port |
| `RELAYONE_DATA_DIR` | `./data` | Directory for SQLite database and hashed admin config |
| `RELAYONE_DEFAULT_PASSWORD` | `123456` | Initial admin password used on first boot |

## Security Notes

- Admin passwords are stored with per-instance `scrypt` salt + timing-safe comparison; sessions use HMAC-SHA256 `HttpOnly` `SameSite=Strict` cookies.
- Upstream provider URLs are validated against SSRF / cloud metadata targets on creation, health checks, gateway forwarding, and backup restore.
- Debug Inspector automatically redacts `sk-...` and `r1_sk_...` tokens before saving payloads to SQLite.
- Never commit `data/`, `.env*`, or `relayone-backup-*.json` files (all ignored by default in `.gitignore`).

## License

Released under the [MIT License](LICENSE).
