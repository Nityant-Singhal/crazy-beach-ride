// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

export const COPYRIGHT_TEXT =
  'Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.';

export const SIM_DT = 1 / 60;
export const EQUIP_CHARGE_TIME = 0.85;
export const ABILITY_INITIAL_COOLDOWN = 5.0;
export const CRASH_DURATION = 1.4;
export const RESPAWN_INVULN_DURATION = 2.5;
export const AIR_GRAVITY_MULT = 1.75;
export const BASE_GRAVITY = 22.0;

export const DRIFT_TIER_TIMES = [0.5, 1.2, 2.2] as const;
export const DRIFT_BOOST_DURATIONS = [0.65, 1.25, 2.0] as const;
export const DRIFT_BOOST_MULTS = [1.18, 1.3, 1.44] as const;

export const DECK_SIZE = 8;
export const MAX_CARD_LEVEL = 10;

export type SurfaceType =
  | 'asphalt'
  | 'sand'
  | 'dirt'
  | 'ice'
  | 'mud'
  | 'boost_pad'
  | 'deep_water'
  | 'lava';

export type GameModeType = 'standard_race' | 'driver_duel_1v1' | 'daily_drift';

export type VehicleArchetype = 'buggy' | 'monster' | 'supercar' | 'drift';

export type PaintFinish = 'metallic' | 'matte' | 'rainbow' | 'chrome';

export type DecalId = 'none' | 'tiger' | 'polka' | 'skulls' | 'stripes';

export type AIDifficulty = 'Rookie' | 'Pro' | 'Champion';

export type PowerupCategory =
  | 'projectile'
  | 'winner_whacker'
  | 'speed_autopilot'
  | 'trap_debuff'
  | 'defense_utility';

export type PowerupRarity = 'common' | 'rare' | 'epic';

export type PowerupId =
  // Projectiles (8)
  | 'firework'
  | 'freeze_ray'
  | 'fireball'
  | 'seeker_totem'
  | 'dodgeball_fury'
  | 'rocket_barrage'
  | 'chain_lightning'
  | 'spring_glove'
  // Winner Whackers (2)
  | 'night_bat'
  | 'big_bang'
  // Speed & Autopilot (6)
  | 'boost_juice'
  | 'rocket_boost'
  | 'warp_autopilot'
  | 'police_pursuit'
  | 'angry_bull'
  | 'jump_spring'
  // Traps & Debuffs (7)
  | 'oil_slick'
  | 'spiked_jacks'
  | 'fake_bubble'
  | 'cluck_crate'
  | 'donut_tires'
  | 'haze_of_confusion'
  | 'jammer'
  // Defense & Utility (4)
  | 'shield'
  | 'cure'
  | 'untouchable'
  | 'power_vacuum';

export type DriverId =
  | 'blitz'
  | 'koa'
  | 'volt_bot'
  | 'lucha'
  | 'groove'
  | 'roxy'
  | 'salty'
  | 'bones';

export type TrackId = 'paradise_cove' | 'tiki_volcano' | 'glacier_bay' | 'red_mesa';

export type TimeOfDay = 'morning' | 'sunset' | 'aurora_night' | 'golden_mesa';

export type PropKind =
  | 'hut'
  | 'palm'
  | 'barrel'
  | 'tiki_totem'
  | 'snow_pine'
  | 'cactus'
  | 'rock_arch'
  | 'umbrella';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SplineControlPoint {
  x: number;
  y: number;
  z: number;
  width: number;
  surface: SurfaceType;
  isJumpRamp?: boolean;
  boostPad?: boolean;
}

export interface SplineNode {
  index: number;
  s: number;
  arcLen: number;
  pos: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
  width: number;
  surface: SurfaceType;
  isJumpRamp: boolean;
  isRespawnSafe: boolean;
  boostPad: boolean;
  curvature: number;
}

export interface SplineProjection {
  s: number;
  worldPt: Vec3;
  forward: Vec3;
  right: Vec3;
  nearestNodeIdx: number;
  lateralOffset: number;
  distance: number;
}

export interface VehicleStats {
  topSpeed: number; // m/s approx 32..46
  acceleration: number; // m/s^2 approx 19..30
  handling: number; // rad/s & grip rating 0.7..1.05
  strengthMass: number; // 0.6..1.35 (mitigates off-road & knockback)
}

export interface VehicleDef {
  id: string;
  name: string;
  archetype: VehicleArchetype;
  stats: VehicleStats;
  baseColor: string;
  accentColor: string;
  unlockedByDefault: boolean;
  coinCost: number;
  trophyCost: number;
  description: string;
}

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  accent: string;
}

