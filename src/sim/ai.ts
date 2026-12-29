// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import { POWERUP_MAP } from './catalog';
import { TrackSpline } from './spline';
import type {
  AIDifficulty,
  HazardEntity,
  KartInput,
  KartState,
  PowerupBubble,
  ProjectileEntity,
} from './types';

export interface AIContext {
  spline: TrackSpline;
  karts: KartState[];
  bubbles: PowerupBubble[];
  hazards: HazardEntity[];
  projectiles: ProjectileEntity[];
  laps: number;
  dt: number;
}

const DIFFICULTY_SPEED: Record<AIDifficulty, number> = {
  Rookie: 0.9,
  Pro: 0.97,
  Champion: 1.03,
};

function wrapAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Computes smooth rubber-banding speed multiplier for a bot kart relative to the player.
 * Catches up behind up to 1.12×, eases ahead down to 0.90×, and relaxes on final 15% of final lap.
 */
export function computeRubberBandFactor(
  kart: KartState,
  player: KartState | undefined,
  laps: number
): number {
  const base = DIFFICULTY_SPEED[kart.difficulty];
  if (!player || kart.isPlayer) return base;

  const finalStretch = laps - 0.15;
  if (player.raceProgress >= finalStretch || kart.raceProgress >= finalStretch) {
    // Relax rubber-banding on the final 15% of the final lap for fair finishes
    return base;
  }

  const gap = player.raceProgress - kart.raceProgress; // positive => bot is behind player
  if (gap > 0) {
    const catchup = Math.min(0.12, gap * 0.45);
    return Math.min(1.12, base + catchup);
  }
  const ease = Math.min(0.1, -gap * 0.35);
  return Math.max(0.9, base - ease);
}

/**
 * Utility-based Bot AI controller:
 * - Near + far spline lookahead steering
 * - Dynamic lane selection (chase bubbles, overtake slower karts, dodge hazards)
 * - Corner-angle drift triggering for Mini-Turbos
 * - Tactical powerup & ability firing + reactive Shield/Cure on incoming threat
 * - 3s stuck watchdog
 */
