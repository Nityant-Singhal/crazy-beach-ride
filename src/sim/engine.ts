// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import { computeBotInput, computeRubberBandFactor } from './ai';
import {
  BOT_PROFILES,
  DEFAULT_DECK,
  DRIVER_MAP,
  POWERUP_MAP,
  TRACK_MAP,
  VEHICLE_MAP,
  getPowerupDuration,
  getPowerupMagnitude,
  getShieldCharges,
} from './catalog';
import { SeededRng } from './rng';
import { TrackSpline } from './spline';
import {
  ABILITY_INITIAL_COOLDOWN,
  AIR_GRAVITY_MULT,
  BASE_GRAVITY,
  CRASH_DURATION,
  DRIFT_BOOST_DURATIONS,
  DRIFT_BOOST_MULTS,
  DRIFT_TIER_TIMES,
  EQUIP_CHARGE_TIME,
  RESPAWN_INVULN_DURATION,
  SIM_DT,
  type DriverId,
  type EventFeedItem,
  type GameModeType,
  type HazardEntity,
  type HazardKind,
  type KartInput,
  type KartState,
  type PowerupBubble,
  type PowerupId,
  type ProjectileEntity,
  type ProjectileKind,
  type RaceConfig,
  type RacePhase,
  type RaceSnapshot,
  type SimVisualEvent,
  type StandingEntry,
  type SurfaceType,
  type TrackDef,
  type TrackPropState,
} from './types';

function wrapAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function surfaceSpeedFactor(surface: SurfaceType, strengthMass: number): number {
  const mitigation = clamp((strengthMass - 0.7) * 0.45, 0, 0.28);
  switch (surface) {
    case 'asphalt':
    case 'boost_pad':
      return 1.0;
    case 'dirt':
      return Math.min(1.0, 0.94 + mitigation * 0.25);
    case 'sand':
      return Math.min(1.0, 0.86 + mitigation * 0.45);
    case 'mud':
      return Math.min(0.95, 0.76 + mitigation * 0.6);
    case 'ice':
      return 0.99;
    case 'deep_water':
      return Math.min(0.88, 0.72 + mitigation * 0.45);
    case 'lava':
      return 0.6;
  }
}

function surfaceGripFactor(surface: SurfaceType): number {
  switch (surface) {
    case 'asphalt':
    case 'boost_pad':
      return 1.0;
    case 'dirt':
      return 0.88;
    case 'sand':
      return 0.82;
    case 'mud':
      return 0.7;
    case 'ice':
      return 0.4;
    case 'deep_water':
      return 0.72;
    case 'lava':
      return 0.7;
  }
}

/**
 * Pure, deterministic, headless fixed-timestep kart combat simulation engine.
 */
export class RaceSimulation {
  readonly config: RaceConfig;
  readonly track: TrackDef;
  readonly spline: TrackSpline;
  readonly rng: SeededRng;

  phase: RacePhase;
  mode: GameModeType;
  elapsedTime = 0;
  countdownTimer = 3.2;
  countdownStep = 3;
  private lastCountdownStep = 4;

  karts: KartState[] = [];
  projectiles: ProjectileEntity[] = [];
  hazards: HazardEntity[] = [];
  bubbles: PowerupBubble[] = [];
  props: TrackPropState[] = [];
  eventFeed: EventFeedItem[] = [];
  visualEvents: SimVisualEvent[] = [];

  private nextEntityId = 1;
  private playerCardLevels: Record<PowerupId, number>;
  private finishedAt = 0;

  constructor(config: RaceConfig) {
    this.config = config;
    this.track = TRACK_MAP[config.trackId];
    this.spline = new TrackSpline(this.track.controlPoints, 20);
    this.rng = new SeededRng(config.seed ?? 0x42454143);
    this.mode = config.mode;
    this.phase = config.isDemo ? 'title_demo' : 'countdown';
    this.playerCardLevels = { ...config.cardLevels };

    this.initGrid();
    this.initBubbles();
    this.initProps();
  }

  /** Pops all accumulated visual/audio events for the renderer & sound system. */
  drainVisualEvents(): SimVisualEvent[] {
    if (this.visualEvents.length === 0) return [];
    const out = this.visualEvents;
    this.visualEvents = [];
    return out;
  }

  private emitVisual(evt: SimVisualEvent): void {
    this.visualEvents.push(evt);
  }

  private pushFeed(
    attacker: KartState,
    target: KartState,
    powerupId: PowerupId | DriverId,
    powerupName: string
  ): void {
    this.eventFeed.unshift({
      id: this.nextEntityId++,
      timestamp: this.elapsedTime,
      attackerName: attacker.name,
      attackerColor: attacker.paintHex,
      targetName: target.name,
      targetColor: target.paintHex,
      powerupId,
      powerupName,
      isPlayerHit: target.isPlayer && attacker.id !== target.id,
      isPlayerFire: attacker.isPlayer,
      ttl: 5.5,
    });
    if (this.eventFeed.length > 6) this.eventFeed.length = 6;
  }

  private initGrid(): void {
    const isDuel = this.mode === 'driver_duel_1v1';
    const isDrift = this.mode === 'daily_drift';
    const totalRacers = this.config.isDemo ? 6 : isDrift ? 1 : isDuel ? 2 : 6;
    const shuffledBots = this.rng.shuffle(BOT_PROFILES);

    const startSOffsets = [-0.012, -0.012, -0.022, -0.022, -0.032, -0.032];
    const startLatOffsets = [-4.2, 4.2, -4.2, 4.2, -4.2, 4.2];

    for (let i = 0; i < totalRacers; i++) {
      const isPlayer = !this.config.isDemo && i === 0;
      const bot = shuffledBots[i % shuffledBots.length];
      const vehId = isPlayer ? this.config.playerVehicleId : bot.vehicleId;
      const veh = VEHICLE_MAP[vehId] ?? VEHICLE_MAP.sand_hopper;
      const driverId = isPlayer ? this.config.playerDriverId : bot.driverId;
      const deckSrc = isPlayer
        ? this.config.playerDeck.length >= 4
          ? this.config.playerDeck
          : DEFAULT_DECK
        : bot.deck;
      const deckOrder = this.rng.shuffle(deckSrc);

      // Swap player into row 2 (or rear slot in 1v1 Duel) with zero grid overlap
      const gridIdx =
        totalRacers === 1
          ? 0
          : isDuel
            ? i === 0
              ? 1
              : 0
            : this.config.isDemo
              ? i
              : i === 0
                ? 2
                : i === 2
                  ? 0
                  : i;
      // Put demo pack cruising down the sunlit curved beach (well past start gantry!)
      const rawS = this.config.isDemo
        ? (0.14 + startSOffsets[gridIdx % startSOffsets.length] * 1.4) % 1
        : (1 + startSOffsets[gridIdx % startSOffsets.length]) % 1;
      const sample = this.spline.sampleAtS(rawS);
      const lat = totalRacers === 1 ? 0 : startLatOffsets[gridIdx % startLatOffsets.length];
      const x = sample.pos.x + sample.right.x * lat;
      const z = sample.pos.z + sample.right.z * lat;
      const heading = Math.atan2(sample.forward.x, -sample.forward.z);
      const initSpeed = this.config.isDemo ? 26 : 0;

      this.karts.push({
        id: isPlayer ? 'player' : `bot_${i}`,
        index: i,
        name: isPlayer ? this.config.playerName ?? 'You' : bot.name,
        isPlayer,
        vehicleId: veh.id,
        archetype: veh.archetype,
        driverId,
        difficulty: isPlayer ? 'Pro' : bot.difficulty,
        paintHex: isPlayer ? this.config.playerPaintHex : bot.paintHex,
        accentHex: veh.accentColor,
        paintFinish: isPlayer ? this.config.playerPaintFinish : bot.paintFinish,
        decal: isPlayer ? this.config.playerDecal : bot.decal,
        deck: deckSrc.slice(),
        deckIndex: 0,
        deckOrder,
        stats: { ...veh.stats },

        x,
        y: sample.pos.y,
        z,
        vx: sample.forward.x * initSpeed,
        vy: 0,
        vz: sample.forward.z * initSpeed,
        heading,
        pitch: 0,
        roll: 0,
        angularVel: 0,
        speed: initSpeed,
        forwardSpeed: initSpeed,
        steerAngle: 0,
        grounded: true,
        groundY: sample.pos.y,
        surface: sample.surface,
        wheelSpin: 0,
        suspension: [0.25, 0.25, 0.25, 0.25],
        suspensionVel: [0, 0, 0, 0],
        airTime: 0,

        drifting: false,
        driftDir: 0,
        driftCharge: 0,
        driftTier: 0,

        nearestNodeIdx: sample.nodeIdx,
        splineS: rawS,
        prevSplineS: rawS,
        lateralOffset: lat,
        lap: 1,
        maxProgress: 0,
        raceProgress: rawS > 0.5 ? rawS - 1 : rawS,
        rank: i + 1,
        finished: false,
        finishTime: 0,
        wrongWay: false,
        lastSafeNodeIdx: sample.nodeIdx,

        driftScore: 0,
        currentDriftPoints: 0,

        slots: [
          { id: null, level: 1, chargeRemaining: 0, ready: false },
          { id: null, level: 1, chargeRemaining: 0, ready: false },
        ],
        abilityCooldown: ABILITY_INITIAL_COOLDOWN,
        abilityUsed: false,
        abilityActiveTimer: 0,
        abilityKind: null,

        boostTimer: 0,
        boostMult: 1,
        autopilotTimer: 0,
        autopilotKind: null,
        shieldCharges: 0,
        shieldTimer: 0,
        untouchableTimer: 0,
        frozenTimer: 0,
        confusedTimer: 0,
        jammerTimer: 0,
        donutTimer: 0,
        discoTimer: 0,
        roxyArmorTimer: 0,
        slipSpinTimer: 0,

        crashTimer: 0,
        invulnTimer: 0,
        ejectionProgress: 0,

        bigBangTimer: 0,
        bigBangSourceId: null,
        bigBangRadius: 16,
        hasIncomingThreat: false,

        aiLaneOffset: lat * 0.4,
        aiLaneTimer: this.rng.range(0, 0.3),
        aiStuckTimer: 0,
        aiDecisionCooldown: this.rng.range(0.6, 1.4),
        aiAbilityDelay: this.rng.range(1.5, 6.0),
        aiHazardTrailTimer: 0,
        aiLastProgressCheck: 0,
        aiReverseTimer: 0,
      });
    }

    this.updateRankings();
  }

