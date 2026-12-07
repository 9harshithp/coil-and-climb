# Final hotfix verification

## Reproduction and recovery

The release baseline used the online-wait label for both local CPU turns and remote seats. A browser test reproduced that label, then injected a presentation failure after the CPU selected its die result. In the baseline the Roll button stayed disabled on “Moving…” beyond five seconds. The hotfix gives local CPU turns their own label. A five-second watchdog rearms an idle local CPU and, if a presentation stalls, settles the pending state without spending another roll. Time actively spent walking square-by-square does not trigger recovery.

## Checks

- The automated regression plays 50 rolls in each of the seven modes, for 350 rolls total. Daily Trail uses its solo rules. Tests force lost CPU callbacks and stalled presentation, and check that a dialog pauses CPU scheduling.
- The full-game suite completes local CPU games for the five compatible modes across all three biomes, all three Expedition Cup rounds, and Daily Trail across all three biomes. Room tests complete all 15 biome and supported-mode combinations, with a host, a guest and a bot, including guest token restoration.
- Chromium confirmed the injected CPU failure recovers and makes Roll available. Both players reached square 1, then the live online check showed the same two full-size pawns in both browser clients, including after the guest reloaded. Geometry tests verify centre placement and distinct in-tile anchors at full scale for two through six pawns across all squares. Six full-size figures on one tile can partially overlap in projection.
- The Board Builder showed the copied URL with the active origin. The online room copied its actual URL and a separate browser profile opened that exact room’s join form. The Node WebSocket exchanged successful room polls. A local TLS-terminating proxy also relayed an authenticated WSS poll with certificate verification enabled.
- Chromium decoded and started all six music and ambience loops across the three biomes and started a one-shot effect with Sound on. Browser checks changed music and effects independently and toggled master Sound off. All audio files are bundled locally and are listed in Credits.
- The static build rolled a local turn in an emulated phone viewport, kept Online rooms hidden and made no room API request even when loaded with a room query parameter.
- The browser reported WebGL2 using Chromium’s SwiftShader. Physical GPU rendering, performance on a real phone, and actual Render hosting remain unverified. The bundled recording uses a fixed test roll and an injected presentation interruption. The release itself uses its existing fair die generator.

See [TEST-RESULTS.txt](TEST-RESULTS.txt), [DEPLOY.md](DEPLOY.md), and [Hotfix-Demo.mp4](Hotfix-Demo.mp4).

The recorded invite was `http://127.0.0.1:4182/?room=BGKB97` (room code `BGKB97`). It was created on the local test server. Create a new room after starting your own server to generate a live link.
