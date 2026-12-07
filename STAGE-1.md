# Rainforest lighting and board review

This review build uses Coil & Climb release source 0cb6a98. The new table and lighting apply to the built-in Rainforest board in Classic mode with exactly two seats. Other modes and maps use their existing presentation. Match rules, route endpoints and the room protocol are unchanged by this stage.

## Try the review build

Run `npm run dev` in the extracted folder and open http://localhost:4173. Start a two-player Rainforest Classic game. Use the angled camera and Top view to inspect the board, then roll once to verify the existing turn flow.

## Asset inventory and provenance

| Asset | Source | License or status |
|---|---|---|
| Bevelled table, stone base, metal inlays and trim | Original procedural meshes in `dist/rainforest-table.js` | Original project work. No third-party asset used |
| Walnut grain, reflection panorama and revised tile artwork | Original runtime Canvas artwork in `dist/rainforest-table.js` and `dist/scene.js` | Original project work. No third-party texture used |
| Existing ladders, snakes, chutes, figures, scenery and effects | Existing procedural project code in `scene.js`, `figures.js` and `biome.js` | Original project work retained for this review |
| Existing music and effects | Existing Web Audio synthesis in `dist/audio.js` | Original project work retained for this review |
| Three.js runtime | Three.js r187, https://github.com/mrdoob/three.js | MIT. See `dist/vendor/LICENSE` |
| Runtime UI and tile fonts | Browser and operating-system font stacks | System fonts. The project does not redistribute font files |

No external glTF models were introduced in Stage 1. The movement review below adds the figure rig. The snake rig remains a separate stage. The board uses authored material parameters and a procedural reflection environment on WebGL. The software renderer is the tested fallback, where reflections are approximated by lighting. Mobile device performance, the WebGL visual comparison, and bloom remain open quality checks.

## Stage 1 revision

The enlarged angled camera and overhead camera both fit the board, tray and starting figures. The revised start tray has two separate seats. The snake profiles and their procedural skin patterns are in `rainforest-art.js` and `scene.js`; the same profiles guide slide movement through the existing start and end squares. The new canopy leaves and relocated river bridge are procedural geometry in `biome.js`. No external models, textures or fonts were added in this revision.

Run `npm test` to check the original game tests, snake endpoints and ladder clearance, plus camera framing at desktop and phone sizes. Review captures use desktop Chrome and a 390 × 844 iframe viewport for phone sizing. This browser returned no WebGL2 context and used the software renderer.

## Renderer and labels review

The small **Renderer** label below the board shows the active path. Expand it to see the WebGL2 failure phase, the browser's error text, and the adapter when the browser exposes it. These details stay on the page. WebGL2 and Three.js now use the same canvas and context. Software fallback is used if context creation, WebGL2 setup, rendering, or context loss prevents play.

The numbers are printed on the tile material. The Rainforest layout selects clearer corners based on snake and ladder geometry. Figures and snakes retain normal depth occlusion, so a piece can temporarily cover a number.

Run `npm run dev` on the computer. Open `http://localhost:4173` there and open `http://<computer-LAN-IP>:4173` on a phone on the same Wi-Fi network. If the label shows Software on either device, expand it in the screenshot. The preview browser reported its graphics adapter as disabled and could not create a WebGL2 context. Actual hardware behavior is pending device testing.

## Pawn placement, rig and speed review

- Each pawn stands at the square's world-space centre when alone. Multiple pawns use a smaller formation. The rule engine still controls squares, rolls and routes.
- The six original project figures now have articulated hips, knees, boots and shoulders. The procedural rigs are authored in `dist/figures.js` and `dist/figure-motion.js`. The game uses no new third-party character assets. The footfalls use Web Audio synthesis.
- Normal is the default at 450 ms per ordinary square. Fast reuses the previous 80 ms Storm Runner and 109 ms other-character timing. Route camera remains independent. Reduced motion skips travel animations and still applies the same match result.
- The development server prints its URL and stays open while serving the game.
- The software renderer caches the board and scenery during pawn travel. Water and plant animation continue between turns. Hardware keeps them active throughout.

## Rainforest art and builder review

Rainforest board copies share the biome's bevelled frame, lighting, camera framing, terrain, foliage and photo materials. Original pawn start coordinates and travel curves remain in use. The number atlas places labels on the board surface and scores candidate corners against the route projections. The existing per-feature erase tool and the share, import and use-board flows remain available.

`ASSETS.md` lists the source and licence for each texture and the provenance of the models, graphics and audio. The comparison screenshots use the same angled and top camera presets in the approved Movement Review and this build. Chrome used the software renderer because its graphics adapter could not create a WebGL2 context.

## Rainforest river, labels and credits

The river uses two differently scaled, blended photographic flow layers. Their offsets move downstream at different speeds. The existing Nature setting and reduced-motion preference govern flow animation along with the other scenery.

Labels are still printed on the tiles. The print layout projects the actual route geometry from the angled and overhead cameras and searches for clear space for each glyph. The two presets share a location where it fits and use separate print positions where necessary. The desktop software preview reported zero route overlaps across all 100 squares in both presets for Rainforest and an unedited My Rainforest copy.

The Rainforest Zoom in control uses the existing 1.45× close-up factor. The print now uses a 1920-pixel atlas and the photo materials retain their native packaged resolution. The screenshots use the software renderer. The default camera views and maximum zoom were checked there.

Credits in the header links to the original source and licence for every bundled photograph and to the vendored Three.js MIT licence.

## Snow Fortress art review

Snow Fortress now has layered mountain ridges, individually varied firs and rocks, a stone keep with icicles, brass and wood details, warm windows and torches, a frosted table and carved ice chutes. The frozen stream uses an original procedural crack texture. Falling snow stays outside the tile field in screen space and follows the existing Nature and reduced-motion settings. The angled frame keeps the original azimuth and elevation with a wider crop for the battlements and ridges. Builder copies inherit the art.

The existing chute centreline, start and destination squares, and game logic are unchanged. The label layout checks actual chute and ladder geometry from both camera presets. The software preview found space for all 100 numbers in both views on Snow Fortress and an unedited My Snow Fortress copy. The review records a roll from square 26, landing on the chute at 27 and arriving at 7.

Credits records the new original Snow artwork and the reused CC0 photographs. Warm spill around the gate is baked into the scenery, while the torch flames animate. The review browser could not create a WebGL2 context and used the software renderer.

## Volcanic Temple art and Snow torch follow-up

Snow Fortress uses the existing flame waveform to drive the warm colour on nearby snowbank vertices. Geometry, camera, tile print and the rest of its scenery are preserved. Nature and reduced-motion settings apply to the flicker through the existing atmosphere controls.

Volcanic Temple adds layered ridges, carved temple stonework, irregular basalt meshes, a dark slate print, high-contrast figures and ropes, and a flowing lava field. The lava texture uses two animated layers, and the basalt along the lava edge carries a directional heat tint that varies along the bank. Smoke and embers are clipped in screen space around the board. Effects and texture sources appear in Credits. The angled camera keeps the original azimuth and elevation with wider framing for the temple.

The software preview found a clear label position for all 100 squares in both default views. The recording shows the original snake from square 34 to 9. Motion, scoring and route definitions are preserved. Near-bank glow is represented by animated surface colour rather than scene-wide dynamic shadows. This browser could not initialise WebGL2, so the visual checks use the software renderer.
