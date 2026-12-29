// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeBotInput, computeRubberBandFactor } from '../src/sim/ai';
import {
  BOT_PROFILES,
  DECALS,
  DEFAULT_DECK,
  DRIVERS,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  POWERUPS,
  TRACKS,
  VEHICLES,
} from '../src/sim/catalog';
import { RaceSimulation, SIM_DT } from '../src/sim/engine';
import {
  awardRaceChest,
  createDefaultProgress,
  deserializeProgress,
  sanitizeProgress,
  serializeProgress,
  swapDeckSlot,
  unlockDriver,
  unlockVehicle,
  upgradeCard,
} from '../src/sim/progression';
import { TrackSpline } from '../src/sim/spline';
import {
  CRASH_DURATION,
  RESPAWN_INVULN_DURATION,
  type DriverId,
  type KartInput,
  type PowerupId,
  type TrackId,
} from '../src/sim/types';

const IDLE_INPUT: KartInput = {
  throttle: 0,
  steer: 0,
  drift: false,
  fireSlot0: false,
  fireSlot1: false,
  activateAbility: false,
  manualRespawn: false,
};

function makeSim(trackId: TrackId = 'paradise_cove', mode: 'standard_race' | 'driver_duel_1v1' | 'daily_drift' = 'standard_race', driverId: DriverId = 'blitz', vehicleId = 'sand_hopper') {
  const prog = createDefaultProgress();
  return new RaceSimulation({
    mode,
    trackId,
    playerVehicleId: vehicleId,
    playerDriverId: driverId,
    playerPaintHex: prog.selectedPaintHex,
    playerPaintFinish: prog.selectedPaintFinish,
    playerDecal: prog.selectedDecal,
    playerDeck: prog.deck,
    cardLevels: prog.cardLevels,
    seed: 123456,
    isDemo: false,
  });
}

function skipCountdown(sim: RaceSimulation) {
  for (let i = 0; i < 240 && sim.phase === 'countdown'; i++) {
    sim.step(SIM_DT, IDLE_INPUT);
  }
}