  private initBubbles(): void {
    const offsets = [-6.6, -2.2, 2.2, 6.6];
    for (const sRow of this.track.bubbleRows) {
      const sample = this.spline.sampleAtS(sRow);
      for (const lat of offsets) {
        this.bubbles.push({
          id: this.nextEntityId++,
          x: sample.pos.x + sample.right.x * lat,
          y: sample.pos.y + 1.35,
          z: sample.pos.z + sample.right.z * lat,
          splineS: sRow,
          lateralOffset: lat,
          respawnTimer: 0,
          bobPhase: this.rng.range(0, Math.PI * 2),
        });
      }
    }
  }

  private initProps(): void {
    for (const p of this.track.props) {
      const radius =
        p.kind === 'hut'
          ? 2.8 * p.scale
          : p.kind === 'rock_arch'
            ? 0
            : p.kind === 'barrel'
              ? 1.0 * p.scale
              : 1.4 * p.scale;
      this.props.push({
        id: this.nextEntityId++,
        kind: p.kind,
        x: p.x,
        y: p.y,
        z: p.z,
        rotation: p.rotation,
        scale: p.scale,
        radius,
        destructible: p.destructible,
        destroyed: false,
        respawnTimer: 0,
      });
    }
  }

  private getCardLevelForKart(kart: KartState, id: PowerupId): number {
    if (kart.isPlayer) return clamp(this.playerCardLevels[id] ?? 1, 1, 10);
    if (kart.difficulty === 'Champion') return 5;
    if (kart.difficulty === 'Pro') return 3;
    return 1;
  }

  private drawFromDeck(kart: KartState): PowerupId {
    if (kart.deckOrder.length === 0) kart.deckOrder = this.rng.shuffle(DEFAULT_DECK);
    const id = kart.deckOrder[kart.deckIndex % kart.deckOrder.length];
    kart.deckIndex++;
    if (kart.deckIndex >= kart.deckOrder.length) {
      kart.deckOrder = this.rng.shuffle(kart.deck);
      kart.deckIndex = 0;
    }
    return id;
  }

  setPaused(paused: boolean): void {
    if (paused && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.phase = 'paused';
    } else if (!paused && this.phase === 'paused') {
      this.phase = this.countdownTimer > 0 ? 'countdown' : 'racing';
    }
  }

