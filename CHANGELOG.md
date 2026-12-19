# Changelog

## 0.3.0 — 2026-12-19 · profiles, roles, room audio, chat, new landing

- **Edit profile**: change your display name and avatar from the profile menu; everyone sees it at once (development guests keep it on this browser until accounts exist).
- **Roles**: admin, moderator and member travel in the signed ticket, never from the browser. A development-only role switch in the profile menu lets you try each; production refuses it.
- **Private meetings**: admins and moderators can start an invite-only meeting and invite more people from the call. Others in the room see that one is on and hear nothing; the server never issues them media access.
- **Hear the room**: walking into a room with a public meeting (or a private one you're invited to) plays it, listen-only, until you join or leave. The sound toggle covers it.
- **Room music**: admins set a YouTube or Spotify link per room; the server keeps only provider, kind and id, and stores it in MongoDB (memory in development without it). It plays when no meeting is audible, pauses for meetings, and anyone can turn it off on their own device. Spotify needs a click to play (its embeds can't autoplay).
- **Chat**: room, call and campus-wide channels over the existing live connection, rate limited, with an unread badge. Messages are not stored yet; persistence arrives with the chat milestone.
- **Full-screen calls**: expand the tile strip into a grid that fills the window, Esc to return.
- **Landing page** rebuilt: headline and live campus preview with Campus, Meetings and Chat scenes that play through on their own, a features grid and an open-source section. No ratings or awards are claimed.
- **Theme switch**: the sun and moon now morph into each other; the squiggle wipe still carries the page change.

## 0.2.0 — 2026-12-19 · live campus, start seats, room calls

- **World server** (`apps/world`, Socket.IO): one authority for position, room, seats, spawn and calls. The browser proposes; the server checks speed and walls and corrects. Movement fans out at 10 Hz; a reconnect within a minute resumes where you were; a newer tab replaces an older one. Positions are kept in memory only, never recorded.
- **Entry ticket**: the web server signs a two-minute HMAC ticket; the world server trusts nothing else about who you are. Development guests (one per browser, synthetic names) are refused in production.
- **Start seat**: sit anywhere and choose *Start here next time*. If the seat is taken when you arrive, you start at the nearest free seat in the same room, then anywhere on campus, and you are told why. The profile menu shows your start seat and can reset it.
- **Other people**: avatars, name tags and seats appear live; occupied seats can't be taken; the room chip counts the real number of people.
- **Room calls** (LiveKit): *Start a call* in any room; people in the room see who is on it and *Join*. Tiles show avatar or camera, speaking bars and screen share. Mic and camera are off until clicked. Media grants last ten minutes and are only issued to someone standing in that room; walking out takes you off the call on the server and in LiveKit.
- Local LiveKit in development mode added to compose. New variables in `.env.example`.

## 0.1.5 — 2026-12-19 · campus polish

- Dock: Places and Map are one switch with a sliding pill; the side slot hands off between the list and the map with motion instead of snapping. Sound no longer looks like a selected tab.
- Map: breathing "you" dot, the room you are in washed in accent, the rest of your walk as a marching dashed line to a bobbing pin, hover ring and click ripple; enters and leaves like a panel. Reduced motion keeps the information without the movement.
- No focus outlines anywhere; keyboard focus shows as a surface step on controls and an underline on links.
- Profile menu replaces the development chip (account card, shortcuts; edit profile and sign out arrive with sign-in).
- Room card: name rises word by word, a line written for each room, then audio and capacity chips.

## 0.1.4 — 2026-12-19 · open source

- Huddle is a general product; the organisation is configuration (`NEXT_PUBLIC_HUDDLE_ORG_NAME`), with Zenith School of AI as the bundled demo campus. Mail templates take the organisation name.
- Licences: code MIT, Zenith art CC BY 4.0, vendored React Bits keeps MIT + Commons Clause. Added `SECURITY.md`.

## 0.1.3 — 2026-12-19 · local services, database layer

- Local services run on **OrbStack** (`pnpm infra:up`): MongoDB 8.2 replica set `rs0`, Redis 8.4, Mailpit, and **SeaweedFS 4.05** for S3 (MinIO no longer publishes community images). All loopback only, all credentials synthetic.
- Compose MongoDB listens on **27027** inside and outside the container, so it never collides with a Homebrew `mongod` on 27017 and the replica-set address works from both sides.
- `@huddle/data/mongo`: `connect`, idempotent `migrate` (never drops; `pnpm db:migrate`), and repositories: users (normalized unique email), identities (no merge), memberships (one per workspace), transactional suspension (status + epoch bump + session revocation + audit), hashed sessions with idle and absolute expiry and epoch checks, atomic single-use tokens (newer token retires older), invitations bound to a verified matching email.
- `pnpm test:int`: 9 integration tests on a throwaway database per run.
- **`@huddle/mail`**: Cloudflare Email Sending REST adapter (production, sender must be on `mail.getpier.dev`), Mailpit SMTP adapter (development only), fail-closed selection from env, provider errors mapped to retryable / not, token never in messages. Templates for email verification, password reset and invitations (one button, link also as text, no images or tracking). 15 unit tests (Cloudflare mocked) and a real delivery check through Mailpit.

## 0.1.2 — 2026-12-19 · dark mode, Milestone 2 foundations

- **Dark mode**: night tokens (surfaces step up in lightness; `--accent` lightened to `#8aa2ff` for AA text on dark paper; `--accent-fill` keeps button fills at `#3b63f0` with white text). Follows the system until the person picks; the choice persists; a boot script in `<head>` sets the class before first paint, so no flash.
- **Night campus**: in dark mode the Pixi world gets a multiply dusk shade, additive lamp halos and ground pools on all 40 lanterns, a warm soft-edged wash inside every room (lights on), and a small light that follows you. Minimap and room thumbnails dim to match.
- **Squiggle wipe** (`lib/theme-wipe.ts`): switching theme sends three bands up from the bottom (Zenith blue, soft blue, then the new paper), each clipped by a wavy polygon on a 4 px staircase that wriggles as it climbs; the theme flips once the paper covers the screen, then the cover fades in 250 ms. Instant under reduced motion; double clicks are ignored while it runs.
- Theme toggles: dock button, palette command, arrival page (top right). Arrival Grainient, ShinyText and ClickSpark use night colours; the art dims to dusk.
- **`@huddle/data`**: documents (workspaces, users, identities, memberships, invitations, sessions, one-time tokens, avatar configs, audit), role capabilities with `can` / `canManage` (suspended members can do nothing, no self-management, last owner kept, no granting at or above your own role), MongoDB index specs (unique provider+subject, unique workspace+user, TTL expiry). 10 tests.
- **`@huddle/auth`**: password policy (12–128 characters, length over composition, common and email-name rejection), Argon2id at 19 MiB / t=2 / p=1 with constant-time failure for OAuth-only accounts, 256-bit tokens stored only as SHA-256, single-use and expiry checks, email normalization and domain allow-list, fixed-window rate limits with a pluggable store. 11 tests.

## 0.1.1 — 2026-12-19 · feel pass, arrival page, Milestone 2 start

- **Sound**: synthesized WebAudio cues (`apps/web/lib/sfx.ts`), no audio files. Cues: tap, open/close, switch, marker, footsteps on contact frames, sit/stand, room enter/leave, arrival chime, error, zoom. Silent until the first gesture; mute (dock button, palette) and footsteps switch persist per browser; per-sound rate limits.
- **World motion**: eased zoom between steps, intro camera settle on load, avatar fade-in, footstep dust, sit/stand squash, marker pop with pin and refusal shake, arrival ripple. All skipped under reduced motion.
- **HUD motion**: room title card on entry, capacity pill pop, zoom value text swap, icon swap on the sound toggle, rotating tips with a walking avatar on the loading screen.
- **Motion tokens** realigned to the transitions.dev scale: surface curve `cubic-bezier(0.22, 1, 0.36, 1)`, `ease-in-out` for swaps, bounce `(0.34, 1.36, 0.64, 1)` for entrances only; places panel closes at 350 ms (was 150), toasts close at 350 ms, panel reveal gains a 2 px blur, stagger capped at 6 items × 40 ms.
- Removed the "Zenith School of AI" eyebrow and the sparkle mark from the place pill, the "Huddle" kicker on the arrival page; no eyebrow on the room card.
- **Arrival page** rebuilt with vendored ReactBits (unedited, restyled from outside): Grainient sky panel, BlurText title, RotatingText line, Magnet CTA, ShinyText note, ClickSpark feedback, CountUp stats (rooms, seats, focus pods) read from the map manifest as a plain row under the button: no card backgrounds, no pointer-following spotlight (SpotlightCard removed). Pixel students walk the gate paths over a slightly tilted campus card and pop speech bubbles.
- **Milestone 2**: `docker-compose.yml` (MongoDB replica set, Redis, Mailpit, MinIO; health checks; loopback only), `pnpm infra:up` / `infra:down`, local service variables in `.env.example`.

## 0.1.0 — 2026-12-18 · Milestone 1: explorable campus

- pnpm workspace: `apps/web`, `packages/world-core`, `packages/campus-map`, `packages/ui`, `tools/map-pipeline`.
- Reproducible asset pipeline with source checksums, composite verification against `zenith.png`, chunks, y-sorted outdoor sprites, 637 furniture occluder masks, authored 4 px collision, zones, thresholds, 465 seats (420 capacity-defined), landmarks, minimap and thumbnails. Map version `zenith-3.1-fd812268e4`.
- Sign revision: Leighton → **LeCun**, Bencho → **Bengio** (display and signs; IDs unchanged), rendered pixel-compatible with the original plaques.
- `world-core`: deterministic movement with normalized diagonals and sub-stepped wall sliding, A* with component labels and safe snapping, zones, seat and stand-up helpers, path walker used by tests and the audit.
- Route audit: 11/11 entrances round trip from the gate, 465/465 seats reachable with a stand-up spot, gate arch passable.
- Web client: PixiJS world, smooth pixel-aligned camera, WASD/arrows, click and tap to walk, click a chair to sit, touch joystick, zoom, recenter, collapsible minimap, command palette, places list (screen-reader alternative), seat prompt, destination marker with failure reasons, F-key developer overlay, loading/error/reload states, map-version reload guard, labelled development identity that fails closed in production.