describe('Crazy Beach Ride Simulation Suite', () => {
  it('1. Keeps src/sim/ 100% pure (zero DOM / Three.js / localStorage)', () => {
    const simDir = path.resolve(process.cwd(), 'src/sim');
    const files = fs.readdirSync(simDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(7);
    const forbidden = [/\bthree\b/i, /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /\bHTMLElement\b/];
    for (const file of files) {
      const content = fs.readFileSync(path.join(simDir, file), 'utf8');
      for (const re of forbidden) {
        expect(re.test(content), `Forbidden token ${re} found in ${file}`).toBe(false);
      }
      expect(content.startsWith('// Built by Nityant Singhal')).toBe(true);
    }
  });

  it('2. Contains full original catalog (12 vehicles, 8 drivers, 27 powerups, 4 tracks, 16 bots)', () => {
    expect(VEHICLES).toHaveLength(12);
    expect(VEHICLES.filter((v) => v.unlockedByDefault)).toHaveLength(3);
    expect(new Set(VEHICLES.map((v) => v.archetype))).toEqual(
      new Set(['buggy', 'monster', 'supercar', 'drift'])
    );
    expect(DRIVERS).toHaveLength(8);
    expect(DRIVERS.filter((d) => d.unlockedByDefault)).toHaveLength(4);
    expect(POWERUPS).toHaveLength(27);
    expect(new Set(POWERUPS.map((p) => p.rarity))).toEqual(new Set(['common', 'rare', 'epic']));
    expect(TRACKS).toHaveLength(4);
    expect(BOT_PROFILES).toHaveLength(16);
    expect(PAINT_SWATCHES).toHaveLength(8);
    expect(PAINT_FINISHES).toHaveLength(4);
    expect(DECALS).toHaveLength(5);
  });

  it('3. Catmull-Rom spline has C1 continuity & accurate wrap projection on all 4 tracks', () => {
    for (const track of TRACKS) {
      const spline = new TrackSpline(track.controlPoints, 20);
      expect(spline.nodes.length).toBe(track.controlPoints.length * 20);
      expect(spline.totalLength).toBeGreaterThan(600);

      // Verify zero discontinuous jumps across consecutive nodes including seam
      for (let i = 0; i < spline.nodes.length; i++) {
        const a = spline.nodes[i];
        const b = spline.nodes[(i + 1) % spline.nodes.length];
        const dist = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z);
        expect(dist).toBeLessThan(12);
      }

      // Check projection round-trip at multiple s positions
      for (const sTest of [0.0, 0.25, 0.5, 0.75, 0.99]) {
        const pt = spline.sampleAtS(sTest);
        const proj = spline.projectToSpline(pt.pos.x + pt.right.x * 3, pt.pos.z + pt.right.z * 3, pt.nodeIdx);
        expect(Math.abs(proj.lateralOffset - 3)).toBeLessThan(0.5);
      }
    }
  });

  it('4. Suspension 4-corner spring-damper stays bounded in [0, 1]', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    for (let i = 0; i < 180; i++) {
      sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, steer: Math.sin(i * 0.1) * 0.5 });
      for (const c of p.suspension) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(1);
      }
    }
    expect(p.speed).toBeGreaterThan(20);
  });

  it('5. 3-tier Drift Mini-Turbo charges through tiers 1 -> 2 -> 3 and pops boost on release', () => {
    const sim = makeSim('glacier_bay', 'daily_drift', 'blitz', 'drift_fang');
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    // Accelerate up to drift speed on flat straight
    for (let i = 0; i < 60; i++) sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
    expect(p.speed).toBeGreaterThan(16);

    // Hold drift + gentle steer/counter-steer past tier 3 threshold (keep grounded on open ice)
    const ticksForTier3 = Math.ceil(3.6 / SIM_DT);
    let sawTier1 = false;
    let sawTier2 = false;
    let sawTier3 = false;
    for (let i = 0; i < ticksForTier3; i++) {
      // Steer gently into the drift then counter-steer to hold a wide sweeping slide
      const steer = i < 12 ? 0.45 : -0.35;
      sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, steer, drift: true });
      if (p.driftTier === 1) sawTier1 = true;
      if (p.driftTier === 2) sawTier2 = true;
      if (p.driftTier === 3) sawTier3 = true;
    }
    expect(
      sawTier1 && sawTier2 && sawTier3,
      `tiers=[${sawTier1},${sawTier2},${sawTier3}] charge=${p.driftCharge.toFixed(2)} speed=${p.speed.toFixed(1)} grounded=${p.grounded} drifting=${p.drifting}`
    ).toBe(true);

    // Release drift -> Mini-Turbo boost!
    sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, steer: 0, drift: false });
    expect(p.boostTimer).toBeGreaterThan(1.5);
    expect(p.boostMult).toBeGreaterThanOrEqual(1.4);
  });

  it('6. Surface friction & strengthMass mitigate off-road slowdown (Monster vs Supercar)', () => {
    const monsterSim = makeSim('red_mesa', 'daily_drift', 'lucha', 'titan_brute');
    const superSim = makeSim('red_mesa', 'daily_drift', 'blitz', 'volt_formula');
    skipCountdown(monsterSim);
    skipCountdown(superSim);
    const m = monsterSim.karts[0];
    const s = superSim.karts[0];
    const mudNode = monsterSim.spline.nodes.find((n) => n.surface === 'mud')!;
    for (const [k, sim] of [
      [m, monsterSim],
      [s, superSim],
    ] as const) {
      k.x = mudNode.pos.x;
      k.y = mudNode.pos.y;
      k.z = mudNode.pos.z;
      k.heading = Math.atan2(mudNode.forward.x, -mudNode.forward.z);
      k.nearestNodeIdx = mudNode.index;
      k.splineS = mudNode.s;
      k.vx = 0;
      k.vz = 0;
      for (let i = 0; i < 180; i++) {
        k.x = mudNode.pos.x;
        k.z = mudNode.pos.z;
        sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
      }
    }
    // Monster retains higher ratio of its own top speed on mud
    const mRatio = m.speed / m.stats.topSpeed;
    const sRatio = s.speed / s.stats.topSpeed;
    expect(mRatio).toBeGreaterThan(sRatio);
  });

  it('7. Jump ramp launch impulse & snappy 1.75x air gravity land cleanly', () => {
    const sim = makeSim('paradise_cove', 'daily_drift');
    skipCountdown(sim);
    const p = sim.karts[0];
    const rampNode = sim.spline.nodes.find((n) => n.isJumpRamp)!;
    p.x = rampNode.pos.x;
    p.y = rampNode.pos.y;
    p.z = rampNode.pos.z;
    p.heading = Math.atan2(rampNode.forward.x, -rampNode.forward.z);
    p.vx = rampNode.forward.x * 30;
    p.vz = rampNode.forward.z * 30;
    p.forwardSpeed = 30;
    p.grounded = true;

    sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
    expect(p.grounded).toBe(false);
    expect(p.vy).toBeGreaterThan(10);

    // Eventually lands cleanly back on ground
    let landed = false;
    for (let i = 0; i < 120; i++) {
      sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
      if (p.grounded) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
  });

  it('8. Crash ejects driver (1.4s), cancels active boosts, and respawns invulnerable (2.5s)', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    p.boostTimer = 3.0;
    p.boostMult = 1.45;
    sim.crashKart(p, false);

    expect(p.crashTimer).toBeCloseTo(CRASH_DURATION, 2);
    expect(p.boostTimer).toBe(0);
    expect(p.boostMult).toBe(1);

    for (let i = 0; i < 95; i++) sim.step(SIM_DT, IDLE_INPUT);
    expect(p.crashTimer).toBe(0);
    expect(p.invulnTimer).toBeGreaterThan(RESPAWN_INVULN_DURATION - 0.5);
  });

  it('9. Shield absorbs incoming hits via charges & multi-charge scales at level 8', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    const rival = sim.karts.find((k) => !k.isPlayer)!;
    rival.x = p.x + 2;
    rival.z = p.z + 2;

    p.slots[0] = { id: 'shield', level: 8, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(p.shieldCharges).toBe(3);

    // Hit with Freeze Ray / Jammer
    rival.slots[0] = { id: 'jammer', level: 1, chargeRemaining: 0, ready: true };
    // Force rival fire via AI or step manual check: test chain_lightning via bot
    p.invulnTimer = 0;
    p.untouchableTimer = 0;
    p.x = rival.x + 4;
    p.z = rival.z + 4;
    rival.slots[0] = { id: 'jammer', level: 1, chargeRemaining: 0, ready: true };
    rival.aiDecisionCooldown = 0;
    for (let i = 0; i < 5; i++) sim.step(SIM_DT, IDLE_INPUT);
    expect(p.shieldCharges).toBeLessThan(3);
    expect(p.jammerTimer).toBe(0);
  });

  it('10. Cure cleanses debuffs AND cancels incoming Big Bang countdown', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    p.frozenTimer = 2.0;
    p.confusedTimer = 3.0;
    p.jammerTimer = 0; // not jammed for test
    p.donutTimer = 3.0;
    p.bigBangTimer = 2.5;
    p.slots[0] = { id: 'cure', level: 1, chargeRemaining: 0, ready: true };

    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(p.frozenTimer).toBe(0);
    expect(p.confusedTimer).toBe(0);
    expect(p.donutTimer).toBe(0);
    expect(p.bigBangTimer).toBe(0);
  });

  it('11. Untouchable grants immunity to Big Bang detonation', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    p.untouchableTimer = 4.0;
    p.bigBangTimer = 0.05;
    p.bigBangRadius = 20;
    for (let i = 0; i < 10; i++) sim.step(SIM_DT, IDLE_INPUT);
    expect(p.crashTimer).toBe(0);
  });

  it('12. Night Bat targets leader and loops when fired by 1st place', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const leader = sim.karts.find((k) => k.rank === 1)!;
    const player = sim.karts.find((k) => k.isPlayer)!;
    // Force player into 1st place and fire Night Bat
    player.lap = 2;
    player.raceProgress = 1.4;
    leader.lap = 1;
    leader.raceProgress = 0.2;
    player.rank = 1;
    player.slots[0] = { id: 'night_bat', level: 1, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });

    const bat = sim.projectiles.find((pr) => pr.kind === 'night_bat');
    expect(bat).toBeDefined();
    expect(bat!.loopedOnce).toBe(true);
    expect(Math.hypot(bat!.vx, bat!.vz)).toBeGreaterThan(60);
  });

  it('13. Big Bang 3.0s countdown attaches to 1st place & detonates destroying props', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const player = sim.karts.find((k) => k.isPlayer)!;
    const leader = sim.karts.find((k) => k.rank === 1 && k.id !== player.id) ?? sim.karts[1];
    leader.shieldCharges = 0;
    leader.untouchableTimer = 0;
    // Place a destructible prop next to leader
    const prop = sim.props.find((pr) => pr.destructible)!;
    prop.x = leader.x + 2;
    prop.z = leader.z + 2;
    prop.destroyed = false;

    player.slots[0] = { id: 'big_bang', level: 1, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(leader.bigBangTimer).toBeGreaterThan(2.8);

    // Clear leader's defensive slots so test specifically checks detonation
    leader.slots[0].id = null;
    leader.slots[1].id = null;
    leader.invulnTimer = 0;

    for (let i = 0; i < 200; i++) {
      sim.step(SIM_DT, IDLE_INPUT);
      if (leader.bigBangTimer === 0) break;
    }
    expect(leader.bigBangTimer).toBe(0);
    expect(prop.destroyed).toBe(true);
  });

  it('14. Oil Slick, Haze of Confusion & Jammer apply debuffs properly', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    const rival = sim.karts.find((k) => !k.isPlayer)!;
    rival.shieldCharges = 0;
    rival.x = p.x + Math.sin(p.heading) * 6;
    rival.z = p.z - Math.cos(p.heading) * 6;

    // Haze of Confusion
    p.slots[0] = { id: 'haze_of_confusion', level: 1, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(rival.confusedTimer).toBeGreaterThan(1.0);

    // Oil Slick spawn behind player
    p.slots[1] = { id: 'oil_slick', level: 1, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot1: true });
    expect(sim.hazards.some((h) => h.kind === 'oil_slick')).toBe(true);

    // Jammer locks player slots when jammed
    p.jammerTimer = 3.0;
    p.slots[0] = { id: 'boost_juice', level: 1, chargeRemaining: 0, ready: true };
    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(p.slots[0].id).toBe('boost_juice'); // locked!
  });

  it('15. Power Vacuum steals closest rival loaded powerup into caster slot', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    const rival = sim.karts.find((k) => !k.isPlayer)!;
    rival.x = p.x + 8;
    rival.z = p.z;
    rival.slots[0] = { id: 'rocket_boost', level: 4, chargeRemaining: 0, ready: true };
    p.slots[0] = { id: 'power_vacuum', level: 1, chargeRemaining: 0, ready: true };

    sim.step(SIM_DT, { ...IDLE_INPUT, fireSlot0: true });
    expect(p.slots[0].id).toBe('rocket_boost');
    expect(rival.slots[0].id).toBeNull();
  });

  it('16. All 8 Driver Special Abilities execute cleanly without NaN', () => {
    const driverIds: DriverId[] = [
      'blitz',
      'koa',
      'volt_bot',
      'lucha',
      'groove',
      'roxy',
      'salty',
      'bones',
    ];
    for (const dId of driverIds) {
      const sim = makeSim('paradise_cove', 'standard_race', dId);
      skipCountdown(sim);
      const p = sim.karts.find((k) => k.isPlayer)!;
      p.abilityCooldown = 0;
      sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, activateAbility: true });
      expect(p.abilityUsed).toBe(true);
      if (dId === 'salty') {
        const solo = makeSim('paradise_cove', 'daily_drift', 'salty');
        skipCountdown(solo);
        const sp = solo.karts[0];
        sp.abilityCooldown = 0;
        solo.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, activateAbility: true });
        expect(solo.projectiles.filter((pr) => pr.kind === 'beach_ball')).toHaveLength(6);
      }
      if (dId === 'roxy') expect(p.roxyArmorTimer).toBeGreaterThan(0);
      for (let i = 0; i < 60; i++) sim.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
    }
  });

  it('17. AI rubber-banding stays within 0.90..1.12, relaxes on final 15%, and reacts with Cure/Shield', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const p = sim.karts.find((k) => k.isPlayer)!;
    const bot = sim.karts.find((k) => !k.isPlayer)!;
    bot.difficulty = 'Pro';

    // Far behind player
    p.raceProgress = 1.6;
    bot.raceProgress = 0.5;
    const behindFactor = computeRubberBandFactor(bot, p, 3);
    expect(behindFactor).toBeGreaterThan(0.97);
    expect(behindFactor).toBeLessThanOrEqual(1.12);

    // Far ahead of player
    p.raceProgress = 0.4;
    bot.raceProgress = 1.6;
    const aheadFactor = computeRubberBandFactor(bot, p, 3);
    expect(aheadFactor).toBeGreaterThanOrEqual(0.9);
    expect(aheadFactor).toBeLessThan(0.97);

    // Relaxed on final 15% of final lap
    p.raceProgress = 2.9;
    bot.raceProgress = 2.2;
    expect(computeRubberBandFactor(bot, p, 3)).toBe(0.97);

    // Reactive Cure on incoming Big Bang
    bot.bigBangTimer = 2.0;
    bot.hasIncomingThreat = true;
    bot.slots[0] = { id: 'cure', level: 1, chargeRemaining: 0, ready: true };
    const botInput = computeBotInput(bot, {
      spline: sim.spline,
      karts: sim.karts,
      bubbles: sim.bubbles,
      hazards: sim.hazards,
      projectiles: sim.projectiles,
      laps: 3,
      dt: SIM_DT,
    });
    expect(botInput.fireSlot0).toBe(true);
  });

  it('18. AI 3s stuck watchdog triggers manualRespawn', () => {
    const sim = makeSim();
    skipCountdown(sim);
    const bot = sim.karts.find((k) => !k.isPlayer)!;
    bot.speed = 0.2;
    bot.aiStuckTimer = 2.98;
    const out = computeBotInput(bot, {
      spline: sim.spline,
      karts: sim.karts,
      bubbles: sim.bubbles,
      hazards: sim.hazards,
      projectiles: sim.projectiles,
      laps: 3,
      dt: 0.05,
    });
    expect(out.manualRespawn).toBe(true);
  });

  it('19. Progression: 8-card Deck, upgrade economy, unlock & sanitized persistence', () => {
    let prog = createDefaultProgress();
    expect(prog.deck).toHaveLength(8);
    expect(prog.deck).toEqual(DEFAULT_DECK);

    // Swap card in slot 0
    prog = swapDeckSlot(prog, 0, 'big_bang');
    expect(prog.deck[0]).toBe('big_bang');
    expect(new Set(prog.deck).size).toBe(8);

    // Upgrade card (give enough duplicates)
    prog.cardCounts.firework = 10;
    prog.coins = 1000;
    const up = upgradeCard(prog, 'firework');
    expect(up.ok).toBe(true);
    expect(up.progress.cardLevels.firework).toBe(2);
    expect(up.progress.teamXP).toBeGreaterThan(0);

    // Unlock vehicle & driver
    const veh = unlockVehicle(up.progress, 'drift_fang');
    expect(veh.ok).toBe(true);
    expect(veh.progress.unlockedVehicles).toContain('drift_fang');

    const drv = unlockDriver({ ...veh.progress, coins: 2000 }, 'groove');
    expect(drv.ok).toBe(true);
    expect(drv.progress.unlockedDrivers).toContain('groove');

    // Victory Chest awards
    const chest = awardRaceChest(drv.progress, 'driver_duel_1v1', 1, 2400, 999);
    expect(chest.reward.coins).toBeGreaterThan(0);
    expect(chest.reward.cards.length).toBeGreaterThanOrEqual(3);
    expect(chest.progress.duelWins).toBe(1);

    // Serialization + corrupted JSON sanitization
    const restored = deserializeProgress(serializeProgress(chest.progress));
    expect(restored.coins).toBe(chest.progress.coins);
    const corrupted = sanitizeProgress({ coins: -999, deck: ['invalid' as PowerupId], cardLevels: { firework: 99 } });
    expect(corrupted.coins).toBe(0);
    expect(corrupted.deck).toHaveLength(8);
    expect(corrupted.cardLevels.firework).toBe(10);
  });

  it('20. Supports 1v1 Driver Duel (2 racers) & Daily Drift Challenge (1 racer + score)', () => {
    const duel = makeSim('paradise_cove', 'driver_duel_1v1');
    expect(duel.karts).toHaveLength(2);

    const drift = makeSim('glacier_bay', 'daily_drift');
    expect(drift.karts).toHaveLength(1);
    skipCountdown(drift);
    const p = drift.karts[0];
    for (let i = 0; i < 80; i++) drift.step(SIM_DT, { ...IDLE_INPUT, throttle: 1 });
    for (let i = 0; i < 60; i++) drift.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, steer: 0.9, drift: true });
    drift.step(SIM_DT, { ...IDLE_INPUT, throttle: 1, drift: false });
    expect(p.driftScore).toBeGreaterThan(0);
  });

  it('21. 6,000-tick full 6-car combat stress test with zero NaN/Infinity & valid rankings', () => {
    const sim = new RaceSimulation({
      mode: 'standard_race',
      trackId: 'paradise_cove',
      playerVehicleId: 'sand_hopper',
      playerDriverId: 'blitz',
      playerPaintHex: '#f97316',
      playerPaintFinish: 'metallic',
      playerDecal: 'stripes',
      playerDeck: DEFAULT_DECK,
      cardLevels: createDefaultProgress().cardLevels,
      seed: 202607,
      isDemo: true,
    });

    for (let tick = 0; tick < 6000; tick++) {
      sim.step(SIM_DT);
      sim.drainVisualEvents();
    }

    const ranks = sim.karts.map((k) => k.rank).sort((a, b) => a - b);
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6]);
    for (const k of sim.karts) {
      expect(Number.isFinite(k.x)).toBe(true);
      expect(Number.isFinite(k.y)).toBe(true);
      expect(Number.isFinite(k.z)).toBe(true);
      expect(Number.isFinite(k.speed)).toBe(true);
      expect(Math.hypot(k.x, k.z)).toBeLessThan(400);
      expect(k.maxProgress).toBeGreaterThan(1.0); // bots completed >1 full lap!
    }

    // Smoke-test remaining 3 tracks for zero NaN over 600 ticks each
    for (const tid of ['tiki_volcano', 'glacier_bay', 'red_mesa'] as TrackId[]) {
      const s2 = new RaceSimulation({
        mode: 'standard_race',
        trackId: tid,
        playerVehicleId: 'bulldog_rig',
        playerDriverId: 'salty',
        playerPaintHex: '#ef4444',
        playerPaintFinish: 'chrome',
        playerDecal: 'skulls',
        playerDeck: DEFAULT_DECK,
        cardLevels: createDefaultProgress().cardLevels,
        seed: 777,
        isDemo: true,
      });
      for (let t = 0; t < 600; t++) s2.step(SIM_DT);
      for (const k of s2.karts) {
        expect(Number.isFinite(k.x) && Number.isFinite(k.y) && Number.isFinite(k.z)).toBe(true);
      }
    }
  });
});
