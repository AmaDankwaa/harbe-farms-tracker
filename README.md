# Harbe Farms Tracker

Offline-first farm management app for Harbe Farms: crops / hydroponics, poultry, fish hatchery and
grow-out, inventory, staff, payroll, targets, reports and client receipts.

Built with React 19, TypeScript and Vite 7. Data lives in the browser (offline first); an optional
Cloudflare Worker in `worker/` adds Google sign-in, email OTP passwords, owner recovery and
multi-device sync.

## Requirements

- Node.js 20+ (developed on Node 24) and npm

## Install and run

```bash
npm ci          # install exact dependencies from package-lock.json
npm run dev     # dev server on http://localhost:5173
```

## Build

```bash
npm run typecheck   # tsc --noEmit
npm run build       # tsc --noEmit && vite build  ->  dist/
npm run preview     # serve the production build locally
```

The frontend works on its own, fully offline, with no environment variables set.

## Environment variables

### Frontend (Vite — read at build time from `.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth **Web** Client ID used by “Sign in with Google”. Must match `GOOGLE_CLIENT_ID` on the server. |
| `VITE_MASTER_OWNER_PIN` | Fallback Master PIN for owner lockout recovery (default `HARBE-MASTER-2026`). The server-side `MASTER_OWNER_PIN` takes precedence; this one is baked into the client bundle. |
| `VITE_MASTER_FARM_NAMES` | Comma-separated farm names that the Master PIN unlocks (default `harbe`). |
| `VITE_PLAY_STORE_URL` | Play Store listing link shown on staff invites. |
| `VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` | Optional comma-separated extra hostnames the Vite dev server may be reached on (needed behind a proxy or preview tunnel). |

### Worker (`worker/` — Cloudflare Worker environment)

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth Web Client ID verified on the server for ID tokens. |
| `MASTER_OWNER_PIN` | Master PIN the server checks for owner lockout recovery (keep it secret). |
| `MASTER_FARM_NAMES` (optional) | Farm names the Master PIN unlocks. |
| `FARM_NAME` | Display name returned to the app. |
| `RESEND_API_KEY` | Resend API key used to send password-reset OTP emails. |
| `MAIL_FROM` | From address for those OTP emails. |
| `DB` (binding) | D1 database holding accounts and the shared farm document. |
| `ASSETS` (binding) | Static asset binding that serves the built frontend. |

Without the Worker, sign-in, OTP email and cross-device sync are unavailable; everything else runs
locally.

## Project layout

```
src/            React app (components, storage, sync, reports, receipts, payroll)
worker/         Optional Cloudflare Worker: auth, Google token check, sync, email OTP
public/         Static assets (icon, web manifest, service worker)
```
