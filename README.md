# Coil & Climb

Coil & Climb is a 3D browser game based on Snakes & Ladders. Play against bots, invite friends to a private room, or build a custom board and host a match on it.

**[Play online](https://coil-and-climb-preview.coil-and-climb.workers.dev)** · **[Play the local-only edition](https://coil-and-climb.pages.dev)**

## What you can play

- **Three biomes** — Rainforest, Snow Fortress, and Volcanic Temple. Each has its own routes, scenery, music, and ambience.
- **Seven modes** — Classic, Chutes, Switchback, Expedition, Party, Expedition Cup, and Daily Trail.
- **Private multiplayer** — Create a room, send a link, and rejoin your seat after a reload. Bots can fill open seats.
- **Board Builder** — Place snakes, ladders, and special tiles. The builder checks route conflicts and generates a share link. Paste that link when creating a room to play on the custom layout with friends.
- **3D controls** — Roll with the button, Space, or by flicking the die. Orbit the board, switch to top view, and zoom with the mouse wheel, a pinch gesture, or the zoom button.
- **Accessibility and settings** — Reduced-motion support, adjustable quality, a software renderer fallback, and separate volume controls for music, effects, and ambience.

## Run locally

Install **Node.js 22 or newer**. From the repository root, run:

```bash
npm ci
npm start
```

Open [http://localhost:4173](http://localhost:4173). If port 4173 is already in use, run `PORT=4180 npm start` and open [http://localhost:4180](http://localhost:4180).

Two browser profiles can test a room on the same local server. The local Node server keeps room state in memory for the lifetime of the process.

## How it works

| Layer | Implementation |
| --- | --- |
| Client | Vanilla JavaScript, HTML, and CSS |
| 3D rendering | Three.js with WebGL2 and a software fallback |
| Game logic | Shared rules for local games and server-validated online turns |
| Online hosting | Cloudflare Workers Free |
| Persistent room state | SQLite-backed Cloudflare Durable Objects |
| Local server | Node.js |

The game server manages turns and stores each room's layout and match state. The Worker validates custom board codes with the same rules used by the Board Builder, so guests load the same layout when joining or reconnecting.

| Path | Purpose |
| --- | --- |
| `dist/` | Browser application, 3D scenes, rules, and assets |
| `worker/` | Room API and Cloudflare Worker entry point |
| `scripts/` | Local server and build scripts |
| `tests/` | Game, renderer, and room regression tests |
| `wrangler.jsonc` | Worker configuration and Durable Object binding |

## Test and build

```bash
npm test
npm run build
```

To generate a local-play-only build for a static host, run `npm run build:static` and publish the contents of `static/`. For online rooms, follow the Cloudflare Workers Free instructions in [DEPLOY.md](DEPLOY.md).

## Credits

See [ASSETS.md](ASSETS.md) and the in-game **Credits** for third-party artwork, audio, and their licences. [Three.js is distributed under the MIT licence](dist/vendor/LICENSE).