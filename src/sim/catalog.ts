// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import type {
  BotProfile,
  DecalId,
  DriverDef,
  DriverId,
  PaintFinish,
  PaintSwatch,
  PowerupDef,
  PowerupId,
  PropKind,
  SplineControlPoint,
  TrackDef,
  TrackId,
  TrackPropSpawn,
  VehicleDef,
} from './types';
import { TrackSpline } from './spline';
import { SeededRng } from './rng';

// ─────────────────────────────────────────────────────────────────────────────
// 12 Original Vehicles across 4 Archetypes
// ─────────────────────────────────────────────────────────────────────────────

export const VEHICLES: VehicleDef[] = [
  // Balanced Buggies
  {
    id: 'sand_hopper',
    name: 'Sand Hopper',
    archetype: 'buggy',
    stats: { topSpeed: 37.5, acceleration: 25.0, handling: 0.94, strengthMass: 0.9 },
    baseColor: '#f97316',
    accentColor: '#fde047',
    unlockedByDefault: true,
    coinCost: 0,
    trophyCost: 0,
    description: 'Agile tropical dune buggy tuned for sandy S-bends and clean landings.',
  },
  {
    id: 'tiki_cruiser',
    name: 'Tiki Cruiser',
    archetype: 'buggy',
    stats: { topSpeed: 39.2, acceleration: 26.2, handling: 0.96, strengthMass: 0.95 },
    baseColor: '#14b8a6',
    accentColor: '#fbbf24',
    unlockedByDefault: false,
    coinCost: 850,
    trophyCost: 0,
    description: 'Carved island suspension with razor-sharp balance through rough surf.',
  },
  {
    id: 'dune_nomad',
    name: 'Dune Nomad',
    archetype: 'buggy',
    stats: { topSpeed: 41.0, acceleration: 27.0, handling: 0.98, strengthMass: 1.0 },
    baseColor: '#eab308',
    accentColor: '#0ea5e9',
    unlockedByDefault: false,
    coinCost: 1600,
    trophyCost: 15,
    description: 'Twin-shock desert raider built to stay planted at peak velocity.',
  },

  // Heavy Monster Trucks
  {
    id: 'bulldog_rig',
    name: 'Bulldog Rig',
    archetype: 'monster',
    stats: { topSpeed: 36.2, acceleration: 22.8, handling: 0.82, strengthMass: 1.24 },
    baseColor: '#ef4444',
    accentColor: '#f8fafc',
    unlockedByDefault: true,
    coinCost: 0,
    trophyCost: 0,
    description: 'Chunky monster treads shrug off mud, sand, and rival bumper hits.',
  },
  {
    id: 'magma_hauler',
    name: 'Magma Hauler',
    archetype: 'monster',
    stats: { topSpeed: 38.4, acceleration: 24.0, handling: 0.84, strengthMass: 1.3 },
    baseColor: '#b91c1c',
    accentColor: '#fb923c',
    unlockedByDefault: false,
    coinCost: 1000,
    trophyCost: 0,
    description: 'Volcanic steel chassis forged to smash barrels and shrug knockback.',
  },
  {
    id: 'titan_brute',
    name: 'Titan Brute',
    archetype: 'monster',
    stats: { topSpeed: 40.5, acceleration: 24.8, handling: 0.86, strengthMass: 1.38 },
    baseColor: '#4f46e5',
    accentColor: '#22d3ee',
    unlockedByDefault: false,
    coinCost: 1900,
    trophyCost: 25,
    description: 'Unstoppable heavyweight crusher with thunderous momentum.',
  },

  // Lightweight Supercars
  {
    id: 'sunstrider_gt',
    name: 'Sunstrider GT',
    archetype: 'supercar',
    stats: { topSpeed: 41.2, acceleration: 25.4, handling: 0.9, strengthMass: 0.72 },
    baseColor: '#0ea5e9',
    accentColor: '#fef08a',
    unlockedByDefault: true,
    coinCost: 0,
    trophyCost: 0,
    description: 'Low-slung coastal missile built for blistering asphalt straightaways.',
  },
  {
    id: 'volt_formula',
    name: 'Volt Formula',
    archetype: 'supercar',
    stats: { topSpeed: 42.8, acceleration: 27.6, handling: 0.94, strengthMass: 0.68 },
    baseColor: '#06b6d4',
    accentColor: '#a3e635',
    unlockedByDefault: false,
    coinCost: 1200,
    trophyCost: 0,
    description: 'Featherweight open-cockpit racer with lightning launch acceleration.',
  },
  {
    id: 'apex_coupe',
    name: 'Apex Coupe',
    archetype: 'supercar',
    stats: { topSpeed: 44.2, acceleration: 28.4, handling: 0.97, strengthMass: 0.76 },
    baseColor: '#ec4899',
    accentColor: '#fde047',
    unlockedByDefault: false,
    coinCost: 2200,
    trophyCost: 35,
    description: 'Pinpoint aerodynamic wing and scorching top-end speed.',
  },

  // Drift Specialists
  {
    id: 'drift_fang',
    name: 'Drift Fang',
    archetype: 'drift',
    stats: { topSpeed: 38.6, acceleration: 26.8, handling: 1.05, strengthMass: 0.84 },
    baseColor: '#a855f7',
    accentColor: '#22d3ee',
    unlockedByDefault: false,
    coinCost: 650,
    trophyCost: 0,
    description: 'Widebody corner carver that charges Mini-Turbos effortlessly.',
  },
  {
    id: 'canyon_viper',
    name: 'Canyon Viper',
    archetype: 'drift',
    stats: { topSpeed: 40.4, acceleration: 27.5, handling: 1.08, strengthMass: 0.88 },
    baseColor: '#10b981',
    accentColor: '#facc15',
    unlockedByDefault: false,
    coinCost: 1450,
    trophyCost: 10,
    description: 'Balanced tail-out power slides tailored for hairpin combo chains.',
  },
  {
    id: 'frost_runner',
    name: 'Frost Runner',
    archetype: 'drift',
    stats: { topSpeed: 42.0, acceleration: 28.8, handling: 1.12, strengthMass: 0.92 },
    baseColor: '#38bdf8',
    accentColor: '#e0f2fe',
    unlockedByDefault: false,
    coinCost: 2100,
    trophyCost: 30,
    description: 'Glacier-tuned twin exhaust flyer with razor drift recovery on ice.',
  },
];

