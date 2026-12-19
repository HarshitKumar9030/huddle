# Huddle

An open-source virtual campus for schools, bootcamps and communities. Walk across the grounds, see who is around, join a conversation when you choose to, and find the follow-up later in chat.

Huddle ships with a demo campus, **Zenith School of AI**, so a fresh clone runs end to end. Your organisation's name is one setting (`NEXT_PUBLIC_HUDDLE_ORG_NAME`), and the map pipeline builds other campuses from their own art.

> Status: **Milestone 1 done** (explorable campus, light and dark). **Milestone 2 in progress**: data layer, auth primitives and email are built and tested; sign-in screens are next. See [docs/ledger.md](docs/ledger.md).

## Run it

Requirements: Node 22+ (tested on 26.12), pnpm 12, and a Docker runtime (OrbStack or Docker Desktop) for the local services.

```bash
pnpm install
```

```bash
cp .env.example .env.local
```

```bash
pnpm infra:up
```

That starts MongoDB (replica set, port 27027), Redis, Mailpit (catches all mail at http://localhost:8025), S3-compatible storage and a LiveKit media server in development mode, all bound to localhost with throwaway credentials.

```bash
pnpm dev
```

That runs the web app (port 3100) and the world server (port 3101). Open http://localhost:3100 and choose **Enter campus**. Each browser gets its own synthetic *development guest* (for example "Curious Otter"), so two browsers, or a normal and a private window, are two people who can see each other. Development guests are impossible to enable in a production build, where `/campus` shows a sign-in-required state instead.

Sit at a seat and choose **Start here next time** to enter at that seat; if someone is in it, you start at the nearest free seat in the same room. In any room, **Start a call** opens a call for that room, and anyone who walks in sees **Join**. The microphone and camera stay off until you turn them on, and leaving the room leaves the call.

The profile menu has **Edit profile** and, in development only, a **Role** switch (member, moderator, admin) so you can try everything locally. Moderators and admins can start **private** meetings that only invited people hear. Walking into a room with a public meeting lets you hear it before joining. Admins can give a room **music** from a YouTube or Spotify link, which pauses whenever a meeting is audible. **Chat** has room, call and campus-wide channels.

Controls: `WASD` / arrows walk · click or tap to walk · click a chair to sit · `E` sit/stand · `/` or `⌘K` search · `P` places list · `C` recenter · `+`/`−` zoom · `M` minimap · `F` developer overlay · `?` shortcuts · `Esc` closes the top surface.

## Checks

```bash
pnpm assets:check      # map outputs match the vendored sources
pnpm test              # unit tests (world-core, protocol, world server, data, auth, mail)
pnpm test:int          # integration tests against the local services
pnpm routes            # route audit: 11 entrances round trip, every seat
pnpm typecheck
pnpm --filter @huddle/web e2e   # Playwright: Chromium, Firefox, WebKit
```

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js App Router UI. PixiJS world on the client, overlays in accessible React DOM. |
| `apps/world` | Socket.IO world server: the single authority for who is where, seats, spawn and room calls; issues LiveKit grants. |
| `packages/protocol` | Versioned, runtime-validated world messages and the signed entry ticket. |
| `packages/world-core` | Deterministic movement, collision, zones, seats, A* pathfinding, route audit. No browser deps. |
| `packages/campus-map` | Generated, versioned map manifest (do not edit). |
| `packages/ui` | Design tokens (CSS) and motion tokens. |
| `packages/data` | Data model, roles and capabilities, MongoDB repositories and migrations. |
| `packages/auth` | Password policy and Argon2id hashing, tokens, email rules, rate limits. |
| `packages/mail` | Outbound email: Cloudflare Email Sending in production, Mailpit in development. |
| `tools/map-pipeline` | Reproducible asset pipeline, authored collision geometry, sign revisions. |
| `assets/zenith` | Vendored copy of the Zenith V3 campus and V2 avatar inputs, with `SHA256SUMS`. |
| `assets/revisions` | Owner-approved revisions to source art (room signs). |
| `docs` | Ledger, architecture, asset notes, reports. |

Planned and not yet present: `apps/worker`. See [docs/architecture.md](docs/architecture.md).

## Rebuilding the map

```bash
pnpm assets
```

Regenerates `packages/campus-map/generated/campus.map.json` and `apps/web/public/campus/<version>/` from `assets/zenith`. Collision, zones, seats and footprints are authored in `tools/map-pipeline/geometry.mjs`. To change sign text, edit `REVISIONS` in `tools/map-pipeline/signs.py` and run it with Pillow (it refuses to write unless it first reproduces every original sign pixel for pixel).

## Licence

- Code: [MIT](LICENSE).
- Zenith campus art (`assets/`, `apps/web/public/`): [CC BY 4.0](assets/LICENSE.md). Credit "Zenith campus art from Huddle".
- Vendored React Bits components keep their own MIT + Commons Clause licence: see [apps/web/components/vendor](apps/web/components/vendor/SOURCES.md).

Security reports: see [SECURITY.md](SECURITY.md).
