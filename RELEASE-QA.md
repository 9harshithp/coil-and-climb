# Coil & Climb release verification

## Automated checks

`npm test` passed 39 tests plus the route-layout assertion script. `npm run build` and `node --check dist/server/index.js` passed. The source uses the same shared rules, random die, routes and original biome artwork as the approved build.

Complete matches were simulated through the actual engines. The local matrix covered Classic, Chutes, Switchback, Expedition and Party in all three biomes with a bot, all three Expedition Cup rounds, and Daily Trail on each scheduled biome. The room matrix covered all 15 combinations supported by the room service with a host, guest and a bot, plus reconnect, authorization and concurrent-roll rejection tests. This is complete engine/API coverage. The Chrome checks below are targeted UI flows. The six mesh faces are checked against world up after settling. The timing presets and walk gait have separate assertions.

## Browser checks

Desktop Chrome ran the software fallback. Checks used the actual built game UI. A roll displayed the tumbling die while the pawn still showed Start. Flick, Roll, Space, skip, a win, quality and separate audio controls were exercised. Two browser tabs created a room, filled a third seat with a bot, synchronized a turn and restored the guest seat after reload. The recording set uses short deterministic starting positions to show the normal turn renderer, including ladder, snake, chute and victory sequences.

The layout was resized inside Chrome from 390 × 844 to 320 × 640 CSS pixels. There was no horizontal overflow, and both the Roll button and board fit at both sizes. A test page supplying the reduced-motion media query settled a known roll of 1 directly onto the snake destination, square 4. A rapid double-click recorded one roll. These viewport and preference checks do not measure physical-phone performance.

## Limits

Hardware WebGL2 and a 60 fps result on a physical mid-range phone are unverified. Software cinematics may drop frames. Tiny route particles and the moving pawns can briefly pass in front of printed numbers. Label clearance was checked at rest in both default views. Snake swallowing uses a rigged jaw, pawn scaling and a moving body bulge. Play again restarts local matches. Online rooms continue to use the existing room flow.
