# Crazy Beach Ride

**Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.**

A fast, vibrant, zero-paywall **3D Off-Road Kart Combat Racer PWA** built with TypeScript, Three.js, custom GLSL shaders, Web Audio API synthesis, Vite 6, `vite-plugin-pwa`, and Vitest 3. Zero external images, models, fonts, or audio files—everything is generated procedurally in-browser!

---

## Features

- **4 Distinct Themed 3D Circuits** (Closed-loop Catmull-Rom spline ribbons, `C¹` continuity, zero overlapping slab artifacts):
  - **Paradise Cove** — Morning tropical beach, animated turquoise ocean shader, sandy S-bends, palm trees, huts, shallow water hazards, jump ramps, boost chevrons.
  - **Tiki Volcano** — Dramatic sunset jungle, glowing molten lava river shader, stone temple arches, explosive barrels, boost pads, ramps.
  - **Glacier Bay** — Crisp arctic fjord, slippery ice sheets, snowbanks, starry aurora sky dome, active kart headlights.
  - **Red Mesa** — Golden-hour desert canyon, asphalt speedway + mud shortcuts, red rock mesas, canyon ramps.
- **12 Original Vehicles** across 4 archetypes (*Balanced Buggy*, *Heavy Monster Truck*, *Lightweight Supercar*, *Drift Specialist*) with 4-curve physics stats (`topSpeed`, `acceleration`, `handling`, `strengthMass`), 4 paint finishes (`metallic`, `matte`, `rainbow`, `chrome`), 8 vibrant paint swatches, and 5 procedural decals (`none`, `tiger`, `polka`, `skulls`, `stripes`).
- **8 Original Drivers** with single-use Special Abilities (unlocked 5s after GO): `Blitz`, `Koa`, `Volt-Bot`, `Lucha`, `Groove`, `Roxy`, `Salty`, and `Bones`.
- **27 Data-Driven Powerups** across 3 rarities (Common, Rare, Epic) with card levels `1..10`, `0.85s` equip charge, Shield/Cure/Untouchable counterplay hierarchy, Winner Whackers (`Night Bat` & `Big Bang`!), traps, debuffs, autopilot boosts, and `Power Vacuum`.
- **3 Game Modes**: *Standard 6-Car Race*, *1v1 Driver Duel*, and *Daily Drift Challenge*.
- **Utility-Based Bot AI**: 16 preset gamer profiles, dynamic lane selection (powerup chasing, overtaking, hazard avoidance), corner-angle drift Mini-Turbos, smooth rubber-banding (`0.90×..1.12×`, relaxed on final 15% of final lap), tactical firing, reactive Shield/Cure, and 3s stuck watchdog.
- **8-Card Deck Builder & Zero-Paywall Progression**: Duplicate card leveling, Victory Chests (`Coins`, `XP`, `Card Duplicates`), vehicle/driver unlocks, and sanitized `localStorage` persistence.
- **Live Title Screen Demo Race**: Instant 6-car AI beach race behind the bold title overlay on frame 1!
- **Procedural Web Audio**: Continuous RPM-reactive synthesized engine drone + crisp synthesized SFX (drift squeal, mini-turbo pop, explosions, lightning, freeze, shield clang, cure sparkle, countdown horns, lap chime, victory fanfare).

---

## Controls

| Action | Keys | Touch |
| :--- | :--- | :--- |
| Drive / Steer | `WASD` or `Arrow Keys` | Left / Right buttons |
| Drift (hold while turning for 3-tier Mini-Turbo!) | `Shift` or `B` | `DRIFT` |
| Fire Powerup Slot 1 | `Q` or `1` | Slot 1 circle |
| Fire Powerup Slot 2 | `E` or `2` | Slot 2 circle |
| Driver Special Ability | `Space` or `F` | Golden Ability button |
| Pause | `P` or `Esc` | Pause icon |
| Mute Audio | `M` | Audio icon |
| Manual Respawn | `R` | — |

---

## Architecture

- `src/sim/` — **100% pure headless TypeScript** (zero DOM / zero Three.js dependencies): `rng.ts`, `types.ts`, `spline.ts`, `catalog.ts`, `progression.ts`, `ai.ts`, `engine.ts`.
- `src/render/` — Three.js renderer, custom GLSL ocean/lava/sky shaders (`shaders.ts`), procedural Canvas textures & dynamic liveries (`textures.ts`), spline track ribbon & rich vehicles/props/projectiles (`meshes.ts`), dynamic chase camera & pooled particles (`scene.ts`).
- `src/audio/` — Web Audio procedural engine drone & SFX (`sound.ts`).
- `src/ui/` — Inline SVG icons (`icons.ts`) & crisp HUD/Title/Garage/Deck/Post-Race overlays (`hud.ts`).
- `tests/` — Comprehensive Vitest simulation suite (`engine.test.ts`) + build verification script (`verify-build.mjs`).

---

## Commands

```bash
npm install
npm test          # Run headless Vitest suite
npm run build     # Type-check + Vite production build (PWA enabled)
npm run verify    # Verify dist chunks, manifest, zero sourcemaps & gzip budget
npm run dev       # Start local dev server
```

---

**License & Copyright:** See [LICENSE](./LICENSE).  
**Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.**
