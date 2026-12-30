<p align="center">
  <img src="screenshots/banner.svg" alt="Crazy Beach Ride â€” 3D Off-Road Kart Combat Racer PWA" width="100%" />
</p>

<p align="center">
  <a href="https://nityant-singhal.github.io/crazy-beach-ride/"><img src="https://img.shields.io/badge/â–¶_Play_Live-F97316?style=for-the-badge&logoColor=white" alt="Play Live" /></a>
  <img src="https://img.shields.io/badge/12_Vehicles-0C4A6E?style=for-the-badge" alt="12 Vehicles" />
  <img src="https://img.shields.io/badge/8_Drivers-0C4A6E?style=for-the-badge" alt="8 Drivers" />
  <img src="https://img.shields.io/badge/27_Powerups-0C4A6E?style=for-the-badge" alt="27 Powerups" />
  <img src="https://img.shields.io/badge/4_3D_Circuits-0C4A6E?style=for-the-badge" alt="4 3D Circuits" />
</p>

<p align="center">
  A vibrant, zero-paywall <strong>3D off-road kart combat racer PWA</strong> built with <strong>TypeScript, Three.js, custom GLSL shaders, Web Audio API synthesis, Vite 6 &amp; Vitest 3</strong> â€” zero external images, models, fonts, or audio files.
</p>

---

## Gallery

<p align="center">
  <img src="screenshots/cbr-race.png" alt="Crazy Beach Ride Live 3D Kart Race" width="96%" />
  <br/><sub><strong>Paradise Cove â€” Live 6-Kart Combat Race</strong> Â· Drift Mini-Turbos, powerups &amp; tropical shaders</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="screenshots/cbr-home.png" alt="Crazy Beach Ride Title Screen & Demo Race" width="100%" />
      <br/><sub><strong>Title Screen &amp; Live Demo Race</strong> Â· Instant 6-car action on frame 1</sub>
    </td>
    <td width="50%" align="center">
      <img src="screenshots/cbr-garage.png" alt="Crazy Beach Ride Garage â€” 12 Vehicles & 8 Drivers" width="100%" />
      <br/><sub><strong>Garage &amp; Drivers</strong> Â· 12 vehicles, finishes, decals &amp; 8 drivers</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="screenshots/cbr-deck.png" alt="Crazy Beach Ride 8-Card Powerup Deck Builder" width="84%" />
      <br/><sub><strong>Powerup Deck Builder (8/8)</strong> Â· 27 data-driven Common, Rare &amp; Epic powerups with card levels</sub>
    </td>
  </tr>
</table>

---

## Highlights

- **4 Themed 3D Spline Circuits** â€” **Paradise Cove** (tropical lagoon), **Tiki Volcano** (sunset lava river), **Glacier Bay** (arctic fjord &amp; aurora sky), and **Red Mesa** (golden-hour canyon).
- **12 Vehicles &amp; 8 Drivers** â€” 4 physics archetypes (*Buggy, Monster Truck, Supercar, Drift Specialist*), 4 finishes, 8 swatches, 5 procedural decals, and 8 drivers with signature abilities.
- **27 Data-Driven Powerups &amp; 8-Card Deck** â€” Common/Rare/Epic levels `1..10`, Shield/Cure/Untouchable counterplay, *Night Bat*, *Big Bang*, and Victory Chest progression.
- **3 Game Modes &amp; Smart Bots** â€” *Standard 6-Car Race*, *1v1 Driver Duel*, and *Daily Drift Challenge* powered by 16 bot profiles with drift Mini-Turbos and reactive powerup defense.
- **Procedural Web Audio** â€” Continuous RPM-reactive engine synth + drift squeal, explosions, shield clangs, countdown horns &amp; victory fanfare.

---

## Controls

| Action | Keys | Touch |
| :--- | :--- | :--- |
| Drive / Steer | `WASD` or `Arrow Keys` | Left / Right buttons |
| Drift (3-tier Mini-Turbo!) | `Shift` or `B` | `DRIFT` |
| Powerup Slots 1 / 2 | `Q`/`1` Â· `E`/`2` | Slot 1 / 2 circles |
| Driver Special Ability | `Space` or `F` | Golden Ability button |
| Pause / Mute / Respawn | `P`/`Esc` Â· `M` Â· `R` | HUD icons |

---

## Run Locally

```bash
npm install
npm test          # Headless Vitest simulation suite
npm run build     # Type-check + Vite production PWA build
npm run verify    # Verify dist chunks, manifest & gzip budget
npm run dev       # Local dev server
```

<p align="center"><sub>See <a href="./LICENSE">LICENSE</a> Â· Built by <strong>Nityant Singhal</strong> â€” Â© 2026 All Rights Reserved.</sub></p>