export interface DriverDef {
  id: DriverId;
  name: string;
  abilityName: string;
  abilityDesc: string;
  color: string;
  helmetColor: string;
  unlockedByDefault: boolean;
  coinCost: number;
  unlockViaDuel: boolean;
}

export interface PowerupDef {
  id: PowerupId;
  name: string;
  category: PowerupCategory;
  rarity: PowerupRarity;
  baseDuration: number;
  durationPerLevel: number;
  baseMagnitude: number;
  magnitudePerLevel: number;
  blockedByShield: boolean;
  removableByCure: boolean;
  description: string;
  color: string;
  targetLeader?: boolean;
  charges?: number;
}

export interface TrackPropSpawn {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
  destructible: boolean;
}

export interface TrackDef {
  id: TrackId;
  name: string;
  subtitle: string;
  laps: number;
  timeOfDay: TimeOfDay;
  waterType: 'ocean' | 'lava' | 'arctic' | 'canyon_pool';
  waterLevel: number;
  ambientColor: string;
  accentColor: string;
  controlPoints: SplineControlPoint[];
  bubbleRows: number[]; // normalized s positions where rows of 4 bubbles spawn
  props: TrackPropSpawn[];
}

export interface BotProfile {
  name: string;
  difficulty: AIDifficulty;
  vehicleId: string;
  driverId: DriverId;
  paintHex: string;
  paintFinish: PaintFinish;
  decal: DecalId;
  deck: PowerupId[];
}

export interface PowerupSlotState {
  id: PowerupId | null;
  level: number;
  chargeRemaining: number; // counts down from 0.85s to 0
  ready: boolean;
}

export interface KartInput {
  throttle: number; // -1..1
  steer: number; // -1 (left) .. 1 (right)
  drift: boolean;
  fireSlot0: boolean;
  fireSlot1: boolean;
  activateAbility: boolean;
  manualRespawn: boolean;
}

export interface KartState {
  id: string;
  index: number;
  name: string;
  isPlayer: boolean;
  vehicleId: string;
  archetype: VehicleArchetype;
  driverId: DriverId;
  difficulty: AIDifficulty;
  paintHex: string;
  accentHex: string;
  paintFinish: PaintFinish;
  decal: DecalId;
  deck: PowerupId[];
  deckIndex: number;
  deckOrder: PowerupId[];
  stats: VehicleStats;

  // Spatial physics
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // radians, 0 = -Z? We'll use standard heading where forward = (sin(h), 0, -cos(h))
  pitch: number;
  roll: number;
  angularVel: number;
  speed: number;
  forwardSpeed: number;
  steerAngle: number;
  grounded: boolean;
  groundY: number;
  surface: SurfaceType;
  wheelSpin: number;
  suspension: [number, number, number, number]; // FL, FR, RL, RR compression 0..1
  suspensionVel: [number, number, number, number];
  airTime: number;

  // Drift state
  drifting: boolean;
  driftDir: number; // -1 left, +1 right, 0 none
  driftCharge: number; // seconds held
  driftTier: 0 | 1 | 2 | 3;

  // Race progress
  nearestNodeIdx: number;
  splineS: number;
  prevSplineS: number;
  lateralOffset: number;
  lap: number; // 1-indexed during race
  maxProgress: number;
  raceProgress: number; // lap - 1 + splineS
  rank: number; // 1..N
  finished: boolean;
  finishTime: number;
  wrongWay: boolean;
  lastSafeNodeIdx: number;

  // Score (Daily Drift mode)
  driftScore: number;
  currentDriftPoints: number;

  // Combat & Statuses
  slots: [PowerupSlotState, PowerupSlotState];
  abilityCooldown: number; // 5s initial countdown
  abilityUsed: boolean;
  abilityActiveTimer: number;
  abilityKind: DriverId | null;

  boostTimer: number;
  boostMult: number;
  autopilotTimer: number;
  autopilotKind: 'warp' | 'police' | 'bull' | null;
  shieldCharges: number;
  shieldTimer: number;
  untouchableTimer: number;
  frozenTimer: number;
  confusedTimer: number;
  jammerTimer: number;
  donutTimer: number;
  discoTimer: number;
  roxyArmorTimer: number;
  slipSpinTimer: number;

  crashTimer: number;
  invulnTimer: number;
  ejectionProgress: number; // 0..1 visual arc

  bigBangTimer: number; // >0 means ticking overhead countdown orb!
  bigBangSourceId: string | null;
  bigBangRadius: number;
  hasIncomingThreat: boolean;

  // AI internal tracking
  aiLaneOffset: number;
  aiLaneTimer: number;
  aiStuckTimer: number;
  aiDecisionCooldown: number;
  aiAbilityDelay: number;
  aiHazardTrailTimer: number;
  aiLastProgressCheck: number;
  aiReverseTimer: number;
}

