# Deploy Coil & Climb

## Cloudflare Workers Free (SQLite Durable Objects)

This package includes `wrangler.jsonc` and a SQLite-backed `RoomStore` Durable Object (`worker/index.js`) so online multiplayer rooms run on the **Cloudflare Workers Free** plan without R2 or a paid subscription.

1. Extract the ZIP and open the `coil-and-climb` directory (Node.js 22 or newer required).
2. Install dependencies, run all 50 tests, and build the Worker bundle (`dist/server/index.js`):
   ```bash
   npm ci
   npm test
   npm run build
   ```
3. Sign in to your Cloudflare account with Wrangler:
   ```bash
   npx wrangler login
   ```
   *(If this is your first Worker on the account, open **Workers & Pages** in the Cloudflare Dashboard once or let Wrangler register your free `workers.dev` subdomain.)*
4. Deploy to Workers Free:
   ```bash
   npx wrangler deploy
   ```
   *(To deploy to a separate Worker name without overwriting an existing one, pass `--name <worker-name>`.)*
5. Open your `https://<worker>.<subdomain>.workers.dev` URL:
   - Check `/healthz` returns `{"status":"ok"}`.
   - Open **Online rooms**, create a room (preset or optional custom `#board=` link/code), copy the invite link, and join from a second browser profile.
   - Reload the guest mid-match to confirm seat and board layout restoration.

## Render with online rooms

1. Add the extracted `coil-and-climb` directory to a Git repository. Keep `dist/`, `scripts/`, `worker/`, `package.json` and `package-lock.json`. The browser game is already built in `dist/`.
2. In the Render dashboard select **New → Web Service** and connect the repository. If you imported the ZIP as a parent folder, set **Root Directory** to `coil-and-climb`. If the game files are at the repository root, leave **Root Directory** blank.
3. Select the Node runtime. Set **Build Command** to `npm ci --omit=dev` and **Start Command** to `npm start`. Use Node 22 or newer. A service plan may have hosting charges.
4. Set **Health Check Path** to `/healthz`. Keep the service at one instance. Node listens on Render’s `PORT` and serves both the browser app and the room API and WebSocket endpoint.
5. Open the assigned HTTPS address. Check that `/healthz` returns `{"status":"ok"}`. Create a room, copy the invite, and open it in a separate browser profile. The URL should use your new HTTPS domain and open the room’s join form. Enter a name and join, then start the match.
6. In DevTools Network, open the WebSocket filter. Once a room is joined, the same domain’s `wss://…/ws` connection should upgrade and exchange room updates. Render terminates TLS and forwards the upgrade to Node. The client falls back to the same-origin HTTPS room API if a socket is unavailable.

Room state lives in this Node process. Active rooms and seat tokens expire when the process restarts or redeploys. Use one instance to keep both players on the same room store. If you use your own reverse proxy, preserve the public Host and forward WebSocket upgrades for `/ws`.

- [Render web services](https://render.com/docs/web-services)
- [Render health checks](https://render.com/docs/health-checks)
- [Render WebSockets](https://render.com/docs/websocket)

## Static hosting

Publish the **contents** of `static/` on an HTTP or HTTPS static host. Use `index.html` as the entry point. To regenerate after editing, run `npm run build:static`. Local play, bots, Board Builder, board share links, music and effects work in this build. The Online rooms control is hidden and the client does not restore rooms. The build uses ES modules and must be served over HTTP or HTTPS.

For an existing Cloudflare Worker deployment, `npm run build` rebuilds `dist/server/index.js`. That deployment keeps its existing R2 room store and uses HTTP room polling.