  /**
   * Advances simulation by exactly `dt` seconds (caller passes SIM_DT = 1/60).
   */
  step(dt: number, playerInput?: KartInput): void {
    if (this.phase === 'paused') return;

    // Decay event feed TTLs
    for (let i = this.eventFeed.length - 1; i >= 0; i--) {
      this.eventFeed[i].ttl -= dt;
      if (this.eventFeed[i].ttl <= 0) this.eventFeed.splice(i, 1);
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      this.countdownStep = Math.max(0, Math.ceil(this.countdownTimer));
      if (this.countdownStep < this.lastCountdownStep && this.countdownStep > 0) {
        this.lastCountdownStep = this.countdownStep;
        this.emitVisual({
          kind: 'countdown_beep',
          x: 0,
          y: 0,
          z: 0,
          color: '#fde047',
          scale: 1,
          countdown: this.countdownStep,
        });
      }
      // Subtle suspension settle during countdown
      for (const k of this.karts) this.updateSuspension(k, dt);
      if (this.countdownTimer <= 0) {
        this.countdownTimer = 0;
        this.countdownStep = 0;
        this.phase = 'racing';
        this.emitVisual({
          kind: 'countdown_go',
          x: 0,
          y: 0,
          z: 0,
          color: '#22c55e',
          scale: 1.5,
        });
      }
      return;
    }

    if (this.phase === 'finished') {
      this.finishedAt += dt;
      // Gently let AI cruise finished karts for cinematic post-race background
      for (const k of this.karts) {
        const input = computeBotInput(k, {
          spline: this.spline,
          karts: this.karts,
          bubbles: this.bubbles,
          hazards: this.hazards,
          projectiles: this.projectiles,
          laps: this.track.laps,
          dt,
        });
        input.throttle = 0.55;
        input.fireSlot0 = false;
        input.fireSlot1 = false;
        input.activateAbility = false;
        this.stepKart(k, input, dt);
      }
      this.updateProjectiles(dt);
      return;
    }

    // Active racing or live title_demo
    this.elapsedTime += dt;

    // Reset incoming threat flag before scanning active projectiles
    for (const k of this.karts) {
      k.hasIncomingThreat = k.bigBangTimer > 0;
    }
    for (const p of this.projectiles) {
      if (p.targetId) {
        const t = this.karts.find((k) => k.id === p.targetId);
        if (t) t.hasIncomingThreat = true;
      }
    }

    // Step every kart
    const player = this.karts.find((k) => k.isPlayer);
    for (const kart of this.karts) {
      let input: KartInput;
      if (kart.isPlayer && playerInput && this.phase === 'racing' && !kart.finished) {
        input = playerInput;
      } else {
        input = computeBotInput(kart, {
          spline: this.spline,
          karts: this.karts,
          bubbles: this.bubbles,
          hazards: this.hazards,
          projectiles: this.projectiles,
          laps: this.track.laps,
          dt,
        });
      }

      if (input.manualRespawn && kart.crashTimer <= 0) {
        this.respawnKartAtSafeNode(kart, false);
      }

      this.stepKart(kart, input, dt, player);
    }

    this.resolveKartCollisions();
    this.updateBubbles(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateProps(dt);
    this.updateRankings();

    // Daily Drift mode ends when player finishes 1 lap or 90 seconds, or standard ends when player crosses final lap
    if (this.phase === 'racing' && player) {
      if (this.mode === 'daily_drift' && (player.finished || this.elapsedTime >= 90)) {
        if (!player.finished) {
          player.finished = true;
          player.finishTime = this.elapsedTime;
          player.driftScore += Math.round(player.currentDriftPoints);
          player.currentDriftPoints = 0;
        }
        this.phase = 'finished';
        this.emitVisual({
          kind: 'confetti',
          x: player.x,
          y: player.y + 4,
          z: player.z,
          color: '#fde047',
          scale: 2,
          isPlayer: true,
        });
        this.emitVisual({
          kind: 'race_finish',
          x: player.x,
          y: player.y,
          z: player.z,
          color: '#22c55e',
          scale: 1,
          isPlayer: true,
        });
      } else if (player.finished) {
        this.phase = 'finished';
        this.emitVisual({
          kind: 'confetti',
          x: player.x,
          y: player.y + 4,
          z: player.z,
          color: '#fde047',
          scale: 2,
          isPlayer: true,
        });
        this.emitVisual({
          kind: 'race_finish',
          x: player.x,
          y: player.y,
          z: player.z,
          color: player.rank <= 3 ? '#22c55e' : '#38bdf8',
          scale: 1,
          isPlayer: true,
        });
      }
    }
  }

  private stepKart(
    k: KartState,
    input: KartInput,
    dt: number,
    player?: KartState
  ): void {
    // Tick powerup equip charge timers
    for (const slot of k.slots) {
      if (slot.id && !slot.ready) {
        slot.chargeRemaining -= dt;
        if (slot.chargeRemaining <= 0) {
          slot.chargeRemaining = 0;
          slot.ready = true;
        }
      }
    }

    // Tick ability initial cooldown
    if (!k.abilityUsed && k.abilityCooldown > 0) {
      k.abilityCooldown = Math.max(0, k.abilityCooldown - dt);
    }

    // Tick active timers
    if (k.invulnTimer > 0) k.invulnTimer = Math.max(0, k.invulnTimer - dt);
    if (k.boostTimer > 0) {
      k.boostTimer = Math.max(0, k.boostTimer - dt);
      if (k.boostTimer === 0) k.boostMult = 1;
    }
    if (k.autopilotTimer > 0) {
      k.autopilotTimer = Math.max(0, k.autopilotTimer - dt);
      if (k.autopilotTimer === 0) k.autopilotKind = null;
    }
    if (k.shieldTimer > 0) {
      k.shieldTimer = Math.max(0, k.shieldTimer - dt);
      if (k.shieldTimer === 0) k.shieldCharges = 0;
    }
    if (k.untouchableTimer > 0) k.untouchableTimer = Math.max(0, k.untouchableTimer - dt);
    if (k.frozenTimer > 0) k.frozenTimer = Math.max(0, k.frozenTimer - dt);
    if (k.confusedTimer > 0) k.confusedTimer = Math.max(0, k.confusedTimer - dt);
    if (k.jammerTimer > 0) k.jammerTimer = Math.max(0, k.jammerTimer - dt);
    if (k.donutTimer > 0) k.donutTimer = Math.max(0, k.donutTimer - dt);
    if (k.discoTimer > 0) k.discoTimer = Math.max(0, k.discoTimer - dt);
    if (k.roxyArmorTimer > 0) k.roxyArmorTimer = Math.max(0, k.roxyArmorTimer - dt);
    if (k.slipSpinTimer > 0) k.slipSpinTimer = Math.max(0, k.slipSpinTimer - dt);

    // Big Bang overhead countdown!
    if (k.bigBangTimer > 0) {
      k.bigBangTimer -= dt;
      if (k.bigBangTimer <= 0) {
        this.detonateBigBang(k);
      }
    }

    // Active driver ability trails (Blitz fire patches, Koa flower patches)
    if (k.abilityActiveTimer > 0) {
      k.abilityActiveTimer = Math.max(0, k.abilityActiveTimer - dt);
      if (k.abilityKind === 'blitz' || k.abilityKind === 'koa') {
        k.aiHazardTrailTimer -= dt;
        if (k.aiHazardTrailTimer <= 0 && k.grounded) {
          k.aiHazardTrailTimer = 0.24;
          const fx = Math.sin(k.heading);
          const fz = -Math.cos(k.heading);
          this.spawnHazard(
            k.abilityKind === 'blitz' ? 'fire_patch' : 'flower_patch',
            k.id,
            k.x - fx * 3.0,
            k.y,
            k.z - fz * 3.0,
            5.5,
            0.35
          );
        }
      }
      if (k.abilityActiveTimer === 0) k.abilityKind = null;
    }

    // Handle Crash + Driver Ejection (1.4s)
    if (k.crashTimer > 0) {
      k.crashTimer -= dt;
      k.ejectionProgress = clamp(1 - k.crashTimer / CRASH_DURATION, 0, 1);
      k.vx *= Math.pow(0.08, dt);
      k.vz *= Math.pow(0.08, dt);
      k.heading += 5.5 * dt;
      k.x += k.vx * dt;
      k.z += k.vz * dt;
      k.speed = Math.hypot(k.vx, k.vz);
      k.forwardSpeed = k.speed;
      k.drifting = false;
      k.driftCharge = 0;
      k.driftTier = 0;
      if (k.crashTimer <= 0) {
        this.respawnKartAtSafeNode(k, true);
      }
      this.updateSuspension(k, dt);
      return;
    }
    k.ejectionProgress = 0;

    // Powerup & Ability triggers (Cure always works even if Frozen or Jammed!)
    if (input.fireSlot0 && k.slots[0].ready && k.slots[0].id) {
      const canFire0 =
        k.slots[0].id === 'cure' || (k.jammerTimer <= 0 && k.frozenTimer <= 0);
      if (canFire0) this.firePowerupSlot(k, 0);
    } else if (input.fireSlot1 && k.slots[1].ready && k.slots[1].id) {
      const canFire1 =
        k.slots[1].id === 'cure' || (k.jammerTimer <= 0 && k.frozenTimer <= 0);
      if (canFire1) this.firePowerupSlot(k, 1);
    }
    if (input.activateAbility && !k.abilityUsed && k.abilityCooldown <= 0 && k.frozenTimer <= 0) {
      this.activateDriverAbility(k);
    }

    // Determine effective steering & throttle
    let steerInput = clamp(input.steer, -1, 1);
    let throttleInput = clamp(input.throttle, -1, 1);

    if (k.confusedTimer > 0) steerInput = -steerInput;
    if (k.discoTimer > 0) {
      steerInput += Math.sin(this.elapsedTime * 7.5 + k.index) * 0.72;
      steerInput = clamp(steerInput, -1, 1);
    }
    if (k.frozenTimer > 0) {
      steerInput *= 0.15;
      throttleInput = 0;
    }
    if (k.slipSpinTimer > 0) {
      k.heading += 7.2 * dt;
      steerInput = 0;
      throttleInput *= 0.35;
    }

    // Autopilot steering & boost override
    if (k.autopilotTimer > 0) {
      const look = this.spline.sampleAtS(k.splineS + 0.032);
      const correctH = Math.atan2(look.pos.x - k.x, -(look.pos.z - k.z));
      steerInput = clamp(wrapAngle(correctH - k.heading) * 3.5, -1, 1);
      throttleInput = 1.0;
    }

    // Project onto track to read surface, elevation, ramp & boostPad
    const proj = this.spline.projectToSpline(k.x, k.z, k.nearestNodeIdx);
    const node = this.spline.nodes[proj.nearestNodeIdx];
    k.nearestNodeIdx = proj.nearestNodeIdx;
    k.groundY = proj.worldPt.y;
    k.surface = node.surface;
    k.lateralOffset = proj.lateralOffset;

    if (node.isRespawnSafe && Math.abs(proj.lateralOffset) < node.width * 0.45) {
      k.lastSafeNodeIdx = node.index;
    }

    // Trigger boost pad
    if (node.boostPad && k.grounded && Math.abs(proj.lateralOffset) < node.width * 0.42) {
      if (k.boostTimer < 0.7) {
        k.boostTimer = 1.2;
        k.boostMult = Math.max(k.boostMult, 1.38);
        this.emitVisual({
          kind: 'boost_burst',
          x: k.x,
          y: k.y + 0.5,
          z: k.z,
          color: '#22d3ee',
          scale: 1.1,
          isPlayer: k.isPlayer,
        });
      }
    }

    // Surface hazards (lava banks crash off-center, deep_water splashes & slows)
    const onLavaBank =
      k.surface === 'lava' && Math.abs(proj.lateralOffset) > node.width * 0.3;
    if (k.grounded && onLavaBank && k.untouchableTimer <= 0 && k.autopilotTimer <= 0) {
      this.emitVisual({
        kind: 'lava_splash',
        x: k.x,
        y: k.y,
        z: k.z,
        color: '#f97316',
        scale: 1.5,
        isPlayer: k.isPlayer,
      });
      this.crashKart(k, true);
      return;
    }
    if (k.grounded && k.surface === 'deep_water' && k.speed > 10 && Math.floor(this.elapsedTime * 12) % 2 === 0) {
      this.emitVisual({
        kind: 'splash',
        x: k.x,
        y: k.y,
        z: k.z,
        color: '#38bdf8',
        scale: 0.9,
        isPlayer: k.isPlayer,
      });
    }

    // Rubber-banding for AI bots
    const rubberBand = k.isPlayer ? 1.0 : computeRubberBandFactor(k, player, this.track.laps);
    const donutFactor = k.donutTimer > 0 ? 0.72 : 1.0;
    const isBoosting = k.boostTimer > 0 || k.untouchableTimer > 0 || k.autopilotTimer > 0;
    const surfSpeed = isBoosting ? 1.0 : surfaceSpeedFactor(k.surface, k.stats.strengthMass);
    const activeBoostMult = Math.max(
      k.boostTimer > 0 ? k.boostMult : 1,
      k.untouchableTimer > 0 ? 1.28 : 1,
      k.autopilotTimer > 0 ? 1.48 : 1
    );

    const maxSpeed = k.stats.topSpeed * rubberBand * surfSpeed * donutFactor * activeBoostMult;
    const accel = k.stats.acceleration * (isBoosting ? 1.85 : 1.0) * (k.donutTimer > 0 ? 0.72 : 1.0);

    // Drift state machine & 3-tier Mini-Turbo charging
    const canDrift =
      k.grounded && k.speed > (k.drifting ? 9 : 14) && k.slipSpinTimer <= 0 && k.frozenTimer <= 0;
    if (input.drift && canDrift && (k.drifting || Math.abs(steerInput) > 0.15)) {
      if (!k.drifting) {
        k.drifting = true;
        k.driftDir = steerInput >= 0 ? 1 : -1;
        k.driftCharge = 0;
        k.driftTier = 0;
      }
      // Drift charge fills faster when steering into the drift
      const intoTurnBonus = steerInput * k.driftDir > 0 ? 1.25 : 0.75;
      const archetypeDriftBonus = k.archetype === 'drift' ? 1.22 : 1.0;
      k.driftCharge += dt * intoTurnBonus * archetypeDriftBonus;

      if (k.driftCharge >= DRIFT_TIER_TIMES[2]) k.driftTier = 3;
      else if (k.driftCharge >= DRIFT_TIER_TIMES[1]) k.driftTier = 2;
      else if (k.driftCharge >= DRIFT_TIER_TIMES[0]) k.driftTier = 1;

      // Accumulate live drift points (used in Daily Drift mode)
      k.currentDriftPoints += dt * k.speed * (1 + k.driftTier * 0.6) * 4.5;
    } else if (k.drifting) {
      // Released drift -> pop Mini-Turbo!
      if (k.driftTier > 0) {
        const tierIdx = k.driftTier - 1;
        k.boostTimer = Math.max(k.boostTimer, DRIFT_BOOST_DURATIONS[tierIdx]);
        k.boostMult = Math.max(k.boostMult, DRIFT_BOOST_MULTS[tierIdx]);
        k.driftScore += Math.round(k.currentDriftPoints + k.driftTier * 120);
        this.emitVisual({
          kind: 'drift_pop',
          x: k.x,
          y: k.y + 0.4,
          z: k.z,
          color: k.driftTier === 3 ? '#c084fc' : k.driftTier === 2 ? '#fb923c' : '#22d3ee',
          scale: 0.9 + k.driftTier * 0.35,
          tier: k.driftTier,
          isPlayer: k.isPlayer,
        });
      } else {
        k.driftScore += Math.round(k.currentDriftPoints * 0.5);
      }
      k.currentDriftPoints = 0;
      k.drifting = false;
      k.driftDir = 0;
      k.driftCharge = 0;
      k.driftTier = 0;
    }

    // Steering response (smooth Mario Kart / arcade beach drift tuning!)
    let steerRate = 1.65 * k.stats.handling * donutFactor;
    if (k.drifting) {
      const driftSteer = k.driftDir * 0.38 + steerInput * 0.56;
      k.angularVel = driftSteer * steerRate * 0.92;
      k.steerAngle = driftSteer * 0.42;
    } else {
      const speedFactor = clamp(k.speed / 12, 0.25, 1.0);
      const revSign = k.forwardSpeed < -1 ? -1 : 1;
      k.angularVel = steerInput * steerRate * speedFactor * revSign;
      k.steerAngle = steerInput * 0.36;
    }

    k.heading = wrapAngle(k.heading + k.angularVel * dt);

    // Forward & Right basis from heading
    const fx = Math.sin(k.heading);
    const fz = -Math.cos(k.heading);
    const rx = Math.cos(k.heading);
    const rz = Math.sin(k.heading);

    // Decompose velocity into local forward & lateral
    let vFwd = k.vx * fx + k.vz * fz;
    let vLat = k.vx * rx + k.vz * rz;

    if (throttleInput > 0.01) {
      vFwd += accel * throttleInput * dt;
    } else if (throttleInput < -0.01) {
      if (vFwd > 2) vFwd += accel * 1.55 * throttleInput * dt; // strong braking
      else vFwd += accel * 0.65 * throttleInput * dt; // reverse
    } else {
      // Rolling drag
      vFwd *= Math.pow(0.45, dt);
    }

    // Boost pushes kart smoothly toward boosted maxSpeed
    if (isBoosting && vFwd < maxSpeed * 0.92) {
      vFwd = Math.min(maxSpeed, vFwd + accel * 1.7 * dt);
    }

    // Clamp top speed smoothly
    if (vFwd > maxSpeed) {
      vFwd += (maxSpeed - vFwd) * Math.min(1, dt * 3.8);
    }
    const maxReverse = -14;
    if (vFwd < maxReverse) vFwd = maxReverse;

    // Lateral grip (drift & ice slide out excitingly!)
    const baseGrip = surfaceGripFactor(k.surface) * (k.drifting ? 0.36 : 1.0);
    const gripDecay = Math.exp(-baseGrip * 8.5 * dt);
    vLat *= gripDecay;

    // Reconstruct world XZ velocity
    k.vx = fx * vFwd + rx * vLat;
    k.vz = fz * vFwd + rz * vLat;
    k.forwardSpeed = vFwd;
    k.speed = Math.hypot(k.vx, k.vz);
    k.wheelSpin += (k.forwardSpeed / 0.55) * dt;

    // Horizontal position step
    k.x += k.vx * dt;
    k.z += k.vz * dt;

    // Vertical physics: Jump Ramps + snappy 1.75× air gravity + auto-leveling
    const updatedProj = this.spline.projectToSpline(k.x, k.z, k.nearestNodeIdx);
    const updatedNode = this.spline.nodes[updatedProj.nearestNodeIdx];
    const targetGroundY = updatedProj.worldPt.y;

    if (k.grounded && updatedNode.isJumpRamp && Math.abs(updatedProj.lateralOffset) < updatedNode.width * 0.45 && k.forwardSpeed > 16) {
      k.grounded = false;
      k.vy = Math.max(k.vy, 11.5 + k.forwardSpeed * 0.12);
      this.emitVisual({
        kind: 'jump_launch',
        x: k.x,
        y: k.y,
        z: k.z,
        color: '#fde047',
        scale: 1.0,
        isPlayer: k.isPlayer,
      });
    }

    if (k.grounded && k.y <= targetGroundY + 0.55 && k.vy <= 0) {
      k.y = targetGroundY;
      k.vy = 0;
      k.airTime = 0;
    } else {
      k.grounded = false;
      k.airTime += dt;
      k.vy -= BASE_GRAVITY * AIR_GRAVITY_MULT * dt;
      k.y += k.vy * dt;
      if (k.y <= targetGroundY) {
        k.y = targetGroundY;
        // Landing suspension squash
        if (k.vy < -6) {
          const impact = clamp(-k.vy / 20, 0.2, 0.75);
          k.suspensionVel[0] += impact * 7;
          k.suspensionVel[1] += impact * 7;
          k.suspensionVel[2] += impact * 8;
          k.suspensionVel[3] += impact * 8;
        }
        k.vy = 0;
        k.grounded = true;
        k.airTime = 0;
      }
    }

    // Soft elastic outer track barrier walls (keeps action fast & never lost off-map)
    const maxWall = updatedNode.width * 0.5 + 2.4;
    if (Math.abs(updatedProj.lateralOffset) > maxWall) {
      const sign = updatedProj.lateralOffset > 0 ? 1 : -1;
      const pen = Math.abs(updatedProj.lateralOffset) - maxWall;
      k.x -= updatedProj.right.x * sign * pen;
      k.z -= updatedProj.right.z * sign * pen;
      const outwardVel = k.vx * updatedProj.right.x * sign + k.vz * updatedProj.right.z * sign;
      if (outwardVel > 0) {
        k.vx -= updatedProj.right.x * sign * outwardVel * 1.35;
        k.vz -= updatedProj.right.z * sign * outwardVel * 1.35;
        k.vx *= 0.88;
        k.vz *= 0.88;
      }
      // Re-project once clamped
      const clampedProj = this.spline.projectToSpline(k.x, k.z, updatedProj.nearestNodeIdx);
      k.lateralOffset = clampedProj.lateralOffset;
      k.splineS = clampedProj.s;
    } else {
      k.lateralOffset = updatedProj.lateralOffset;
      k.splineS = updatedProj.s;
    }

    // Pitch & roll visual dynamics (auto-leveling smoothly in air)
    const targetPitch = k.grounded
      ? clamp(-updatedProj.forward.y * 0.9, -0.35, 0.35)
      : clamp(k.vy * 0.018, -0.28, 0.28);
    const targetRoll = k.grounded ? clamp(-steerInput * 0.12 - (k.drifting ? k.driftDir * 0.11 : 0), -0.28, 0.28) : 0;
    k.pitch += (targetPitch - k.pitch) * Math.min(1, dt * 8);
    k.roll += (targetRoll - k.roll) * Math.min(1, dt * 8);

    // Update lap & spline race progress (wrap detection across s = 0)
    const ds = k.splineS - k.prevSplineS;
    if (ds < -0.55) {
      // Crossed finish line forward!
      if (k.raceProgress > 0.3) {
        k.lap += 1;
        if (k.isPlayer) {
          this.emitVisual({
            kind: 'lap_complete',
            x: k.x,
            y: k.y + 1,
            z: k.z,
            color: '#fde047',
            scale: 1,
            isPlayer: true,
          });
        }
        const totalLaps = this.mode === 'daily_drift' ? 1 : this.track.laps;
        if (!k.finished && k.lap > totalLaps) {
          k.finished = true;
          k.finishTime = this.elapsedTime;
          k.lap = totalLaps;
        }
      }
    } else if (ds > 0.55) {
      // Crossed finish line backward
      if (k.lap > 1 && !k.finished) {
        k.lap -= 1;
      }
    }
    k.prevSplineS = k.splineS;

    // Initial grid behind start line (s ~ 0.98) should have negative progress until crossing s=0
    if (k.lap === 1 && k.maxProgress < 0.25 && k.splineS > 0.7) {
      k.raceProgress = k.splineS - 1;
    } else {
      k.raceProgress = k.finished
        ? this.track.laps + 1 - k.finishTime * 0.0001
        : k.lap - 1 + k.splineS;
    }
    if (k.raceProgress > k.maxProgress) k.maxProgress = k.raceProgress;

    // Wrong-way detection
    const align = fx * updatedProj.forward.x + fz * updatedProj.forward.z;
    k.wrongWay = k.speed > 4 && align < -0.45 && k.crashTimer <= 0;

    this.updateSuspension(k, dt);
  }

  private updateSuspension(k: KartState, dt: number): void {
    const rest = 0.28;
    const stiffness = 75;
    const damping = 11;
    const targets: [number, number, number, number] = k.grounded
      ? [
          clamp(rest - k.roll * 0.7 + k.pitch * 0.35 + Math.sin(k.wheelSpin * 0.7) * 0.04, 0, 0.95),
          clamp(rest + k.roll * 0.7 + k.pitch * 0.35 + Math.cos(k.wheelSpin * 0.7) * 0.04, 0, 0.95),
          clamp(rest - k.roll * 0.7 - k.pitch * 0.35 + Math.cos(k.wheelSpin * 0.65) * 0.05, 0, 0.95),
          clamp(rest + k.roll * 0.7 - k.pitch * 0.35 + Math.sin(k.wheelSpin * 0.65) * 0.05, 0, 0.95),
        ]
      : [0.02, 0.02, 0.02, 0.02];

    for (let i = 0; i < 4; i++) {
      const disp = targets[i] - k.suspension[i];
      const acc = disp * stiffness - k.suspensionVel[i] * damping;
      k.suspensionVel[i] += acc * dt;
      k.suspension[i] = clamp(k.suspension[i] + k.suspensionVel[i] * dt, 0, 1);
    }
  }

  private resolveKartCollisions(): void {
    const minDist = 2.65;
    for (let i = 0; i < this.karts.length; i++) {
      const a = this.karts[i];
      for (let j = i + 1; j < this.karts.length; j++) {
        const b = this.karts[j];
        if (Math.abs(a.y - b.y) > 2.6) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.001 || dist >= minDist) continue;

        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        const totalMass = a.stats.strengthMass + b.stats.strengthMass;
        const shareA = b.stats.strengthMass / totalMass;
        const shareB = a.stats.strengthMass / totalMass;

        a.x -= nx * overlap * shareA;
        a.z -= nz * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.z += nz * overlap * shareB;

        const knock = 9.5;
        a.vx -= nx * knock * shareA;
        a.vz -= nz * knock * shareA;
        b.vx += nx * knock * shareB;
        b.vz += nz * knock * shareB;

        // Ramming powerups & Roxy Derby Riot armor crash bumped rivals!
        const aRams = a.untouchableTimer > 0 || a.roxyArmorTimer > 0 || a.autopilotTimer > 0;
        const bRams = b.untouchableTimer > 0 || b.roxyArmorTimer > 0 || b.autopilotTimer > 0;
        if (aRams && !bRams) {
          this.applyOffensiveHit(b, a, a.roxyArmorTimer > 0 ? 'roxy' : 'angry_bull', a.roxyArmorTimer > 0 ? 'Derby Riot' : 'Ram Slam', 'crash');
        } else if (bRams && !aRams) {
          this.applyOffensiveHit(a, b, b.roxyArmorTimer > 0 ? 'roxy' : 'angry_bull', b.roxyArmorTimer > 0 ? 'Derby Riot' : 'Ram Slam', 'crash');
        }
      }
    }
  }

