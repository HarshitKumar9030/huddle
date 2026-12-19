# Architecture

## Today (Milestone 1)

```mermaid
flowchart LR
  A[assets/zenith<br/>V3 layers, V2 sheets] -->|tools/map-pipeline| M[campus.map.json<br/>versioned manifest]
  A --> P[public/campus/&lt;version&gt;<br/>chunks, sprites, occluders, minimap]
  M --> WC[packages/world-core<br/>step · footFits · findPath · zones · seats]
  WC --> E[apps/web CampusEngine<br/>PixiJS, 60 Hz fixed step]
  P --> E
  E -->|coarse state only| S[(UI store)]
  S --> R[React overlays<br/>place pill, dock, palette, places, minimap]
  R -->|commands| E
```

- **One simulation function** (`world-core/step`) moves a foot collider (10 × 6 px, separate from the 32 × 40 sprite) with sub-stepped, axis-separated sliding. The client runs it at 60 Hz; the world server will run the same function at 20 Hz and become the authority.
- **Pathfinding** is A* over an 8 px navigation grid whose nodes are positions where the foot fits, labelled by connected component, followed by string pulling that only accepts segments the foot can sweep. Blocked targets snap to the nearest open spot with a reason (wall, furniture, obstacle); targets outside the campus fail. `forbiddenRooms` treats full or locked rooms as walls, so a route stops outside the threshold — the hook Milestone 3 will use for capacity.
- **Rendering**: ground+buildings chunks, then one y-sorted container with outdoor sprites, furniture occluder masks and avatars, then overlays (destination marker, F-key debug). Camera follows the feet with exponential smoothing, clamps to the map and snaps to device pixels. Sprites outside the view are culled.
- **React never updates per frame.** The engine writes to a small external store only when something visible changes (zone, seat prompt, route, notice); the name tag and minimap are written directly.

## Target (Milestones 2–8)

```mermaid
flowchart LR
  B[Browser] -- HTTPS --> W[apps/web<br/>Next.js: auth, HTTP API, UI]
  B -- Socket.IO + short-lived ticket --> WO[apps/world<br/>single campus owner]
  B -- WebRTC --> LK[LiveKit SFU<br/>embedded TURN]
  W --> DB[(MongoDB)]
  W --> RD[(Redis)]
  WO --> RD
  WO --> DB
  W -. grants .-> LK
  LK -. signed webhooks .-> W
  WK[apps/worker<br/>outbox, notifications, Slack, cleanup] --> DB
  WK --> RD
  W --> S3[(private object storage)]
```

Shared code: `packages/protocol` (versioned, runtime-validated payloads and error codes), `packages/world-core` (this milestone), `packages/data` (schemas, migrations, repositories), `packages/ui` (tokens, primitives).

The world process owns movement, room membership, occupancy and seats with a single writer per campus; scaling beyond one process requires leases first. Campus room, conversation, media room and chat channel stay four separate concepts with separate authorization.