export const VEHICLE_MAP: Record<string, VehicleDef> = Object.fromEntries(
  VEHICLES.map((v) => [v.id, v])
);

// ─────────────────────────────────────────────────────────────────────────────
// Cosmetics: Finishes, Swatches, Decals
// ─────────────────────────────────────────────────────────────────────────────

export const PAINT_FINISHES: { id: PaintFinish; name: string }[] = [
  { id: 'metallic', name: 'Metallic' },
  { id: 'matte', name: 'Matte' },
  { id: 'rainbow', name: 'Rainbow' },
  { id: 'chrome', name: 'Chrome' },
];

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'sunset_orange', name: 'Sunset', hex: '#f97316', accent: '#fde047' },
  { id: 'lagoon_cyan', name: 'Lagoon', hex: '#06b6d4', accent: '#ffffff' },
  { id: 'coral_red', name: 'Coral', hex: '#ef4444', accent: '#fef08a' },
  { id: 'lime_zest', name: 'Lime', hex: '#84cc16', accent: '#0f172a' },
  { id: 'royal_violet', name: 'Violet', hex: '#8b5cf6', accent: '#22d3ee' },
  { id: 'hot_pink', name: 'Flamingo', hex: '#ec4899', accent: '#fef08a' },
  { id: 'solar_gold', name: 'Solar', hex: '#eab308', accent: '#1e293b' },
  { id: 'arctic_mint', name: 'Arctic', hex: '#14b8a6', accent: '#e0f2fe' },
];

export const DECALS: { id: DecalId; name: string }[] = [
  { id: 'none', name: 'Clean' },
  { id: 'tiger', name: 'Tiger' },
  { id: 'polka', name: 'Polka' },
  { id: 'skulls', name: 'Skulls' },
  { id: 'stripes', name: 'Stripes' },
];

// ─────────────────────────────────────────────────────────────────────────────
// 8 Original Drivers with Single-Use Special Abilities
// ─────────────────────────────────────────────────────────────────────────────

export const DRIVERS: DriverDef[] = [
  {
    id: 'blitz',
    name: 'Blitz',
    abilityName: 'Burning Rubber',
    abilityDesc: '1.38× blazing speed burst leaving fiery crash patches behind.',
    color: '#f97316',
    helmetColor: '#fde047',
    unlockedByDefault: true,
    coinCost: 0,
    unlockViaDuel: false,
  },
  {
    id: 'koa',
    name: 'Koa',
    abilityName: 'Tiki Bloom',
    abilityDesc: 'Speed burst that scatters blooming spin-out flowers in your wake.',
    color: '#10b981',
    helmetColor: '#fb7185',
    unlockedByDefault: true,
    coinCost: 0,
    unlockViaDuel: false,
  },
  {
    id: 'volt_bot',
    name: 'Volt-Bot',
    abilityName: 'Upbeat Pulse',
    abilityDesc: '18m sonic ring that bounces nearby rivals high into the air!',
    color: '#06b6d4',
    helmetColor: '#a3e635',
    unlockedByDefault: true,
    coinCost: 0,
    unlockViaDuel: false,
  },
  {
    id: 'lucha',
    name: 'Lucha',
    abilityName: 'Body Slam',
    abilityDesc: 'Heavy radial shockwave blasting nearby karts sideways off-line.',
    color: '#ef4444',
    helmetColor: '#facc15',
    unlockedByDefault: true,
    coinCost: 0,
    unlockViaDuel: false,
  },
  {
    id: 'groove',
    name: 'Groove',
    abilityName: 'Disco Fever',
    abilityDesc: 'Pulsing funk aura forcing rivals inside to swerve rhythmically!',
    color: '#a855f7',
    helmetColor: '#f472b6',
    unlockedByDefault: false,
    coinCost: 750,
    unlockViaDuel: true,
  },
  {
    id: 'roxy',
    name: 'Roxy',
    abilityName: 'Derby Riot',
    abilityDesc: 'Spiked bumper armor for 5s — smash rivals to send them crashing!',
    color: '#ec4899',
    helmetColor: '#1e293b',
    unlockedByDefault: false,
    coinCost: 900,
    unlockViaDuel: true,
  },
  {
    id: 'salty',
    name: 'Salty',
    abilityName: 'Beach Ball Blast',
    abilityDesc: 'Launches 6 bouncing giant beach balls bowling down the track!',
    color: '#0ea5e9',
    helmetColor: '#fb923c',
    unlockedByDefault: false,
    coinCost: 1100,
    unlockViaDuel: true,
  },
  {
    id: 'bones',
    name: 'Bones',
    abilityName: 'Phantom Surge',
    abilityDesc: 'Ghostly boost + homing skull orb applying Haze of Confusion.',
    color: '#6366f1',
    helmetColor: '#e2e8f0',
    unlockedByDefault: false,
    coinCost: 1250,
    unlockViaDuel: true,
  },
];

