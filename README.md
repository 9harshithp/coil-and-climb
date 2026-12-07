<div align="center">

<img width="100%" src="docs/media/banner.png" alt="Coil & Climb — a 3D Snakes & Ladders game"/>

# 🎲 Coil & Climb

### 3D Snakes & Ladders with Private Multiplayer

**Play with friends, race the CPU, or build a board of your own.**

[![Play Online](https://img.shields.io/badge/Play_Online-Launch_Game-B9873D?style=for-the-badge&logo=cloudflare&logoColor=white)](https://coil-and-climb-preview.coil-and-climb.workers.dev)
[![Local Play](https://img.shields.io/badge/Local_Play-Cloudflare_Pages-245645?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://coil-and-climb.pages.dev)
[![Three.js](https://img.shields.io/badge/3D-Three.js-24292F?style=for-the-badge&logo=threedotjs&logoColor=white)](#technology-stack)
[![Room Storage](https://img.shields.io/badge/Room_Storage-SQLite_Durable_Objects-0F80CC?style=for-the-badge&logo=sqlite&logoColor=white)](#system-architecture)
[![Release Tests](https://img.shields.io/badge/Release_Tests-50_Passing-2E7D32?style=for-the-badge)](#automated-testing)

</div>

---

## 🎬 Application Showcase

<div align="center">

[![Rainforest board with 3D snakes, ladders, and player figures](docs/media/rainforest.jpg)](https://coil-and-climb-preview.coil-and-climb.workers.dev)

*The Rainforest board with animated player figures, raised ladders, and a river backdrop.*

[![Launch Game](https://img.shields.io/badge/Launch_Game-Play_Now-B9873D?style=for-the-badge&logo=cloudflare&logoColor=white)](https://coil-and-climb-preview.coil-and-climb.workers.dev)

### Watch the Gameplay Demo

[Watch the 36-second recording](docs/media/gameplay-demo.mp4) · *CPU turn recovery, shared squares, and a private room invite.*

</div>

| Snow Fortress | Volcanic Temple |
|---|---|
| ![Snow Fortress with ice chutes and snowy terrain](docs/media/snow-fortress.jpg) | ![Volcanic Temple with lava and a dark stone board](docs/media/volcanic-temple.jpg) |

## 📌 Project Overview

Coil & Climb brings a tabletop game into the browser with three 3D biomes, animated figures, and a tactile die. Players can play locally, challenge the CPU, or invite friends to a private online room. Board Builder layouts can be shared as links and used in online matches.

The project combines browser rendering, a shared rules engine, and server-validated multiplayer. The multiplayer build runs on Cloudflare Workers Free and stores room state in SQLite-backed Durable Objects.

### ✨ Recent Additions
- **2D Die & Smooth Zoom:** Crisp head-on 2D die face plus smooth mouse-wheel, pinch-to-zoom, and button zoom across all three biomes.
- **Expressive Pawn Reactions:** Same-square turf fights (`⚔️ 💥 🥊`), ladder/snake opponent reactions (`😄` / `😢`), and a winner-kicks-loser throne capture finale (`👑`).
- **Online Multiplayer Polish:** WebSocket `/ws` sync with HTTP fallback, host **Play again** rematch, 1-tap reaction bar (`😄 👏 😱 🥊 🔥`), live AFK bot countdown, and custom Board Builder rooms.
- **Global Daily Trail Leaderboard & PWA:** SQLite-backed daily top scores (`/api/daily`), local win/match stats, and installable PWA (`manifest.json` + `sw.js`).

## 🌍 Biomes

| Board | Environment | Route presentation |
|---|---|---|
| 🌿 **Rainforest** | Layered forest, river, waterfall, and wooden bridge | Animated snakes and raised ladders |
| ❄️ **Snow Fortress** | Snowy peaks, pines, a frozen stream, and torch-lit fortress | Carved ice chutes |
| 🌋 **Volcanic Temple** | Basalt ridges, carved temple, lava, smoke, and embers | Snakes and ladders against a dark stone board |

## 🎮 Game Modes

| Mode | How it plays |
|---|---|
| **Classic** | Reach square 100 by exact roll. A six earns another turn. |
| **Chutes** | Slide down chutes in place of snakes. |
| **Switchback** | Spring tiles move a pawn ahead. |
| **Expedition** | Each player has one grappling hook to stop a slide. |
| **Party** | Special tiles add swaps, shortcuts, and split rolls. |
| **Expedition Cup** | Play across all three biomes and carry points between rounds. |
| **Daily Trail** | Take on a solo UTC challenge with a shared board and roll sequence and a best score saved on your device. |

## 🚀 Game Features

| Feature | In-game experience |
|---|---|
| **Private rooms** | Invite friends with a link or room code, fill empty seats with bots, and resume a saved seat after reloading. |
| **Custom online boards** | Build a layout, copy its share link, and paste it when hosting. Every player receives the same saved layout and biome. |
| **Character selection** | Rotate a 3D preview before choosing from six figures. |
| **Dice and motion** | Flick the die, click Roll, or press Space. The die settles on the roll result, then the pawn walks square by square. |
| **Camera controls** | Orbit, switch to top view, zoom with the mouse wheel or pinch, and pan while zoomed on all three biomes. |
| **Match highlights** | Replay the biggest climb, worst slide, or winning roll. |
| **Audio and settings** | Distinct biome loops, separate music/effects/ambience controls, mute, Normal and Fast speeds, Low and High quality, and reduced-motion support. |

---

## 💻 Technology Stack

<a id="technology-stack"></a>

<div align="center">

<img src="docs/media/tech-stack.png" alt="JavaScript, HTML, CSS, Three.js, Node.js, Cloudflare, and SQLite"/>

</div>

| Layer | Technology |
|---|---|
| Frontend | Vanilla JavaScript, HTML, and CSS |
| 3D rendering | Three.js with WebGL2 and a software renderer fallback |
| Audio | Web Audio API and bundled MP3 assets |
| Game engine | Shared JavaScript rules for local and online turns |
| Online backend | Cloudflare Workers with an HTTP room API |
| Room storage | SQLite-backed Cloudflare Durable Objects |
| Local runtime | Node.js and npm |
| Verification | Node.js test runner and Playwright browser checks |

## 🏗️ System Architecture

<a id="system-architecture"></a>

```mermaid
flowchart TB
    UI["Browser game"] --> Render["Three.js renderer"]
    UI --> Rules["Shared game rules"]
    UI -->|HTTPS room actions| Worker["Cloudflare Worker"]
    Worker -->|Validates turns and boards| Rules
    Worker --> Store["RoomStore Durable Object"]
    Store --> SQL[("SQLite room state")]
```

### Online Turn Sequence

```mermaid
sequenceDiagram
    actor A as Active player
    participant W as Room API
    participant S as RoomStore
    actor G as Other players

    A->>W: Submit roll action with seat token
    W->>S: Load saved room and revision
    W->>W: Check whose turn it is and apply the rules
    W->>S: Save only if the stored version still matches
    W-->>A: Return the updated room
    G->>W: Poll for room updates
    W-->>G: Return the latest state for playback
```

## ⚡ Engineering Highlights

| Area | Design |
|---|---|
| **Consistent rules** | The local client and room API use the same gameplay engine. |
| **Concurrent turns** | The room API checks the turn revision and uses a conditional write to avoid overwriting a concurrent update. |
| **Room reconnects** | A saved seat token lets the room API restore the player to the same seat and layout. |
| **Custom layout validation** | The client and server share the Board Builder validator, including checks for conflicting routes. |
| **CPU recovery** | After five seconds without progress, the local watchdog rearms a stalled CPU turn or settles a pending result without rolling again. |
| **Rendering fallback** | The game can use the software renderer when WebGL2 is unavailable. Renderer diagnostics are visible in the board controls. |

## 🧪 Automated Testing

<a id="automated-testing"></a>

| Verification | Latest recorded release result |
|---|---|
| Automated tests | **50 passed** |
| CPU and room matches | Completed game coverage across all three biomes |
| Browser checks | Invite links, guest reload and reconnect, and desktop/mobile viewport zoom |
| Custom layout regression | A moved Snow Fortress ladder sent pawns from square **4 to 25** and stayed in the room after guest reload |

Run the suite and build from the repository root:

```bash
npm test
npm run build
```

---

## 🚀 Quick Start

### 1. Open the project

Clone the repository or extract the source ZIP. Open a terminal in the folder that contains `package.json`. Use **Node.js 22 or later** and npm.

### 2. Install dependencies and start the game

```bash
npm ci
npm start
```

Open [http://localhost:4173](http://localhost:4173) and leave the terminal running while you play. If the port is occupied, run `PORT=4180 npm start` and open [http://localhost:4180](http://localhost:4180).

### 3. Try a private room

Open the same address in two separate browser profiles. Create a room in the first profile, copy the invite, and open it in the second. The local Node server stores room state in memory until the process stops.

## ☁️ Deployment

| Edition | Platform | Link |
|---|---|---|
| Multiplayer | Cloudflare Workers Free with SQLite-backed Durable Objects | [Play online](https://coil-and-climb-preview.coil-and-climb.workers.dev) |
| Local play | Cloudflare Pages static build | [Play locally in the browser](https://coil-and-climb.pages.dev) |

Run `npm run build:static` to regenerate the `static/` directory for a static host. See [DEPLOY.md](DEPLOY.md) for Cloudflare Worker setup and build instructions.

## 📚 Repository Guide

| Path | Contents |
|---|---|
| `dist/` | Browser game, shared rules, renderer, and assets |
| `worker/` | Room API and Durable Object storage |
| `scripts/` | Local server and build scripts |
| `tests/` | Gameplay, rendering, and room regression tests |
| `wrangler.jsonc` | Cloudflare Worker configuration |
| [DEPLOY.md](DEPLOY.md) | Hosting instructions |
| [ASSETS.md](ASSETS.md) | Source and licence credits for artwork and audio |

## 🤝 Contributing

Open an issue to describe the change or report a bug. For gameplay bugs, include the biome, game mode, and steps to reproduce. Run `npm test` before opening a pull request.

## 👨‍💻 Developer

<div align="center">

**Harshith P**

Backend Engineer | Full Stack Developer

[![GitHub](https://img.shields.io/badge/GitHub-9harshithp-181717?style=for-the-badge&logo=github)](https://github.com/9harshithp)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Harshith_P-0A66C2?style=for-the-badge&logo=linkedin)](https://www.linkedin.com/in/harshithp914)

⭐ If you enjoy Coil & Climb, consider starring the repository.

<img width="100%" src="docs/media/footer.png" alt="Coil & Climb footer"/>

</div>
