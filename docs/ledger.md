# Implementation ledger

## Milestone 1 · explorable campus — complete (2026-12-18)

**Last passing commands** (all run on macOS 27.2, Apple silicon, Node 26.12, pnpm 12.14):

| Command | Result |
|---|---|
| `pnpm assets:check` | 412 vendored source files match; composite reproduces `zenith.png`; 383 outputs up to date (`zenith-3.1-fd812268e4`) |
| `pnpm --filter @huddle/world-core test` | 18 / 18 passed |
| `pnpm routes` | PASS — 11/11 entrances round trip, 465/465 seats reachable with a stand-up spot, gate arch out and back ([report](reports/route-audit.md)) |
| `pnpm -r typecheck` | clean |
| `pnpm --filter @huddle/web build` | passes; production `/campus` and `/` fail closed (checked with `next start`) |
| `playwright --project=chromium` | 13 / 13 passed |
| `playwright --project=webkit` | 11 passed, captures skipped by design |
| `playwright --project=firefox` | **not run**: Playwright's Firefox 162 build fails to launch on this machine (macOS reports a broken code signature on Nightly.app; reinstall did not help) |

**Evidence**: `artifacts/screenshots/m1/` — gate, fountain, Pod 2 seated, LeCun seated, Innovation Lab lounge, places panel, 375 / 768 / 1366 / 1920 px.

**Measured in the in-app browser** (development build, not a benchmark): ~120 fps at 1366 × 860 on an Apple-silicon laptop; gate → Pod 2 walked in 8.7 s versus 8.5 s simulated.

### Decisions

- Leighton is displayed and signed **LeCun**, Bencho **Bengio** (owner, 2026-12-18). IDs `leighton`, `bencho` unchanged; signs revised via `assets/revisions/signs`.
- Collision at 4 px, navigation at 8 px, foot collider 10 × 6 px, walk speed 210 px/s, client fixed step 60 Hz.
- Chairs and beanbags are walkable seat anchors; everything else in a room blocks. 30 office/lab workstations and 15 lounge seats are audited in addition to the 420 capacity-defined seats.
- The area outside the fence is walkable only on the path beneath the gate, so the arch can be verified and a click outside the fence reports “outside the campus”.
- Web app relaxes `noUncheckedIndexedAccess` only because the vendored ReactBits file cannot be edited; `world-core` keeps it.

### Open risks

- Firefox unverified (see above); real Safari and real mobile hardware unverified (WebKit engine only).
- No performance numbers on a representative phone; 60 fps / 30 fps acceptance goals are not measured yet.
- ✅ Licences decided 2026-12-19: code MIT, Zenith art CC BY 4.0. Published at github.com/HarshitKumar9030/huddle.
- ReactBits (MIT + Commons Clause) allows use inside an application but not redistributing the components on their own; they stay in `vendor/` under their own licence, excluded from the MIT grant.
- Seat occupancy is single-player; reservations, capacity enforcement and multi-user state arrive with the world server (Milestone 3). `forbiddenRooms` in `findPath` is the hook for “stop outside a full room”.
- Nothing is committed to Git yet.
- ReactBits now supplies 7 vendored components (see `apps/web/components/vendor/SOURCES.md`).
- Sound has been verified as wired (state, prefs, no console errors) but not listened to by a person; levels may need tuning by ear.

### Next runnable step — Milestone 2 (identity and membership)

1. ✅ `docker-compose.yml` running on OrbStack: MongoDB rs0 (port 27027), Redis, Mailpit, SeaweedFS S3; all healthy.
2. ✅ (pure parts) `packages/data` model, capabilities and index specs; `packages/auth` primitives. ✅ migration runner, repositories and 9 integration tests also done. Original scope: users, identities (unique provider + subject), memberships (unique workspace + user), invitations, sessions, avatar configurations; migrations and indexes.
3. Email + password (Argon2id), verified sign-up, reset tokens (hashed, single use, expiring), session revocation, rate limits; Google OAuth behind configuration; no automatic account merge.
4. One-time `pnpm admin:seed` command; role capabilities; suspension that revokes sessions immediately.
5. Onboarding: preferred name, avatar workshop on `avatar.mjs` (validated appearance + generator version), device lobby with camera/mic off and “enter silently”.
6. Replace the development identity on `/campus` with the real session; keep the dev adapter labelled and production-impossible.

## Decisions 2026-12-19
- Auth is **credential only** (email + password) for now; Google sign-in is out of scope until the owner asks.
- Chat must be **real time**, not polled: a WebSocket service (Socket.IO with the Redis adapter, already in compose) fans messages out the moment they are stored.
- Meetings follow a Gather-like model; the owner will share reference screenshots before Milestone 4 work starts.
- **Calls are per room** (owner, 2026-12-19): anyone in a room can start its call or join a running one; leaving the room leaves the call. The world server decides membership, LiveKit carries the media.
- **Start seat** is a preference kept in the browser (`localStorage`) until accounts exist; the server always decides the actual spawn and falls back to the nearest free seat in the same room.
- **Roles** (owner, 2026-12-19): admin, moderator, member. Only admins choose room music; admins and moderators may start private meetings. Roles are carried in the signed world ticket.
- **Private means invited**: seniority alone does not let anyone overhear a private meeting.
- Room music stores provider, kind and id only (parsed from YouTube and Spotify links); embeds use youtube-nocookie and Spotify's embed host.
- Release-age policy kept: `livekit-server-sdk` pinned to 2.20.2 instead of excusing a day-old 2.21.0.