export const DRIVER_MAP: Record<DriverId, DriverDef> = Object.fromEntries(
  DRIVERS.map((d) => [d.id, d])
) as Record<DriverId, DriverDef>;

// ─────────────────────────────────────────────────────────────────────────────
// 27 Data-Driven Powerups (Common, Rare, Epic; Levels 1..10)
// ─────────────────────────────────────────────────────────────────────────────

export const POWERUPS: PowerupDef[] = [
  // Projectiles (8)
  {
    id: 'firework',
    name: 'Firework',
    category: 'projectile',
    rarity: 'common',
    baseDuration: 1.0,
    durationPerLevel: 0.04,
    baseMagnitude: 58,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: false,
    description: 'High-speed bursting bottle rocket that blasts the rival ahead.',
    color: '#fb7185',
  },
  {
    id: 'freeze_ray',
    name: 'Freeze Ray',
    category: 'projectile',
    rarity: 'rare',
    baseDuration: 2.1,
    durationPerLevel: 0.14,
    baseMagnitude: 62,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: true,
    description: 'Chilling beam that encases struck karts in slippery solid ice.',
    color: '#38bdf8',
  },
  {
    id: 'fireball',
    name: 'Fireball',
    category: 'projectile',
    rarity: 'common',
    baseDuration: 1.2,
    durationPerLevel: 0.06,
    baseMagnitude: 56,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: false,
    description: 'Blazing magma orb with explosive AoE crash splash on impact.',
    color: '#f97316',
  },
  {
    id: 'seeker_totem',
    name: 'Seeker Totem',
    category: 'projectile',
    rarity: 'rare',
    baseDuration: 4.5,
    durationPerLevel: 0.25,
    baseMagnitude: 54,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: false,
    description: 'Homing carved idol that locks onto the closest rival ahead.',
    color: '#f59e0b',
  },
  {
    id: 'dodgeball_fury',
    name: 'Dodgeball Fury',
    category: 'projectile',
    rarity: 'common',
    baseDuration: 4.0,
    durationPerLevel: 0.2,
    baseMagnitude: 58,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: false,
    description: 'Rubber cannonball that ricochets 3 times across track walls.',
    color: '#ef4444',
  },
  {
    id: 'rocket_barrage',
    name: 'Rocket Barrage',
    category: 'projectile',
    rarity: 'rare',
    baseDuration: 1.1,
    durationPerLevel: 0.05,
    baseMagnitude: 60,
    magnitudePerLevel: 2.0,
    blockedByShield: true,
    removableByCure: false,
    description: 'Launches a deadly 3-rocket fan spread down the straightaway.',
    color: '#dc2626',
  },
  {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    category: 'projectile',
    rarity: 'epic',
    baseDuration: 1.4,
    durationPerLevel: 0.08,
    baseMagnitude: 15, // arc radius
    magnitudePerLevel: 0.8,
    blockedByShield: true,
    removableByCure: false,
    description: 'Arcs instantaneously through nearby rivals within 15m!',
    color: '#22d3ee',
  },
  {
    id: 'spring_glove',
    name: 'Spring Glove',
    category: 'projectile',
    rarity: 'common',
    baseDuration: 0.8,
    durationPerLevel: 0.05,
    baseMagnitude: 26, // knockback strength
    magnitudePerLevel: 1.4,
    blockedByShield: true,
    removableByCure: false,
    description: 'Extends a giant boxing punch knocking nearby rivals flying.',
    color: '#e11d48',
  },

  // Winner Whackers (2)
  {
    id: 'night_bat',
    name: 'Night Bat',
    category: 'winner_whacker',
    rarity: 'epic',
    baseDuration: 12.0,
    durationPerLevel: 0.5,
    baseMagnitude: 1.8, // speed mult along spline
    magnitudePerLevel: 0.03,
    blockedByShield: true,
    removableByCure: false,
    targetLeader: true,
    description: 'Races the centerline at 1.8× speed to crash 1st place (loops if fired by 1st!).',
    color: '#8b5cf6',
  },
  {
    id: 'big_bang',
    name: 'Big Bang',
    category: 'winner_whacker',
    rarity: 'epic',
    baseDuration: 3.0, // countdown seconds
    durationPerLevel: 0.0,
    baseMagnitude: 16, // blast radius
    magnitudePerLevel: 0.8,
    blockedByShield: true,
    removableByCure: true,
    targetLeader: true,
    description: 'Attaches a 3s ticking bomb orb to 1st place! Stop it with Cure or Shield.',
    color: '#facc15',
  },

  // Speed & Autopilot (6)
  {
    id: 'boost_juice',
    name: 'Boost Juice',
    category: 'speed_autopilot',
    rarity: 'common',
    baseDuration: 2.0,
    durationPerLevel: 0.14,
    baseMagnitude: 1.32,
    magnitudePerLevel: 0.015,
    blockedByShield: false,
    removableByCure: false,
    description: 'Citrus nitro surge delivering crisp top-speed acceleration.',
    color: '#84cc16',
  },
  {
    id: 'rocket_boost',
    name: 'Rocket Boost',
    category: 'speed_autopilot',
    rarity: 'rare',
    baseDuration: 3.0,
    durationPerLevel: 0.18,
    baseMagnitude: 1.46,
    magnitudePerLevel: 0.02,
    blockedByShield: false,
    removableByCure: false,
    description: 'Twin jet thruster roar tearing through sand, mud, and curves.',
    color: '#fb923c',
  },
  {
    id: 'warp_autopilot',
    name: 'Warp Autopilot',
    category: 'speed_autopilot',
    rarity: 'epic',
    baseDuration: 3.6,
    durationPerLevel: 0.22,
    baseMagnitude: 1.56,
    magnitudePerLevel: 0.02,
    blockedByShield: false,
    removableByCure: false,
    description: 'Self-steering hyper-spline dash that rams rivals out of your lane.',
    color: '#a855f7',
  },
  {
    id: 'police_pursuit',
    name: 'Police Pursuit',
    category: 'speed_autopilot',
    rarity: 'rare',
    baseDuration: 3.2,
    durationPerLevel: 0.18,
    baseMagnitude: 1.45,
    magnitudePerLevel: 0.02,
    blockedByShield: false,
    removableByCure: false,
    description: 'Flashing siren autopilot slamming rivals aside as you blaze ahead.',
    color: '#3b82f6',
  },
  {
    id: 'angry_bull',
    name: 'Angry Bull',
    category: 'speed_autopilot',
    rarity: 'rare',
    baseDuration: 2.8,
    durationPerLevel: 0.16,
    baseMagnitude: 1.42,
    magnitudePerLevel: 0.02,
    blockedByShield: false,
    removableByCure: false,
    description: 'Unstoppable horned ramming charge that tosses rivals skyward.',
    color: '#dc2626',
  },
  {
    id: 'jump_spring',
    name: 'Jump Spring',
    category: 'speed_autopilot',
    rarity: 'common',
    baseDuration: 0.6,
    durationPerLevel: 0.05,
    baseMagnitude: 17.5, // vertical impulse
    magnitudePerLevel: 0.6,
    blockedByShield: false,
    removableByCure: false,
    description: 'Coil-springs your kart sky-high over traps and rivals with a hop boost.',
    color: '#22c55e',
  },

  // Traps & Debuffs (7)
  {
    id: 'oil_slick',
    name: 'Oil Slick',
    category: 'trap_debuff',
    rarity: 'common',
    baseDuration: 18.0,
    durationPerLevel: 1.2,
    baseMagnitude: 1.6, // spin duration
    magnitudePerLevel: 0.08,
    blockedByShield: true,
    removableByCure: false,
    description: 'Drops a glossy black slick behind you causing rival spin-outs.',
    color: '#475569',
  },
  {
    id: 'spiked_jacks',
    name: 'Spiked Jacks',
    category: 'trap_debuff',
    rarity: 'common',
    baseDuration: 18.0,
    durationPerLevel: 1.2,
    baseMagnitude: 1.4,
    magnitudePerLevel: 0.06,
    blockedByShield: true,
    removableByCure: false,
    description: 'Scatters 3 metallic caltrops across the track to crash pursuers.',
    color: '#94a3b8',
  },
  {
    id: 'fake_bubble',
    name: 'Fake Bubble',
    category: 'trap_debuff',
    rarity: 'rare',
    baseDuration: 22.0,
    durationPerLevel: 1.5,
    baseMagnitude: 1.4,
    magnitudePerLevel: 0.06,
    blockedByShield: true,
    removableByCure: false,
    description: 'Deceptive decoy powerup orb that detonates when a rival grabs it!',
    color: '#f43f5e',
  },
  {
    id: 'cluck_crate',
    name: 'Cluck Crate',
    category: 'trap_debuff',
    rarity: 'rare',
    baseDuration: 16.0,
    durationPerLevel: 1.0,
    baseMagnitude: 2.5, // chicken slow duration
    magnitudePerLevel: 0.15,
    blockedByShield: true,
    removableByCure: false,
    description: 'Spawns 4 wandering clucking chickens that slow colliding drivers.',
    color: '#fef3c7',
  },
  {
    id: 'donut_tires',
    name: 'Donut Tires',
    category: 'trap_debuff',
    rarity: 'rare',
    baseDuration: 4.5,
    durationPerLevel: 0.28,
    baseMagnitude: 0.72, // speed/handling factor
    magnitudePerLevel: -0.012,
    blockedByShield: true,
    removableByCure: true,
    description: 'Inflates the closest rival’s tires into sluggish giant donuts!',
    color: '#f472b6',
  },
  {
    id: 'haze_of_confusion',
    name: 'Haze of Confusion',
    category: 'trap_debuff',
    rarity: 'rare',
    baseDuration: 4.2,
    durationPerLevel: 0.22,
    baseMagnitude: 1.0,
    magnitudePerLevel: 0.0,
    blockedByShield: true,
    removableByCure: true,
    description: 'Swirls rival minds ahead, flipping their steering controls backward.',
    color: '#c084fc',
  },
  {
    id: 'jammer',
    name: 'Jammer',
    category: 'trap_debuff',
    rarity: 'epic',
    baseDuration: 5.0,
    durationPerLevel: 0.3,
    baseMagnitude: 1.0,
    magnitudePerLevel: 0.0,
    blockedByShield: true,
    removableByCure: true,
    description: 'Broadcasts static locking out every nearby rival’s powerup slots!',
    color: '#eab308',
  },

  // Defense & Utility (4)
  {
    id: 'shield',
    name: 'Shield',
    category: 'defense_utility',
    rarity: 'common',
    baseDuration: 7.0,
    durationPerLevel: 0.5,
    baseMagnitude: 1, // hit charges
    magnitudePerLevel: 0.2,
    charges: 1,
    blockedByShield: false,
    removableByCure: false,
    description: 'Translucent energy dome absorbing incoming crashes and debuffs.',
    color: '#38bdf8',
  },
  {
    id: 'cure',
    name: 'Cure',
    category: 'defense_utility',
    rarity: 'rare',
    baseDuration: 0.5,
    durationPerLevel: 0.05,
    baseMagnitude: 1.15, // mini speed relief
    magnitudePerLevel: 0.02,
    blockedByShield: false,
    removableByCure: false,
    description: 'Cleanses Freeze, Confusion, Jammer, Donut Tires, and cancels Big Bang!',
    color: '#2dd4bf',
  },
  {
    id: 'untouchable',
    name: 'Untouchable',
    category: 'defense_utility',
    rarity: 'epic',
    baseDuration: 4.5,
    durationPerLevel: 0.25,
    baseMagnitude: 1.28, // immunity + speed
    magnitudePerLevel: 0.015,
    blockedByShield: false,
    removableByCure: false,
    description: 'Golden invincibility + blazing speed knocking away anyone you touch!',
    color: '#fde047',
  },
  {
    id: 'power_vacuum',
    name: 'Power Vacuum',
    category: 'defense_utility',
    rarity: 'epic',
    baseDuration: 1.0,
    durationPerLevel: 0.05,
    baseMagnitude: 32, // range
    magnitudePerLevel: 2.0,
    blockedByShield: false,
    removableByCure: false,
    description: 'Snatches the closest rival’s loaded powerup right into your slot!',
    color: '#ec4899',
  },
];

