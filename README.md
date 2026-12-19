# Huddle

[![License MIT](https://img.shields.io/badge/code-MIT-3260dc)](LICENSE)
[![Node.js 22 or newer](https://img.shields.io/badge/Node.js-22%2B-31734c?logo=nodedotjs&logoColor=white)](package.json)
[![pnpm 12](https://img.shields.io/badge/pnpm-12-a45a08?logo=pnpm&logoColor=white)](package.json)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-17172a?logo=nextdotjs)](apps/web/package.json)
[![PixiJS 8](https://img.shields.io/badge/PixiJS-8-b61f70)](apps/web/package.json)

**An open-source virtual campus for schools, bootcamps and communities.** Walk to a classmate’s desk, join a room call, or leave a question in chat for the next study session.

[Quick start](#quick-start) · [Controls](#controls) · [Architecture](docs/architecture.md) · [Development checks](#checks) · [License](#licence)

![Huddle landing page with pixel avatars and the illustrated Zenith campus entrance](artifacts/landing/hero1536.png)

## Explore Zenith School of AI

The included campus has **11 rooms and 465 seats**. Bring a class to LeCun, Bengio or Hinton, study in one of four focus pods, or meet friends in the Innovation Lab lounge. The Neural Lab, Makers Lab and main office share the same walkable map.

| Meet at the lotus fountain | Join a room call |
| --- | --- |
| ![Fountain Court and the campus minimap](artifacts/lotus-court.png) | ![A room call above the classroom desks](artifacts/screenshots/m4/01-call-a.png) |
| **Find a classmate** | **Queue music for a room** |
| ![People panel showing who is free](artifacts/screenshots/m4/08-people.png) | ![Room music queue with playback settings](artifacts/screenshots/m4/09-music-queue.png) |

- **Make a desk yours.** Sit down and choose **Start here next time**. If someone takes that seat, Huddle finds the nearest free one in the same room.
- **Talk on your terms.** You can hear a public call when you enter the room. Your microphone and camera stay off until you turn them on. Leaving the room ends your participation.
- **Choose your audience.** Send a message to the room, the current call or the whole campus. Moderators and admins can host invite-only meetings.
- **Set the soundtrack.** Admins can add YouTube or Spotify links. Music pauses when a meeting is audible.

## Quick start

Install Node.js 22 or newer, pnpm 12 and a Docker runtime with Compose. From a fresh clone, run these commands in the repository root.

```bash
pnpm install
cp .env.example .env.local
pnpm infra:up
pnpm dev
```

Open [Huddle](http://localhost:3100) and choose **Enter campus**. To try a call by yourself, open a private window, walk both guests into the same room, then choose **Start a call** in one window and **Join** in the other.

**Development guests are local only.** The profile menu lets you edit your avatar and switch between member, moderator and admin roles for testing. Production builds require sign-in and reject guest tickets.

The web app runs on port 3100 and the world server on 3101. Docker starts MongoDB on port 27027, Redis, [Mailpit](http://localhost:8025), S3-compatible storage and LiveKit with local development credentials.

To rename the school, set `NEXT_PUBLIC_HUDDLE_ORG_NAME` in `.env.local` and restart the web app. To change the campus itself, see [Rebuilding the map](#rebuilding-the-map).

## Deploy

To run Huddle for a school on one Linux server (HTTPS, email sign-in, calls and backups), follow [docs/deploy-vm.md](docs/deploy-vm.md). People sign in with an emailed link. Owners manage members, roles and invitations in the ops panel at `/ops`.

## Controls

| Action | Keys or pointer |
| --- | --- |
| Walk | WASD, arrow keys, click or tap |
| Sit or stand | E or click a chair |
| Search | / or ⌘K |
| Places and minimap | P and M |
| Recenter and zoom | C, + and − |
| Shortcuts and developer overlay | ? and F |
| Close the current panel | Esc |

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
| `assets/revisions` | Revised room signs, interiors and outdoor artwork. |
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