export type ProjectileKind =
  | 'firework'
  | 'freeze_ray'
  | 'fireball'
  | 'seeker_totem'
  | 'dodgeball'
  | 'rocket'
  | 'beach_ball'
  | 'night_bat'
  | 'phantom_skull'
  | 'spring_glove';

export interface ProjectileEntity {
  id: number;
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
  maxLife: number;
  bouncesLeft: number;
  powerupId: PowerupId | null;
  splineS: number;
  nearestNodeIdx: number;
  loopedOnce: boolean; // Night Bat fired by 1st place loops around once
  hitCooldown: number;
}

export type HazardKind =
  | 'oil_slick'
  | 'spiked_jacks'
  | 'fake_bubble'
  | 'chicken'
  | 'fire_patch'
  | 'flower_patch';

export interface HazardEntity {
  id: number;
  kind: HazardKind;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  wanderTimer: number;
  armDelay: number;
}

export interface PowerupBubble {
  id: number;
  x: number;
  y: number;
  z: number;
  splineS: number;
  lateralOffset: number;
  respawnTimer: number; // 0 = active
  bobPhase: number;
}

export interface TrackPropState {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
  radius: number;
  destructible: boolean;
  destroyed: boolean;
  respawnTimer: number;
}

export interface EventFeedItem {
  id: number;
  timestamp: number;
  attackerName: string;
  attackerColor: string;
  targetName: string;
  targetColor: string;
  powerupId: PowerupId | DriverId;
  powerupName: string;
  isPlayerHit: boolean;
  isPlayerFire: boolean;
  ttl: number;
}

export type SimVisualEventKind =
  | 'explosion'
  | 'big_bang'
  | 'lightning_arc'
  | 'sonic_pulse'
  | 'splash'
  | 'lava_splash'
  | 'boost_burst'
  | 'drift_pop'
  | 'pickup'
  | 'crash'
  | 'shield_block'
  | 'cure_sparkle'
  | 'freeze_hit'
  | 'fire_weapon'
  | 'jump_launch'
  | 'countdown_beep'
  | 'countdown_go'
  | 'lap_complete'
  | 'race_finish'
  | 'prop_destroy'
  | 'ability_cast'
  | 'confetti'
  | 'vacuum_steal';

export interface SimVisualEvent {
  kind: SimVisualEventKind;
  x: number;
  y: number;
  z: number;
  x2?: number;
  y2?: number;
  z2?: number;
  color: string;
  scale: number;
  isPlayer?: boolean;
  tier?: number;
  countdown?: number;
}

export type RacePhase = 'title_demo' | 'countdown' | 'racing' | 'paused' | 'finished';

export interface RaceConfig {
  mode: GameModeType;
  trackId: TrackId;
  playerVehicleId: string;
  playerDriverId: DriverId;
  playerPaintHex: string;
  playerPaintFinish: PaintFinish;
  playerDecal: DecalId;
  playerDeck: PowerupId[];
  cardLevels: Record<PowerupId, number>;
  seed?: number;
  isDemo?: boolean;
  playerName?: string;
}

export interface StandingEntry {
  kartId: string;
  name: string;
  isPlayer: boolean;
  rank: number;
  driverId: DriverId;
  vehicleId: string;
  paintHex: string;
  finishTime: number;
  driftScore: number;
  finished: boolean;
}

export interface PlayerProgress {
  coins: number;
  gems: number;
  teamXP: number;
  teamLevel: number;
  trophies: number;
  wins: number;
  duelWins: number;
  racesCompleted: number;
  unlockedVehicles: string[];
  unlockedDrivers: DriverId[];
  selectedVehicleId: string;
  selectedDriverId: DriverId;
  selectedPaintHex: string;
  selectedPaintFinish: PaintFinish;
  selectedDecal: DecalId;
  deck: PowerupId[];
  cardLevels: Record<PowerupId, number>;
  cardCounts: Record<PowerupId, number>;
  bestDriftScore: number;
  muted: boolean;
}

export interface ChestReward {
  coins: number;
  gems: number;
  xp: number;
  trophies: number;
  cards: { id: PowerupId; amount: number }[];
  unlockedVehicleId?: string;
  unlockedDriverId?: DriverId;
}

export interface RaceSnapshot {
  phase: RacePhase;
  mode: GameModeType;
  trackId: TrackId;
  laps: number;
  elapsedTime: number;
  countdownTimer: number;
  countdownStep: number; // 3, 2, 1, 0 (GO!)
  karts: KartState[];
  projectiles: ProjectileEntity[];
  hazards: HazardEntity[];
  bubbles: PowerupBubble[];
  props: TrackPropState[];
  eventFeed: EventFeedItem[];
  standings: StandingEntry[];
  playerRank: number;
  playerFinishTime: number;
}