export const POWERUP_MAP: Record<PowerupId, PowerupDef> = Object.fromEntries(
  POWERUPS.map((p) => [p.id, p])
) as Record<PowerupId, PowerupDef>;

export const DEFAULT_DECK: PowerupId[] = [
  'firework',
  'boost_juice',
  'shield',
  'oil_slick',
  'seeker_totem',
  'freeze_ray',
  'night_bat',
  'cure',
];

export function getPowerupDuration(id: PowerupId, level: number): number {
  const def = POWERUP_MAP[id];
  const lvl = Math.max(1, Math.min(10, level));
  return def.baseDuration + def.durationPerLevel * (lvl - 1);
}

export function getPowerupMagnitude(id: PowerupId, level: number): number {
  const def = POWERUP_MAP[id];
  const lvl = Math.max(1, Math.min(10, level));
  return def.baseMagnitude + def.magnitudePerLevel * (lvl - 1);
}

export function getShieldCharges(level: number): number {
  return level >= 8 ? 3 : level >= 4 ? 2 : 1;
}

// ─────────────────────────────────────────────────────────────────────────────
// Procedural Scenic & Destructible Prop Placer around a Spline
// ─────────────────────────────────────────────────────────────────────────────

function scatterTrackProps(
  controlPoints: SplineControlPoint[],
  seed: number,
  sideKinds: PropKind[],
  shoulderBarrelChance: number,
  archIndices: number[]
): TrackPropSpawn[] {
  const spline = new TrackSpline(controlPoints, 12);
  const rng = new SeededRng(seed);
  const props: TrackPropSpawn[] = [];
  const n = spline.nodes.length;

  // Scenic props outside road edge (every ~4 nodes)
  for (let i = 0; i < n; i += 4) {
    const node = spline.nodes[i];
    if (node.surface === 'deep_water' || node.surface === 'lava') continue;

    for (const side of [-1, 1]) {
      if (!rng.chance(0.62)) continue;
      const dist = node.width * 0.5 + rng.range(4.2, 13.5);
      const px = node.pos.x + node.right.x * side * dist;
      const pz = node.pos.z + node.right.z * side * dist;

      // Avoid intersecting another part of the track
      const proj = spline.projectToSpline(px, pz);
      if (proj.distance < node.width * 0.5 + 3.0) continue;

      const kind = rng.pick(sideKinds);
      const destructible =
        kind === 'hut' ||
        kind === 'barrel' ||
        kind === 'tiki_totem' ||
        kind === 'umbrella' ||
        kind === 'cactus';
      props.push({
        kind,
        x: px,
        y: node.pos.y - 0.1,
        z: pz,
        rotation: rng.range(0, Math.PI * 2),
        scale: rng.range(0.85, 1.3),
        destructible,
      });
    }

    // Playful destructible barrels/totems on road shoulders
    if (rng.chance(shoulderBarrelChance) && !node.isJumpRamp && !node.boostPad) {
      const side = rng.chance(0.5) ? -1 : 1;
      const dist = node.width * 0.5 - 1.6;
      props.push({
        kind: sideKinds.includes('barrel') ? 'barrel' : 'tiki_totem',
        x: node.pos.x + node.right.x * side * dist,
        y: node.pos.y,
        z: node.pos.z + node.right.z * side * dist,
        rotation: rng.range(0, Math.PI * 2),
        scale: 1.0,
        destructible: true,
      });
    }
  }

  for (const idx of archIndices) {
    const node = spline.nodes[idx % n];
    props.push({
      kind: 'rock_arch',
      x: node.pos.x,
      y: node.pos.y,
      z: node.pos.z,
      rotation: Math.atan2(node.forward.x, -node.forward.z),
      scale: node.width / 18,
      destructible: false,
    });
  }

  return props;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4 Distinct Themed 3D Circuits (smooth non-intersecting closed loops)
// ─────────────────────────────────────────────────────────────────────────────

const paradiseControlPoints: SplineControlPoint[] = [
  { x: 0, y: 1.2, z: 0, width: 22, surface: 'asphalt' },
  { x: 0, y: 1.2, z: -65, width: 22, surface: 'asphalt', boostPad: true },
  { x: 18, y: 1.5, z: -128, width: 22, surface: 'sand' },
  { x: 76, y: 2.0, z: -162, width: 24, surface: 'sand' },
  { x: 138, y: 1.4, z: -138, width: 23, surface: 'sand', isJumpRamp: true },
  { x: 175, y: 0.4, z: -82, width: 25, surface: 'deep_water' },
  { x: 162, y: 1.3, z: -20, width: 23, surface: 'sand' },
  { x: 118, y: 2.4, z: 16, width: 22, surface: 'dirt', boostPad: true },
  { x: 132, y: 3.0, z: 76, width: 22, surface: 'sand' },
  { x: 102, y: 2.0, z: 126, width: 22, surface: 'sand' },
  { x: 38, y: 1.6, z: 136, width: 22, surface: 'asphalt', isJumpRamp: true },
  { x: -12, y: 1.2, z: 104, width: 22, surface: 'sand' },
  { x: -8, y: 1.2, z: 54, width: 22, surface: 'asphalt' },
];

const volcanoControlPoints: SplineControlPoint[] = [
  { x: 0, y: 3.0, z: 0, width: 22, surface: 'dirt' },
  { x: 0, y: 3.4, z: -62, width: 22, surface: 'dirt', boostPad: true },
  { x: 32, y: 6.2, z: -122, width: 22, surface: 'asphalt' },
  { x: 96, y: 8.0, z: -150, width: 24, surface: 'dirt', isJumpRamp: true },
  { x: 158, y: 2.5, z: -116, width: 24, surface: 'lava' },
  { x: 172, y: 4.5, z: -50, width: 22, surface: 'dirt' },
  { x: 132, y: 7.0, z: 2, width: 22, surface: 'dirt', boostPad: true },
  { x: 146, y: 9.2, z: 68, width: 22, surface: 'asphalt' },
  { x: 112, y: 6.5, z: 128, width: 23, surface: 'dirt', isJumpRamp: true },
  { x: 48, y: 2.6, z: 144, width: 24, surface: 'lava' },
  { x: -14, y: 4.5, z: 112, width: 22, surface: 'dirt' },
  { x: -16, y: 3.2, z: 56, width: 22, surface: 'asphalt', boostPad: true },
];

const glacierControlPoints: SplineControlPoint[] = [
  { x: 0, y: 2.0, z: 0, width: 23, surface: 'asphalt' },
  { x: -12, y: 2.2, z: -68, width: 23, surface: 'ice', boostPad: true },
  { x: 24, y: 3.8, z: -136, width: 25, surface: 'ice' },
  { x: 92, y: 5.5, z: -164, width: 24, surface: 'ice', isJumpRamp: true },
  { x: 156, y: 3.5, z: -130, width: 26, surface: 'ice' },
  { x: 184, y: 2.0, z: -62, width: 24, surface: 'ice' },
  { x: 144, y: 4.2, z: -4, width: 23, surface: 'asphalt', boostPad: true },
  { x: 108, y: 5.0, z: 52, width: 24, surface: 'ice' },
  { x: 128, y: 3.0, z: 118, width: 24, surface: 'ice' },
  { x: 64, y: 1.8, z: 150, width: 24, surface: 'ice', isJumpRamp: true },
  { x: 2, y: 2.2, z: 124, width: 23, surface: 'asphalt' },
  { x: -6, y: 2.0, z: 62, width: 23, surface: 'asphalt' },
];

const redMesaControlPoints: SplineControlPoint[] = [
  { x: 0, y: 2.4, z: 0, width: 22, surface: 'asphalt' },
  { x: 8, y: 2.6, z: -72, width: 22, surface: 'asphalt', boostPad: true },
  { x: 48, y: 5.8, z: -138, width: 22, surface: 'dirt' },
  { x: 118, y: 7.4, z: -158, width: 23, surface: 'asphalt', isJumpRamp: true },
  { x: 180, y: 4.0, z: -112, width: 24, surface: 'mud' },
  { x: 174, y: 3.2, z: -38, width: 23, surface: 'dirt' },
  { x: 126, y: 6.4, z: 12, width: 22, surface: 'asphalt', boostPad: true },
  { x: 152, y: 8.6, z: 78, width: 23, surface: 'dirt' },
  { x: 108, y: 6.0, z: 138, width: 24, surface: 'mud' },
  { x: 38, y: 4.2, z: 146, width: 23, surface: 'asphalt', isJumpRamp: true },
  { x: -16, y: 2.8, z: 108, width: 22, surface: 'dirt' },
  { x: -12, y: 2.5, z: 54, width: 22, surface: 'asphalt', boostPad: true },
];

export const TRACKS: TrackDef[] = [
  {
    id: 'paradise_cove',
    name: 'Paradise Cove',
    subtitle: 'Tropical beach S-bends, lagoon splash & palm huts',
    laps: 3,
    timeOfDay: 'morning',
    waterType: 'ocean',
    waterLevel: -0.25,
    ambientColor: '#38bdf8',
    accentColor: '#fde047',
    controlPoints: paradiseControlPoints,
    bubbleRows: [0.09, 0.28, 0.5, 0.72, 0.9],
    props: scatterTrackProps(
      paradiseControlPoints,
      101,
      ['palm', 'palm', 'hut', 'umbrella', 'tiki_totem', 'barrel'],
      0.22,
      []
    ),
  },
  {
    id: 'tiki_volcano',
    name: 'Tiki Volcano',
    subtitle: 'Sunset jungle, glowing lava rivers & stone arches',
    laps: 3,
    timeOfDay: 'sunset',
    waterType: 'lava',
    waterLevel: 0.4,
    ambientColor: '#fb923c',
    accentColor: '#ef4444',
    controlPoints: volcanoControlPoints,
    bubbleRows: [0.1, 0.29, 0.51, 0.71, 0.89],
    props: scatterTrackProps(
      volcanoControlPoints,
      202,
      ['tiki_totem', 'barrel', 'palm', 'barrel', 'tiki_totem'],
      0.34,
      [34, 88, 128]
    ),
  },
  {
    id: 'glacier_bay',
    name: 'Glacier Bay',
    subtitle: 'Arctic fjord, slippery ice sheets & aurora night',
    laps: 3,
    timeOfDay: 'aurora_night',
    waterType: 'arctic',
    waterLevel: -0.35,
    ambientColor: '#22d3ee',
    accentColor: '#a78bfa',
    controlPoints: glacierControlPoints,
    bubbleRows: [0.08, 0.27, 0.48, 0.69, 0.88],
    props: scatterTrackProps(
      glacierControlPoints,
      303,
      ['snow_pine', 'snow_pine', 'barrel', 'tiki_totem'],
      0.2,
      [42, 110]
    ),
  },
  {
    id: 'red_mesa',
    name: 'Red Mesa',
    subtitle: 'Golden canyon speedway, mud shortcuts & ramps',
    laps: 3,
    timeOfDay: 'golden_mesa',
    waterType: 'canyon_pool',
    waterLevel: -0.6,
    ambientColor: '#f59e0b',
    accentColor: '#dc2626',
    controlPoints: redMesaControlPoints,
    bubbleRows: [0.09, 0.3, 0.52, 0.73, 0.91],
    props: scatterTrackProps(
      redMesaControlPoints,
      404,
      ['cactus', 'cactus', 'barrel', 'hut', 'tiki_totem'],
      0.25,
      [26, 76, 122]
    ),
  },
];

export const TRACK_MAP: Record<TrackId, TrackDef> = Object.fromEntries(
  TRACKS.map((t) => [t.id, t])
) as Record<TrackId, TrackDef>;

// ─────────────────────────────────────────────────────────────────────────────
// 16 Realistic Asynchronous Bot Profiles
// ─────────────────────────────────────────────────────────────────────────────

export const BOT_PROFILES: BotProfile[] = [
  {
    name: 'KaiDrift99',
    difficulty: 'Champion',
    vehicleId: 'dune_nomad',
    driverId: 'blitz',
    paintHex: '#f97316',
    paintFinish: 'metallic',
    decal: 'stripes',
    deck: ['rocket_boost', 'night_bat', 'seeker_totem', 'shield', 'firework', 'cure', 'chain_lightning', 'oil_slick'],
  },
  {
    name: 'MayaWave',
    difficulty: 'Champion',
    vehicleId: 'apex_coupe',
    driverId: 'roxy',
    paintHex: '#ec4899',
    paintFinish: 'chrome',
    decal: 'tiger',
    deck: ['big_bang', 'warp_autopilot', 'freeze_ray', 'shield', 'fireball', 'donut_tires', 'boost_juice', 'power_vacuum'],
  },
  {
    name: 'TurboRohan',
    difficulty: 'Pro',
    vehicleId: 'magma_hauler',
    driverId: 'lucha',
    paintHex: '#ef4444',
    paintFinish: 'metallic',
    decal: 'skulls',
    deck: ['angry_bull', 'fireball', 'spiked_jacks', 'shield', 'rocket_barrage', 'boost_juice', 'cure', 'oil_slick'],
  },
  {
    name: 'ZoeSpark',
    difficulty: 'Pro',
    vehicleId: 'volt_formula',
    driverId: 'volt_bot',
    paintHex: '#06b6d4',
    paintFinish: 'rainbow',
    decal: 'polka',
    deck: ['chain_lightning', 'rocket_boost', 'seeker_totem', 'untouchable', 'jammer', 'jump_spring', 'firework', 'shield'],
  },
  {
    name: 'SkyeRider',
    difficulty: 'Pro',
    vehicleId: 'frost_runner',
    driverId: 'groove',
    paintHex: '#8b5cf6',
    paintFinish: 'metallic',
    decal: 'stripes',
    deck: ['freeze_ray', 'haze_of_confusion', 'boost_juice', 'dodgeball_fury', 'fake_bubble', 'cure', 'police_pursuit', 'shield'],
  },
  {
    name: 'BajaBen',
    difficulty: 'Rookie',
    vehicleId: 'sand_hopper',
    driverId: 'salty',
    paintHex: '#84cc16',
    paintFinish: 'matte',
    decal: 'none',
    deck: ['firework', 'boost_juice', 'oil_slick', 'shield', 'cluck_crate', 'dodgeball_fury', 'jump_spring', 'spring_glove'],
  },
  {
    name: 'LunaTide',
    difficulty: 'Rookie',
    vehicleId: 'tiki_cruiser',
    driverId: 'koa',
    paintHex: '#14b8a6',
    paintFinish: 'metallic',
    decal: 'polka',
    deck: ['firework', 'boost_juice', 'cure', 'cluck_crate', 'shield', 'freeze_ray', 'oil_slick', 'donut_tires'],
  },
  {
    name: 'RexNitro',
    difficulty: 'Champion',
    vehicleId: 'titan_brute',
    driverId: 'bones',
    paintHex: '#6366f1',
    paintFinish: 'chrome',
    decal: 'skulls',
    deck: ['night_bat', 'big_bang', 'angry_bull', 'jammer', 'untouchable', 'rocket_barrage', 'shield', 'cure'],
  },
  {
    name: 'CoralKid',
    difficulty: 'Rookie',
    vehicleId: 'bulldog_rig',
    driverId: 'lucha',
    paintHex: '#eab308',
    paintFinish: 'matte',
    decal: 'tiger',
    deck: ['spring_glove', 'boost_juice', 'oil_slick', 'shield', 'fireball', 'spiked_jacks', 'jump_spring', 'cluck_crate'],
  },
  {
    name: 'NovaApex',
    difficulty: 'Pro',
    vehicleId: 'sunstrider_gt',
    driverId: 'blitz',
    paintHex: '#0ea5e9',
    paintFinish: 'metallic',
    decal: 'stripes',
    deck: ['rocket_boost', 'seeker_totem', 'police_pursuit', 'firework', 'shield', 'freeze_ray', 'fake_bubble', 'cure'],
  },
  {
    name: 'MiloSplash',
    difficulty: 'Rookie',
    vehicleId: 'drift_fang',
    driverId: 'koa',
    paintHex: '#fb7185',
    paintFinish: 'rainbow',
    decal: 'polka',
    deck: ['dodgeball_fury', 'boost_juice', 'oil_slick', 'shield', 'cluck_crate', 'firework', 'spring_glove', 'cure'],
  },
  {
    name: 'ViperDev',
    difficulty: 'Pro',
    vehicleId: 'canyon_viper',
    driverId: 'roxy',
    paintHex: '#10b981',
    paintFinish: 'metallic',
    decal: 'tiger',
    deck: ['fireball', 'rocket_barrage', 'donut_tires', 'shield', 'boost_juice', 'seeker_totem', 'spiked_jacks', 'power_vacuum'],
  },
  {
    name: 'ArjunX',
    difficulty: 'Champion',
    vehicleId: 'volt_formula',
    driverId: 'salty',
    paintHex: '#f59e0b',
    paintFinish: 'chrome',
    decal: 'stripes',
    deck: ['warp_autopilot', 'night_bat', 'chain_lightning', 'untouchable', 'cure', 'freeze_ray', 'big_bang', 'rocket_boost'],
  },
  {
    name: 'SunnyK',
    difficulty: 'Rookie',
    vehicleId: 'sand_hopper',
    driverId: 'groove',
    paintHex: '#f472b6',
    paintFinish: 'matte',
    decal: 'none',
    deck: ['boost_juice', 'firework', 'oil_slick', 'shield', 'haze_of_confusion', 'jump_spring', 'cluck_crate', 'freeze_ray'],
  },
  {
    name: 'AshVolc',
    difficulty: 'Pro',
    vehicleId: 'magma_hauler',
    driverId: 'bones',
    paintHex: '#dc2626',
    paintFinish: 'matte',
    decal: 'skulls',
    deck: ['fireball', 'angry_bull', 'jammer', 'spiked_jacks', 'shield', 'rocket_barrage', 'fake_bubble', 'cure'],
  },
  {
    name: 'IceMika',
    difficulty: 'Champion',
    vehicleId: 'frost_runner',
    driverId: 'volt_bot',
    paintHex: '#38bdf8',
    paintFinish: 'rainbow',
    decal: 'stripes',
    deck: ['freeze_ray', 'night_bat', 'warp_autopilot', 'shield', 'chain_lightning', 'cure', 'seeker_totem', 'police_pursuit'],
  },
];