  private updateBubbles(dt: number): void {
    for (const b of this.bubbles) {
      b.bobPhase += dt * 3.1;
      if (b.respawnTimer > 0) {
        b.respawnTimer = Math.max(0, b.respawnTimer - dt);
        continue;
      }

      for (const k of this.karts) {
        if (k.crashTimer > 0) continue;
        if (Math.hypot(k.x - b.x, k.z - b.z) < 2.75 && Math.abs(k.y - (b.y - 1.35)) < 3.2) {
          // Give powerup into first empty slot
          const emptyIdx = k.slots[0].id === null ? 0 : k.slots[1].id === null ? 1 : -1;
          if (emptyIdx === 0 || emptyIdx === 1) {
            const pId = this.drawFromDeck(k);
            k.slots[emptyIdx] = {
              id: pId,
              level: this.getCardLevelForKart(k, pId),
              chargeRemaining: EQUIP_CHARGE_TIME,
              ready: false,
            };
          }
          b.respawnTimer = 4.5;
          this.emitVisual({
            kind: 'pickup',
            x: b.x,
            y: b.y,
            z: b.z,
            color: '#22d3ee',
            scale: 1,
            isPlayer: k.isPlayer,
          });
          break;
        }
      }
    }
  }

  private updateProps(dt: number): void {
    for (const p of this.props) {
      if (p.destroyed) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.destroyed = false;
        continue;
      }
      if (p.radius <= 0) continue;

      for (const k of this.karts) {
        const dx = k.x - p.x;
        const dz = k.z - p.z;
        const hitR = p.radius + 1.45;
        if (dx * dx + dz * dz < hitR * hitR && Math.abs(k.y - p.y) < 3.5) {
          if (p.destructible) {
            p.destroyed = true;
            p.respawnTimer = 18;
            this.emitVisual({
              kind: 'prop_destroy',
              x: p.x,
              y: p.y + 1.2,
              z: p.z,
              color: p.kind === 'barrel' ? '#f97316' : '#fcd34d',
              scale: p.scale * 1.2,
              isPlayer: k.isPlayer,
            });
            if (p.kind === 'barrel') {
              k.vx *= 0.82;
              k.vz *= 0.82;
            }
          } else {
            const dist = Math.max(0.01, Math.hypot(dx, dz));
            const nx = dx / dist;
            const nz = dz / dist;
            k.x = p.x + nx * hitR;
            k.z = p.z + nz * hitR;
            k.vx *= 0.72;
            k.vz *= 0.72;
          }
          break;
        }
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Powerup Execution (all 27!)
  // ───────────────────────────────────────────────────────────────────────────

  private firePowerupSlot(caster: KartState, slotIdx: 0 | 1): void {
    const slot = caster.slots[slotIdx];
    if (!slot.id) return;
    const pId = slot.id;
    const level = slot.level;
    const def = POWERUP_MAP[pId];

    // Clear slot immediately
    slot.id = null;
    slot.ready = false;
    slot.chargeRemaining = 0;

    const dur = getPowerupDuration(pId, level);
    const mag = getPowerupMagnitude(pId, level);
    const fx = Math.sin(caster.heading);
    const fz = -Math.cos(caster.heading);

    this.emitVisual({
      kind: 'fire_weapon',
      x: caster.x + fx * 1.5,
      y: caster.y + 1.0,
      z: caster.z + fz * 1.5,
      color: def.color,
      scale: 1,
      isPlayer: caster.isPlayer,
    });

    switch (pId) {
      case 'firework':
      case 'freeze_ray':
      case 'fireball':
      case 'seeker_totem':
      case 'dodgeball_fury': {
        const target = this.findClosestAhead(caster, 90);
        const kind: ProjectileKind = pId === 'dodgeball_fury' ? 'dodgeball' : pId;
        this.spawnProjectile({
          kind,
          ownerId: caster.id,
          targetId: pId === 'seeker_totem' ? (target?.id ?? null) : null,
          x: caster.x + fx * 2.5,
          y: caster.y + 1.1,
          z: caster.z + fz * 2.5,
          vx: fx * mag,
          vy: pId === 'dodgeball_fury' ? 3.5 : 0,
          vz: fz * mag,
          radius: pId === 'fireball' ? 1.5 : 1.1,
          life: dur + 1.8,
          bouncesLeft: pId === 'dodgeball_fury' ? 3 : 0,
          powerupId: pId,
        });
        break;
      }

      case 'rocket_barrage': {
        for (const angleOff of [-0.18, 0, 0.18]) {
          const ang = caster.heading + angleOff;
          this.spawnProjectile({
            kind: 'rocket',
            ownerId: caster.id,
            targetId: null,
            x: caster.x + Math.sin(ang) * 2.6,
            y: caster.y + 1.1,
            z: caster.z - Math.cos(ang) * 2.6,
            vx: Math.sin(ang) * mag,
            vy: 0,
            vz: -Math.cos(ang) * mag,
            radius: 1.25,
            life: 2.6,
            bouncesLeft: 0,
            powerupId: pId,
          });
        }
        break;
      }

      case 'chain_lightning': {
        const arcRadius = mag;
        const hitSet = new Set<string>([caster.id]);
        let origin = caster;
        let chains = 0;
        while (chains < 3) {
          let nextTarget: KartState | null = null;
          let bestDist = arcRadius;
          for (const k of this.karts) {
            if (hitSet.has(k.id) || k.crashTimer > 0) continue;
            const d = Math.hypot(k.x - origin.x, k.z - origin.z);
            if (d <= bestDist) {
              bestDist = d;
              nextTarget = k;
            }
          }
          if (!nextTarget) break;
          hitSet.add(nextTarget.id);
          this.emitVisual({
            kind: 'lightning_arc',
            x: origin.x,
            y: origin.y + 1.2,
            z: origin.z,
            x2: nextTarget.x,
            y2: nextTarget.y + 1.2,
            z2: nextTarget.z,
            color: '#22d3ee',
            scale: 1.2,
            isPlayer: caster.isPlayer || nextTarget.isPlayer,
          });
          this.applyOffensiveHit(nextTarget, caster, pId, def.name, 'crash');
          origin = nextTarget;
          chains++;
        }
        if (chains === 0) {
          this.emitVisual({
            kind: 'sonic_pulse',
            x: caster.x,
            y: caster.y + 1.0,
            z: caster.z,
            color: '#22d3ee',
            scale: 1.5,
            isPlayer: caster.isPlayer,
          });
        }
        break;
      }

      case 'spring_glove': {
        const targets = this.karts.filter((k) => {
          if (k.id === caster.id || k.crashTimer > 0) return false;
          const dx = k.x - caster.x;
          const dz = k.z - caster.z;
          const dist = Math.hypot(dx, dz);
          return dist < 13.5 && (dx * fx + dz * fz) / Math.max(1, dist) > 0.1;
        });
        for (const t of targets) {
          const dx = t.x - caster.x;
          const dz = t.z - caster.z;
          const d = Math.max(0.1, Math.hypot(dx, dz));
          t.vx += (dx / d) * mag;
          t.vz += (dz / d) * mag;
          t.vy = Math.max(t.vy, 9);
          t.grounded = false;
          this.applyOffensiveHit(t, caster, pId, def.name, 'spin');
        }
        this.emitVisual({
          kind: 'explosion',
          x: caster.x + fx * 4.5,
          y: caster.y + 1.1,
          z: caster.z + fz * 4.5,
          color: '#e11d48',
          scale: 1.1,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'night_bat': {
        const leader = this.karts.find((k) => k.rank === 1) ?? caster;
        const speed = 42 * mag; // ~1.8x kart speed along centerline
        const node = this.spline.sampleAtS(caster.splineS + 0.01);
        this.spawnProjectile({
          kind: 'night_bat',
          ownerId: caster.id,
          targetId: leader.id,
          x: node.pos.x,
          y: node.pos.y + 1.6,
          z: node.pos.z,
          vx: node.forward.x * speed,
          vy: 0,
          vz: node.forward.z * speed,
          radius: 2.2,
          life: Math.max(dur, 18.0),
          bouncesLeft: 0,
          powerupId: pId,
          splineS: node.s,
          nearestNodeIdx: node.nodeIdx,
          loopedOnce: leader.id === caster.id,
        });
        this.pushFeed(caster, leader, pId, def.name);
        break;
      }

      case 'big_bang': {
        // Targets 1st place (or 2nd if 1st fired it, or self in solo mode)
        const leader =
          this.karts.find((k) => k.rank === 1 && k.id !== caster.id) ??
          this.karts.find((k) => k.rank === 2) ??
          caster;
        if (leader.untouchableTimer > 0) {
          this.emitVisual({
            kind: 'shield_block',
            x: leader.x,
            y: leader.y + 1.4,
            z: leader.z,
            color: '#fde047',
            scale: 1.4,
            isPlayer: leader.isPlayer,
          });
        } else if (leader.shieldCharges > 0) {
          leader.shieldCharges -= 1;
          if (leader.shieldCharges <= 0) leader.shieldTimer = 0;
          this.emitVisual({
            kind: 'shield_block',
            x: leader.x,
            y: leader.y + 1.4,
            z: leader.z,
            color: '#38bdf8',
            scale: 1.4,
            isPlayer: leader.isPlayer,
          });
        } else {
          leader.bigBangTimer = 3.0;
          leader.bigBangSourceId = caster.id;
          leader.bigBangRadius = mag;
          leader.hasIncomingThreat = true;
          this.pushFeed(caster, leader, pId, def.name);
        }
        break;
      }

      case 'boost_juice':
      case 'rocket_boost': {
        caster.boostTimer = Math.max(caster.boostTimer, dur);
        caster.boostMult = Math.max(caster.boostMult, mag);
        this.emitVisual({
          kind: 'boost_burst',
          x: caster.x,
          y: caster.y + 0.6,
          z: caster.z,
          color: def.color,
          scale: pId === 'rocket_boost' ? 1.5 : 1.1,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'warp_autopilot':
      case 'police_pursuit':
      case 'angry_bull': {
        caster.autopilotTimer = Math.max(caster.autopilotTimer, dur);
        caster.autopilotKind =
          pId === 'warp_autopilot' ? 'warp' : pId === 'police_pursuit' ? 'police' : 'bull';
        caster.boostTimer = Math.max(caster.boostTimer, dur);
        caster.boostMult = Math.max(caster.boostMult, mag);
        this.emitVisual({
          kind: 'boost_burst',
          x: caster.x,
          y: caster.y + 0.9,
          z: caster.z,
          color: def.color,
          scale: 1.7,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'jump_spring': {
        caster.grounded = false;
        caster.vy = Math.max(caster.vy, mag);
        caster.boostTimer = Math.max(caster.boostTimer, 0.9);
        caster.boostMult = Math.max(caster.boostMult, 1.24);
        this.emitVisual({
          kind: 'jump_launch',
          x: caster.x,
          y: caster.y,
          z: caster.z,
          color: '#22c55e',
          scale: 1.3,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'oil_slick': {
        this.spawnHazard('oil_slick', caster.id, caster.x - fx * 3.4, caster.y, caster.z - fz * 3.4, dur, 0.55);
        break;
      }

      case 'spiked_jacks': {
        const rx = Math.cos(caster.heading);
        const rz = Math.sin(caster.heading);
        for (const side of [-2.4, 0, 2.4]) {
          this.spawnHazard(
            'spiked_jacks',
            caster.id,
            caster.x - fx * 3.6 + rx * side,
            caster.y,
            caster.z - fz * 3.6 + rz * side,
            dur,
            0.55
          );
        }
        break;
      }

      case 'fake_bubble': {
        this.spawnHazard('fake_bubble', caster.id, caster.x - fx * 3.8, caster.y + 1.0, caster.z - fz * 3.8, dur, 0.65);
        break;
      }

      case 'cluck_crate': {
        for (let i = 0; i < 4; i++) {
          const ang = this.rng.range(0, Math.PI * 2);
          this.spawnHazard(
            'chicken',
            caster.id,
            caster.x - fx * 4 + Math.cos(ang) * 2.5,
            caster.y,
            caster.z - fz * 4 + Math.sin(ang) * 2.5,
            dur,
            0.65
          );
        }
        break;
      }

      case 'donut_tires': {
        const t = this.findClosestRival(caster, 48);
        if (t) this.applyDebuff(t, caster, pId, def.name, 'donut', dur);
        break;
      }

      case 'haze_of_confusion': {
        const t = this.findClosestAhead(caster, 55) ?? this.findClosestRival(caster, 55);
        if (t) this.applyDebuff(t, caster, pId, def.name, 'confusion', dur);
        break;
      }

      case 'jammer': {
        const nearby = this.karts.filter(
          (k) => k.id !== caster.id && Math.hypot(k.x - caster.x, k.z - caster.z) < 38
        );
        for (const t of nearby) {
          this.applyDebuff(t, caster, pId, def.name, 'jammer', dur);
        }
        this.emitVisual({
          kind: 'sonic_pulse',
          x: caster.x,
          y: caster.y + 1.2,
          z: caster.z,
          color: '#eab308',
          scale: 2.2,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'shield': {
        caster.shieldCharges = getShieldCharges(level);
        caster.shieldTimer = dur;
        this.emitVisual({
          kind: 'shield_block',
          x: caster.x,
          y: caster.y + 1.0,
          z: caster.z,
          color: '#38bdf8',
          scale: 1.2,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'cure': {
        caster.frozenTimer = 0;
        caster.confusedTimer = 0;
        caster.jammerTimer = 0;
        caster.donutTimer = 0;
        caster.discoTimer = 0;
        caster.slipSpinTimer = 0;
        if (caster.bigBangTimer > 0) {
          caster.bigBangTimer = 0;
          caster.bigBangSourceId = null;
          caster.hasIncomingThreat = false;
        }
        caster.boostTimer = Math.max(caster.boostTimer, 0.9);
        caster.boostMult = Math.max(caster.boostMult, mag);
        this.emitVisual({
          kind: 'cure_sparkle',
          x: caster.x,
          y: caster.y + 1.2,
          z: caster.z,
          color: '#2dd4bf',
          scale: 1.4,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'untouchable': {
        caster.untouchableTimer = dur;
        caster.frozenTimer = 0;
        caster.confusedTimer = 0;
        caster.jammerTimer = 0;
        caster.donutTimer = 0;
        caster.discoTimer = 0;
        caster.bigBangTimer = 0;
        this.emitVisual({
          kind: 'boost_burst',
          x: caster.x,
          y: caster.y + 1.0,
          z: caster.z,
          color: '#fde047',
          scale: 1.6,
          isPlayer: caster.isPlayer,
        });
        break;
      }

      case 'power_vacuum': {
        const range = mag;
        const victim = this.karts
          .filter(
            (k) =>
              k.id !== caster.id &&
              Math.hypot(k.x - caster.x, k.z - caster.z) < range &&
              (k.slots[0].id !== null || k.slots[1].id !== null)
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - caster.x, a.z - caster.z) -
              Math.hypot(b.x - caster.x, b.z - caster.z)
          )[0];
        if (victim) {
          const takeIdx = victim.slots[0].id !== null ? 0 : 1;
          const stolenId = victim.slots[takeIdx].id!;
          const stolenLevel = victim.slots[takeIdx].level;
          victim.slots[takeIdx] = { id: null, level: 1, chargeRemaining: 0, ready: false };
          caster.slots[slotIdx] = {
            id: stolenId,
            level: stolenLevel,
            chargeRemaining: 0.2,
            ready: false,
          };
          this.pushFeed(caster, victim, pId, def.name);
          this.emitVisual({
            kind: 'vacuum_steal',
            x: victim.x,
            y: victim.y + 1.3,
            z: victim.z,
            x2: caster.x,
            y2: caster.y + 1.3,
            z2: caster.z,
            color: '#ec4899',
            scale: 1.2,
            isPlayer: caster.isPlayer || victim.isPlayer,
          });
        }
        break;
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // All 8 Driver Special Abilities
  // ───────────────────────────────────────────────────────────────────────────

  private activateDriverAbility(k: KartState): void {
    k.abilityUsed = true;
    k.abilityKind = k.driverId;
    const def = DRIVER_MAP[k.driverId];
    const fx = Math.sin(k.heading);
    const fz = -Math.cos(k.heading);

    this.emitVisual({
      kind: 'ability_cast',
      x: k.x,
      y: k.y + 1.4,
      z: k.z,
      color: def.color,
      scale: 1.8,
      isPlayer: k.isPlayer,
    });

    switch (k.driverId) {
      case 'blitz': {
        // Burning Rubber: 1.38x speed + fire trail dropping crash hazards
        k.boostTimer = Math.max(k.boostTimer, 3.8);
        k.boostMult = Math.max(k.boostMult, 1.38);
        k.abilityActiveTimer = 3.8;
        k.aiHazardTrailTimer = 0.05;
        break;
      }
      case 'koa': {
        // Tiki Bloom: speed burst + flower spin-out trail
        k.boostTimer = Math.max(k.boostTimer, 3.6);
        k.boostMult = Math.max(k.boostMult, 1.3);
        k.abilityActiveTimer = 3.6;
        k.aiHazardTrailTimer = 0.05;
        break;
      }
      case 'volt_bot': {
        // Upbeat Pulse: 18m sonic ring bouncing nearby karts airborne!
        this.emitVisual({
          kind: 'sonic_pulse',
          x: k.x,
          y: k.y + 1.0,
          z: k.z,
          color: '#06b6d4',
          scale: 2.6,
          isPlayer: k.isPlayer,
        });
        for (const o of this.karts) {
          if (o.id === k.id) continue;
          if (Math.hypot(o.x - k.x, o.z - k.z) <= 18) {
            if (o.untouchableTimer > 0) continue;
            if (o.shieldCharges > 0) {
              o.shieldCharges--;
              if (o.shieldCharges <= 0) o.shieldTimer = 0;
              continue;
            }
            o.grounded = false;
            o.vy = 14.5;
            o.slipSpinTimer = 0.7;
            this.pushFeed(k, o, k.driverId, def.abilityName);
          }
        }
        break;
      }
      case 'lucha': {
        // Body Slam: heavy radial knockback wave slamming rivals aside
        this.emitVisual({
          kind: 'explosion',
          x: k.x,
          y: k.y + 0.8,
          z: k.z,
          color: '#ef4444',
          scale: 2.4,
          isPlayer: k.isPlayer,
        });
        for (const o of this.karts) {
          if (o.id === k.id) continue;
          const dx = o.x - k.x;
          const dz = o.z - k.z;
          const d = Math.hypot(dx, dz);
          if (d <= 19) {
            const nx = dx / Math.max(0.1, d);
            const nz = dz / Math.max(0.1, d);
            o.vx += nx * 28;
            o.vz += nz * 28;
            o.vy = Math.max(o.vy, 10);
            o.grounded = false;
            this.applyOffensiveHit(o, k, k.driverId, def.abilityName, d < 10 ? 'crash' : 'spin');
          }
        }
        break;
      }
      case 'groove': {
        // Disco Fever: pulsing aura forcing rivals inside to swerve rhythmically
        this.emitVisual({
          kind: 'sonic_pulse',
          x: k.x,
          y: k.y + 1.2,
          z: k.z,
          color: '#a855f7',
          scale: 2.8,
          isPlayer: k.isPlayer,
        });
        for (const o of this.karts) {
          if (o.id === k.id) continue;
          if (Math.hypot(o.x - k.x, o.z - k.z) <= 22) {
            this.applyDebuff(o, k, k.driverId, def.abilityName, 'disco', 4.2);
          }
        }
        break;
      }
      case 'roxy': {
        // Derby Riot: spiked bumper armor 5s, crashing bumped rivals
        k.roxyArmorTimer = 5.0;
        k.boostTimer = Math.max(k.boostTimer, 2.2);
        k.boostMult = Math.max(k.boostMult, 1.24);
        k.abilityActiveTimer = 5.0;
        break;
      }
      case 'salty': {
        // Beach Ball Blast: fires 6 bouncing giant beach balls down the track!
        for (let i = 0; i < 6; i++) {
          const spread = (i - 2.5) * 0.14;
          const ang = k.heading + spread;
          this.spawnProjectile({
            kind: 'beach_ball',
            ownerId: k.id,
            targetId: null,
            x: k.x + Math.sin(ang) * (2.6 + (i % 2) * 1.4),
            y: k.y + 1.5,
            z: k.z - Math.cos(ang) * (2.6 + (i % 2) * 1.4),
            vx: Math.sin(ang) * (48 + (i % 3) * 4),
            vy: 6.0 + (i % 2) * 2.5,
            vz: -Math.cos(ang) * (48 + (i % 3) * 4),
            radius: 1.8,
            life: 6.0,
            bouncesLeft: 8,
            powerupId: null,
          });
        }
        break;
      }
      case 'bones': {
        // Phantom Surge: ghost boost + homing skull orb applying Confusion
        k.boostTimer = Math.max(k.boostTimer, 3.0);
        k.boostMult = Math.max(k.boostMult, 1.32);
        k.untouchableTimer = Math.max(k.untouchableTimer, 1.8);
        const target = this.findClosestAhead(k, 80) ?? this.findClosestRival(k, 80);
        this.spawnProjectile({
          kind: 'phantom_skull',
          ownerId: k.id,
          targetId: target?.id ?? null,
          x: k.x + fx * 2.6,
          y: k.y + 1.5,
          z: k.z + fz * 2.6,
          vx: fx * 52,
          vy: 0,
          vz: fz * 52,
          radius: 1.6,
          life: 5.5,
          bouncesLeft: 0,
          powerupId: null,
        });
        break;
      }
    }
  }

  private detonateBigBang(victim: KartState): void {
    const radius = victim.bigBangRadius;
    const sourceId = victim.bigBangSourceId;
    const attacker = this.karts.find((k) => k.id === sourceId) ?? victim;
    victim.bigBangTimer = 0;
    victim.bigBangSourceId = null;

    this.emitVisual({
      kind: 'big_bang',
      x: victim.x,
      y: victim.y + 1.5,
      z: victim.z,
      color: '#facc15',
      scale: radius * 0.16,
      isPlayer: true,
    });

    // Destroy nearby track props!
    for (const p of this.props) {
      if (p.destructible && !p.destroyed && Math.hypot(p.x - victim.x, p.z - victim.z) <= radius + 4) {
        p.destroyed = true;
        p.respawnTimer = 20;
      }
    }

    // Crash caught karts
    for (const k of this.karts) {
      if (Math.hypot(k.x - victim.x, k.z - victim.z) <= radius) {
        this.applyOffensiveHit(k, attacker, 'big_bang', 'Big Bang', 'crash');
      }
    }
  }

  private applyOffensiveHit(
    target: KartState,
    attacker: KartState,
    id: PowerupId | DriverId,
    name: string,
    effect: 'crash' | 'spin' | 'freeze' | 'confusion'
  ): void {
    if (target.invulnTimer > 0 || target.crashTimer > 0) return;

    if (target.untouchableTimer > 0) {
      this.emitVisual({
        kind: 'shield_block',
        x: target.x,
        y: target.y + 1.2,
        z: target.z,
        color: '#fde047',
        scale: 1.3,
        isPlayer: target.isPlayer,
      });
      return;
    }

    if (target.shieldCharges > 0) {
      target.shieldCharges -= 1;
      if (target.shieldCharges <= 0) target.shieldTimer = 0;
      this.emitVisual({
        kind: 'shield_block',
        x: target.x,
        y: target.y + 1.2,
        z: target.z,
        color: '#38bdf8',
        scale: 1.3,
        isPlayer: target.isPlayer,
      });
      return;
    }

    this.pushFeed(attacker, target, id, name);

    if (effect === 'crash') {
      this.crashKart(target, false);
    } else if (effect === 'spin') {
      target.slipSpinTimer = 1.4;
      target.boostTimer = 0;
      target.boostMult = 1;
    } else if (effect === 'freeze') {
      target.frozenTimer = 2.2;
      target.boostTimer = 0;
      target.boostMult = 1;
      target.vx *= 0.28;
      target.vz *= 0.28;
      this.emitVisual({
        kind: 'freeze_hit',
        x: target.x,
        y: target.y + 1.2,
        z: target.z,
        color: '#38bdf8',
        scale: 1.3,
        isPlayer: target.isPlayer,
      });
    } else if (effect === 'confusion') {
      target.confusedTimer = 4.2;
    }
  }

  private applyDebuff(
    target: KartState,
    attacker: KartState,
    id: PowerupId | DriverId,
    name: string,
    debuff: 'donut' | 'confusion' | 'jammer' | 'disco',
    dur: number
  ): void {
    if (target.invulnTimer > 0 || target.untouchableTimer > 0) return;
    if (target.shieldCharges > 0) {
      target.shieldCharges -= 1;
      if (target.shieldCharges <= 0) target.shieldTimer = 0;
      this.emitVisual({
        kind: 'shield_block',
        x: target.x,
        y: target.y + 1.2,
        z: target.z,
        color: '#38bdf8',
        scale: 1.2,
        isPlayer: target.isPlayer,
      });
      return;
    }

    this.pushFeed(attacker, target, id, name);
    if (debuff === 'donut') target.donutTimer = dur;
    else if (debuff === 'confusion') target.confusedTimer = dur;
    else if (debuff === 'jammer') target.jammerTimer = dur;
    else if (debuff === 'disco') target.discoTimer = dur;
  }

  /** Crashes kart, ejects driver upward (1.4s), cancels active boosts! */
  crashKart(k: KartState, isEnvironmental: boolean): void {
    if (k.crashTimer > 0 || k.invulnTimer > 0) return;
    k.crashTimer = CRASH_DURATION;
    k.ejectionProgress = 0;
    // Cancel active boosts on hit!
    k.boostTimer = 0;
    k.boostMult = 1;
    k.autopilotTimer = 0;
    k.autopilotKind = null;
    k.drifting = false;
    k.driftCharge = 0;
    k.driftTier = 0;
    k.currentDriftPoints = 0;
    this.emitVisual({
      kind: isEnvironmental ? 'lava_splash' : 'crash',
      x: k.x,
      y: k.y + 1.2,
      z: k.z,
      color: isEnvironmental ? '#f97316' : '#ef4444',
      scale: 1.5,
      isPlayer: k.isPlayer,
    });
  }

  private respawnKartAtSafeNode(k: KartState, grantInvuln: boolean): void {
    const safe = this.spline.findSafeRespawnNode(k.lastSafeNodeIdx);
    k.x = safe.pos.x;
    k.y = safe.pos.y + 0.3;
    k.z = safe.pos.z;
    k.vx = 0;
    k.vy = 0;
    k.vz = 0;
    k.heading = Math.atan2(safe.forward.x, -safe.forward.z);
    k.pitch = 0;
    k.roll = 0;
    k.speed = 0;
    k.forwardSpeed = 0;
    k.grounded = true;
    k.nearestNodeIdx = safe.index;
    k.splineS = safe.s;
    k.prevSplineS = safe.s;
    k.crashTimer = 0;
    k.ejectionProgress = 0;
    k.slipSpinTimer = 0;
    if (grantInvuln) k.invulnTimer = RESPAWN_INVULN_DURATION;
  }

  private spawnProjectile(spec: {
    kind: ProjectileKind;
    ownerId: string;
    targetId: string | null;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    life: number;
    bouncesLeft: number;
    powerupId: PowerupId | null;
    splineS?: number;
    nearestNodeIdx?: number;
    loopedOnce?: boolean;
  }): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      kind: spec.kind,
      ownerId: spec.ownerId,
      targetId: spec.targetId,
      x: spec.x,
      y: spec.y,
      z: spec.z,
      vx: spec.vx,
      vy: spec.vy,
      vz: spec.vz,
      radius: spec.radius,
      life: spec.life,
      maxLife: spec.life,
      bouncesLeft: spec.bouncesLeft,
      powerupId: spec.powerupId,
      splineS: spec.splineS ?? 0,
      nearestNodeIdx: spec.nearestNodeIdx ?? 0,
      loopedOnce: spec.loopedOnce ?? false,
      hitCooldown: 0.25,
    });
  }

  private spawnHazard(
    kind: HazardKind,
    ownerId: string,
    x: number,
    y: number,
    z: number,
    life: number,
    armDelay: number
  ): void {
    this.hazards.push({
      id: this.nextEntityId++,
      kind,
      ownerId,
      x,
      y,
      z,
      vx: kind === 'chicken' ? this.rng.range(-4, 4) : 0,
      vz: kind === 'chicken' ? this.rng.range(-4, 4) : 0,
      radius: kind === 'chicken' ? 1.5 : kind === 'fake_bubble' ? 2.1 : 2.3,
      life,
      wanderTimer: this.rng.range(0.5, 2.0),
      armDelay,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.hitCooldown > 0) p.hitCooldown -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.kind === 'night_bat') {
        // Travels spline centerline at 1.8x kart speed targeting 1st place (loops if fired by 1st!)
        const speed = Math.hypot(p.vx, p.vz) || 72;
        p.splineS = (p.splineS + (speed * dt) / this.spline.totalLength) % 1;
        const sample = this.spline.sampleAtS(p.splineS);
        p.x = sample.pos.x;
        p.y = sample.pos.y + 1.5 + Math.sin(this.elapsedTime * 16) * 0.4;
        p.z = sample.pos.z;
        p.vx = sample.forward.x * speed;
        p.vz = sample.forward.z * speed;
        p.nearestNodeIdx = sample.nodeIdx;
      } else {
        // Homing steering for Seeker Totem & Phantom Skull
        if ((p.kind === 'seeker_totem' || p.kind === 'phantom_skull') && p.targetId) {
          const target = this.karts.find((k) => k.id === p.targetId && k.crashTimer <= 0);
          if (target) {
            const dx = target.x - p.x;
            const dz = target.z - p.z;
            const len = Math.max(0.1, Math.hypot(dx, dz));
            const speed = Math.hypot(p.vx, p.vz);
            const desiredVx = (dx / len) * speed;
            const desiredVz = (dz / len) * speed;
            p.vx += (desiredVx - p.vx) * Math.min(1, dt * 4.5);
            p.vz += (desiredVz - p.vz) * Math.min(1, dt * 4.5);
          }
        }

        // Bouncing physics for dodgeball & beach balls
        if (p.kind === 'dodgeball' || p.kind === 'beach_ball') {
          p.vy -= BASE_GRAVITY * 1.15 * dt;
          p.y += p.vy * dt;
          const proj = this.spline.projectToSpline(p.x, p.z, p.nearestNodeIdx);
          p.nearestNodeIdx = proj.nearestNodeIdx;
          if (p.y < proj.worldPt.y + p.radius * 0.6) {
            p.y = proj.worldPt.y + p.radius * 0.6;
            p.vy = Math.abs(p.vy) * 0.8 + 2.5;
          }
          // Wall bounce
          const halfW = this.spline.nodes[proj.nearestNodeIdx].width * 0.5 + 1.5;
          if (Math.abs(proj.lateralOffset) > halfW) {
            const sign = proj.lateralOffset > 0 ? 1 : -1;
            const outV = p.vx * proj.right.x * sign + p.vz * proj.right.z * sign;
            if (outV > 0) {
              p.vx -= proj.right.x * sign * outV * 2;
              p.vz -= proj.right.z * sign * outV * 2;
              p.bouncesLeft--;
              if (p.bouncesLeft < 0) {
                this.projectiles.splice(i, 1);
                continue;
              }
            }
          }
        }

        p.x += p.vx * dt;
        p.z += p.vz * dt;
        if (p.kind !== 'dodgeball' && p.kind !== 'beach_ball') {
          const proj = this.spline.projectToSpline(p.x, p.z, p.nearestNodeIdx);
          p.nearestNodeIdx = proj.nearestNodeIdx;
          p.y = proj.worldPt.y + 1.1;
        }
      }

      // Check collision against karts
      const owner = this.karts.find((k) => k.id === p.ownerId) ?? this.karts[0];
      let hit = false;
      for (const k of this.karts) {
        if (p.kind === 'night_bat') {
          // Skip owner until it has looped around or owner is no longer protected by hitCooldown
          if (k.id === p.ownerId && (p.hitCooldown > 0 || (p.loopedOnce && p.maxLife - p.life < 4.5))) {
            continue;
          }
          // Only detonate on the race leader (or owner if looped back around)
          if (k.rank !== 1 && k.id !== p.targetId) continue;
        } else if (k.id === p.ownerId && p.hitCooldown > 0) {
          continue;
        } else if (k.id === p.ownerId) {
          continue;
        }

        const hitDist = p.radius + 1.75;
        if (Math.hypot(k.x - p.x, k.z - p.z) <= hitDist && Math.abs(k.y - p.y) < 3.6) {
          const label =
            p.kind === 'beach_ball'
              ? 'Beach Ball Blast'
              : p.kind === 'phantom_skull'
                ? 'Phantom Surge'
                : p.powerupId
                  ? POWERUP_MAP[p.powerupId].name
                  : p.kind;
          const id = p.powerupId ?? (p.kind === 'beach_ball' ? 'salty' : 'bones');
          const effect =
            p.kind === 'freeze_ray'
              ? 'freeze'
              : p.kind === 'phantom_skull'
                ? 'confusion'
                : p.kind === 'beach_ball'
                  ? 'spin'
                  : 'crash';
          this.applyOffensiveHit(k, owner, id, label, effect);
          this.emitVisual({
            kind: p.kind === 'freeze_ray' ? 'freeze_hit' : 'explosion',
            x: p.x,
            y: p.y,
            z: p.z,
            color: p.kind === 'freeze_ray' ? '#38bdf8' : p.kind === 'night_bat' ? '#8b5cf6' : '#f97316',
            scale: p.kind === 'night_bat' ? 1.8 : 1.15,
            isPlayer: k.isPlayer || owner.isPlayer,
          });
          hit = true;
          break;
        }
      }

      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      if (h.armDelay > 0) h.armDelay -= dt;
      if (h.life <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }

      // Wandering chickens!
      if (h.kind === 'chicken') {
        h.wanderTimer -= dt;
        if (h.wanderTimer <= 0) {
          h.wanderTimer = this.rng.range(0.6, 1.8);
          h.vx = this.rng.range(-5, 5);
          h.vz = this.rng.range(-5, 5);
        }
        h.x += h.vx * dt;
        h.z += h.vz * dt;
        const proj = this.spline.projectToSpline(h.x, h.z);
        h.y = proj.worldPt.y;
        const halfW = this.spline.nodes[proj.nearestNodeIdx].width * 0.45;
        if (Math.abs(proj.lateralOffset) > halfW) {
          h.vx = -h.vx;
          h.vz = -h.vz;
        }
      }

      const owner = this.karts.find((k) => k.id === h.ownerId) ?? this.karts[0];
      for (const k of this.karts) {
        if (k.id === h.ownerId && h.armDelay > 0) continue;
        if (k.crashTimer > 0) continue;
        if (Math.hypot(k.x - h.x, k.z - h.z) <= h.radius + 1.25 && Math.abs(k.y - h.y) < 2.2) {
          if (h.kind === 'oil_slick' || h.kind === 'flower_patch') {
            this.applyOffensiveHit(
              k,
              owner,
              h.kind === 'flower_patch' ? 'koa' : 'oil_slick',
              h.kind === 'flower_patch' ? 'Tiki Bloom' : 'Oil Slick',
              'spin'
            );
          } else if (h.kind === 'chicken') {
            // Chickens slow colliding drivers gently
            if (k.untouchableTimer <= 0 && k.shieldCharges <= 0) {
              k.vx *= 0.55;
              k.vz *= 0.55;
              k.donutTimer = Math.max(k.donutTimer, 1.8);
            }
          } else {
            this.applyOffensiveHit(
              k,
              owner,
              h.kind === 'fire_patch' ? 'blitz' : h.kind,
              h.kind === 'fire_patch'
                ? 'Burning Rubber'
                : h.kind === 'fake_bubble'
                  ? 'Fake Bubble'
                  : 'Spiked Jacks',
              'crash'
            );
            this.emitVisual({
              kind: 'explosion',
              x: h.x,
              y: h.y + 0.8,
              z: h.z,
              color: h.kind === 'fire_patch' ? '#f97316' : '#f43f5e',
              scale: 1.1,
              isPlayer: k.isPlayer,
            });
          }
          this.hazards.splice(i, 1);
          break;
        }
      }
    }
  }

  private findClosestAhead(caster: KartState, maxRange: number): KartState | null {
    let best: KartState | null = null;
    let bestDist = maxRange;
    const fx = Math.sin(caster.heading);
    const fz = -Math.cos(caster.heading);
    for (const k of this.karts) {
      if (k.id === caster.id || k.crashTimer > 0) continue;
      const dx = k.x - caster.x;
      const dz = k.z - caster.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist && dx * fx + dz * fz > 0) {
        bestDist = dist;
        best = k;
      }
    }
    return best;
  }

  private findClosestRival(caster: KartState, maxRange: number): KartState | null {
    let best: KartState | null = null;
    let bestDist = maxRange;
    for (const k of this.karts) {
      if (k.id === caster.id || k.crashTimer > 0) continue;
      const dist = Math.hypot(k.x - caster.x, k.z - caster.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = k;
      }
    }
    return best;
  }

  private updateRankings(): void {
    const sorted = this.karts.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.raceProgress - a.raceProgress;
    });
    for (let i = 0; i < sorted.length; i++) {
      sorted[i].rank = i + 1;
    }
  }

  getStandings(): StandingEntry[] {
    return this.karts
      .slice()
      .sort((a, b) => a.rank - b.rank)
      .map((k) => ({
        kartId: k.id,
        name: k.name,
        isPlayer: k.isPlayer,
        rank: k.rank,
        driverId: k.driverId,
        vehicleId: k.vehicleId,
        paintHex: k.paintHex,
        finishTime: k.finished ? k.finishTime : this.elapsedTime,
        driftScore: Math.round(k.driftScore + k.currentDriftPoints),
        finished: k.finished,
      }));
  }

  getSnapshot(): RaceSnapshot {
    const player = this.karts.find((k) => k.isPlayer);
    return {
      phase: this.phase,
      mode: this.mode,
      trackId: this.track.id,
      laps: this.mode === 'daily_drift' ? 1 : this.track.laps,
      elapsedTime: this.elapsedTime,
      countdownTimer: this.countdownTimer,
      countdownStep: this.countdownStep,
      karts: this.karts,
      projectiles: this.projectiles,
      hazards: this.hazards,
      bubbles: this.bubbles,
      props: this.props,
      eventFeed: this.eventFeed,
      standings: this.getStandings(),
      playerRank: player?.rank ?? 1,
      playerFinishTime: player?.finishTime ?? this.elapsedTime,
    };
  }
}

export { SIM_DT };