export function computeBotInput(kart: KartState, ctx: AIContext): KartInput {
  const { spline, karts, bubbles, hazards, dt } = ctx;
  const input: KartInput = {
    throttle: 1,
    steer: 0,
    drift: false,
    fireSlot0: false,
    fireSlot1: false,
    activateAbility: false,
    manualRespawn: false,
  };

  if (kart.crashTimer > 0) {
    return input;
  }

  // Stuck watchdog (3.0s)
  if (kart.speed < 4.5 && kart.frozenTimer <= 0) {
    kart.aiStuckTimer += dt;
    if (kart.aiStuckTimer > 1.2 && kart.aiStuckTimer < 2.2) {
      kart.aiReverseTimer = 0.45;
    }
    if (kart.aiStuckTimer > 3.0) {
      input.manualRespawn = true;
      kart.aiStuckTimer = 0;
      kart.aiReverseTimer = 0;
      return input;
    }
  } else {
    kart.aiStuckTimer = Math.max(0, kart.aiStuckTimer - dt * 2.5);
  }

  if (kart.aiReverseTimer > 0) {
    kart.aiReverseTimer -= dt;
    input.throttle = -0.75;
    input.steer = kart.lateralOffset > 0 ? -0.8 : 0.8;
    return input;
  }

  // Periodic dynamic lateral lane selection
  kart.aiLaneTimer -= dt;
  const currentSample = spline.sampleAtS(kart.splineS);
  const maxSafeOffset = Math.max(2.5, currentSample.width * 0.36);

  if (kart.aiLaneTimer <= 0) {
    kart.aiLaneTimer = 0.25;
    let desiredOffset = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, kart.aiLaneOffset * 0.75));

    // 1. Chase nearest active powerup bubble ahead if any slot is empty
    const wantsPowerup = kart.slots[0].id === null || kart.slots[1].id === null;
    if (wantsPowerup) {
      let bestScore = Infinity;
      let bestBubbleOffset: number | null = null;
      for (const b of bubbles) {
        if (b.respawnTimer > 0) continue;
        let ds = b.splineS - kart.splineS;
        if (ds < 0) ds += 1;
        if (ds > 0.008 && ds < 0.085) {
          const score = ds * 100 + Math.abs(b.lateralOffset - kart.lateralOffset) * 1.4;
          if (score < bestScore) {
            bestScore = score;
            bestBubbleOffset = b.lateralOffset;
          }
        }
      }
      if (bestBubbleOffset !== null) {
        desiredOffset = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, bestBubbleOffset));
      }
    }

    // 2. Overtake slower kart directly ahead
    for (const other of karts) {
      if (other.id === kart.id || other.crashTimer > 0) continue;
      let ds = other.splineS - kart.splineS;
      if (ds < -0.5) ds += 1;
      if (ds > 0.003 && ds < 0.032) {
        const latDiff = other.lateralOffset - kart.lateralOffset;
        if (Math.abs(latDiff) < 3.4) {
          const passDir = other.lateralOffset > 0 ? -1 : 1;
          desiredOffset = Math.max(
            -maxSafeOffset,
            Math.min(maxSafeOffset, other.lateralOffset + passDir * 4.8)
          );
          break;
        }
      }
    }

    // 3. Avoid hazards in our forward path
    const fx = Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);
    for (const h of hazards) {
      if (h.ownerId === kart.id && h.armDelay > 0) continue;
      const dx = h.x - kart.x;
      const dz = h.z - kart.z;
      const fwdDist = dx * fx + dz * fz;
      if (fwdDist > 0.5 && fwdDist < 22) {
        const sideDist = dx * -fz + dz * fx;
        if (Math.abs(sideDist) < h.radius + 2.8) {
          const dodgeDir = sideDist >= 0 ? -1 : 1;
          desiredOffset = Math.max(
            -maxSafeOffset,
            Math.min(maxSafeOffset, kart.lateralOffset + dodgeDir * 6.5)
          );
          break;
        }
      }
    }

    kart.aiLaneOffset = desiredOffset;
  }

  // Dual lookahead spline steering (near + far blend)
  const nearAhead = spline.sampleAtS(kart.splineS + 0.022);
  const farAhead = spline.sampleAtS(kart.splineS + 0.052);
  const tx = nearAhead.pos.x + nearAhead.right.x * kart.aiLaneOffset;
  const tz = nearAhead.pos.z + nearAhead.right.z * kart.aiLaneOffset;

  const targetHeading = Math.atan2(tx - kart.x, -(tz - kart.z));
  let headingErr = wrapAngle(targetHeading - kart.heading);

  // Respect Confusion visually/physically by feeding un-inverted intention (engine inverts it)
  input.steer = Math.max(-1, Math.min(1, headingErr * 2.15));

  // Corner-angle drift triggering for Mini-Turbos
  const upcomingCurve = Math.abs(nearAhead.curvature) + Math.abs(farAhead.curvature) * 0.7;
  const skillCanDrift = kart.difficulty !== 'Rookie' || upcomingCurve > 0.42;
  if (
    skillCanDrift &&
    kart.grounded &&
    kart.speed > 20 &&
    upcomingCurve > 0.24 &&
    Math.abs(headingErr) > 0.22
  ) {
    input.drift = true;
  } else if (kart.drifting && kart.driftTier >= 1 && upcomingCurve < 0.14) {
    // Release drift on straight exit for Mini-Turbo pop!
    input.drift = false;
  }

  // Slight throttle trim on super sharp hairpins for rookies
  if (Math.abs(headingErr) > 0.95 && kart.speed > 26 && kart.difficulty === 'Rookie') {
    input.throttle = 0.72;
  }

  // Tactical powerup decision-making
  kart.aiDecisionCooldown -= dt;
  const hasThreat =
    kart.hasIncomingThreat ||
    kart.bigBangTimer > 0 ||
    kart.frozenTimer > 0 ||
    kart.confusedTimer > 0 ||
    kart.jammerTimer > 0 ||
    kart.donutTimer > 0;

  // Immediate reactive defense check (Shield / Cure)
  for (let slotIdx = 0; slotIdx < 2; slotIdx++) {
    const slot = kart.slots[slotIdx];
    if (!slot.ready || !slot.id) continue;
    if (
      (slot.id === 'cure' &&
        (kart.bigBangTimer > 0 ||
          kart.frozenTimer > 0 ||
          kart.confusedTimer > 0 ||
          kart.jammerTimer > 0 ||
          kart.donutTimer > 0)) ||
      (slot.id === 'shield' && (kart.hasIncomingThreat || kart.bigBangTimer > 0.4)) ||
      (slot.id === 'untouchable' && kart.bigBangTimer > 0.5 && kart.bigBangTimer < 1.2)
    ) {
      if (slotIdx === 0) input.fireSlot0 = true;
      else input.fireSlot1 = true;
      kart.aiDecisionCooldown = 0.35;
      return input;
    }
  }

  if (kart.aiDecisionCooldown <= 0 && kart.jammerTimer <= 0) {
    const fx = Math.sin(kart.heading);
    const fz = -Math.cos(kart.heading);

    for (let slotIdx = 0; slotIdx < 2; slotIdx++) {
      const slot = kart.slots[slotIdx];
      if (!slot.ready || !slot.id) continue;
      const def = POWERUP_MAP[slot.id];
      let shouldFire = false;

      if (def.category === 'speed_autopilot') {
        shouldFire = !hasThreat || kart.boostTimer <= 0.1;
      } else if (def.category === 'winner_whacker') {
        // Prefer firing when NOT in 1st place (or eventually if stuck holding)
        shouldFire = kart.rank > 1 || kart.aiDecisionCooldown < -2.0;
      } else if (def.id === 'shield' || def.id === 'untouchable') {
        shouldFire = hasThreat || kart.rank <= 2;
      } else if (def.id === 'cure') {
        shouldFire = hasThreat;
      } else if (def.id === 'power_vacuum') {
        shouldFire = karts.some(
          (o) =>
            o.id !== kart.id &&
            Math.hypot(o.x - kart.x, o.z - kart.z) < 30 &&
            (o.slots[0].id !== null || o.slots[1].id !== null)
        );
      } else if (def.id === 'oil_slick' || def.id === 'spiked_jacks' || def.id === 'fake_bubble' || def.id === 'cluck_crate') {
        // Drop trap when a rival is chasing behind
        const rivalBehind = karts.some((o) => {
          if (o.id === kart.id) return false;
          const dx = o.x - kart.x;
          const dz = o.z - kart.z;
          const dist = Math.hypot(dx, dz);
          return dist < 34 && dx * fx + dz * fz < -2;
        });
        shouldFire = rivalBehind;
      } else if (def.id === 'chain_lightning' || def.id === 'jammer' || def.id === 'donut_tires' || def.id === 'haze_of_confusion' || def.id === 'spring_glove') {
        shouldFire = karts.some(
          (o) => o.id !== kart.id && Math.hypot(o.x - kart.x, o.z - kart.z) < 22
        );
      } else {
        // Forward projectile cone check
        shouldFire = karts.some((o) => {
          if (o.id === kart.id || o.crashTimer > 0) return false;
          const dx = o.x - kart.x;
          const dz = o.z - kart.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 60 || dist < 1) return false;
          const dot = (dx * fx + dz * fz) / dist;
          return dot > 0.72;
        });
      }

      if (shouldFire) {
        if (slotIdx === 0) input.fireSlot0 = true;
        else input.fireSlot1 = true;
        kart.aiDecisionCooldown = kart.difficulty === 'Champion' ? 0.55 : kart.difficulty === 'Pro' ? 0.85 : 1.25;
        break;
      }
    }
  }

  // Driver Special Ability usage
  if (!kart.abilityUsed && kart.abilityCooldown <= 0) {
    kart.aiAbilityDelay -= dt;
    if (kart.aiAbilityDelay <= 0) {
      const nearbyRival = karts.some(
        (o) => o.id !== kart.id && Math.hypot(o.x - kart.x, o.z - kart.z) < 20
      );
      if (
        kart.driverId === 'blitz' ||
        kart.driverId === 'koa' ||
        kart.driverId === 'salty' ||
        kart.driverId === 'bones' ||
        nearbyRival
      ) {
        input.activateAbility = true;
      }
    }
  }

  return input;
}
