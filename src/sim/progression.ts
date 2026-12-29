// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import {
  DEFAULT_DECK,
  DRIVERS,
  DRIVER_MAP,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  POWERUPS,
  POWERUP_MAP,
  VEHICLES,
  VEHICLE_MAP,
} from './catalog';
import { SeededRng } from './rng';
import {
  DECK_SIZE,
  MAX_CARD_LEVEL,
  type ChestReward,
  type DecalId,
  type DriverId,
  type GameModeType,
  type PaintFinish,
  type PlayerProgress,
  type PowerupId,
} from './types';

const VALID_DECALS: DecalId[] = ['none', 'tiger', 'polka', 'skulls', 'stripes'];

export function getCardsNeededForUpgrade(level: number): number {
  if (level >= MAX_CARD_LEVEL) return 9999;
  return 2 + level * 2;
}

export function getCoinCostForUpgrade(level: number): number {
  if (level >= MAX_CARD_LEVEL) return 99999;
  return 120 * level;
}

export function getXPForNextTeamLevel(teamLevel: number): number {
  return 250 + (teamLevel - 1) * 180;
}

export function createDefaultProgress(): PlayerProgress {
  const cardLevels = {} as Record<PowerupId, number>;
  const cardCounts = {} as Record<PowerupId, number>;
  for (const p of POWERUPS) {
    cardLevels[p.id] = 1;
    cardCounts[p.id] = DEFAULT_DECK.includes(p.id) ? 2 : 1;
  }

  return {
    coins: 600,
    gems: 25,
    teamXP: 0,
    teamLevel: 1,
    trophies: 0,
    wins: 0,
    duelWins: 0,
    racesCompleted: 0,
    unlockedVehicles: VEHICLES.filter((v) => v.unlockedByDefault).map((v) => v.id),
    unlockedDrivers: DRIVERS.filter((d) => d.unlockedByDefault).map((d) => d.id),
    selectedVehicleId: 'sand_hopper',
    selectedDriverId: 'blitz',
    selectedPaintHex: PAINT_SWATCHES[0].hex,
    selectedPaintFinish: 'metallic',
    selectedDecal: 'stripes',
    deck: DEFAULT_DECK.slice(),
    cardLevels,
    cardCounts,
    bestDriftScore: 0,
    muted: false,
  };
}

/**
 * Sanitizes any untrusted/corrupted saved JSON object into a safe PlayerProgress.
 */
export function sanitizeProgress(raw: unknown): PlayerProgress {
  const def = createDefaultProgress();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<PlayerProgress>;

  const safeNum = (val: unknown, fallback: number, min = 0, max = 9_999_999): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(val)));
  };

  def.coins = safeNum(obj.coins, def.coins);
  def.gems = safeNum(obj.gems, def.gems);
  def.teamXP = safeNum(obj.teamXP, def.teamXP);
  def.teamLevel = safeNum(obj.teamLevel, def.teamLevel, 1, 99);
  def.trophies = safeNum(obj.trophies, def.trophies);
  def.wins = safeNum(obj.wins, def.wins);
  def.duelWins = safeNum(obj.duelWins, def.duelWins);
  def.racesCompleted = safeNum(obj.racesCompleted, def.racesCompleted);
  def.bestDriftScore = safeNum(obj.bestDriftScore, def.bestDriftScore);
  def.muted = Boolean(obj.muted);

  if (Array.isArray(obj.unlockedVehicles)) {
    const valid = new Set(VEHICLES.filter((v) => v.unlockedByDefault).map((v) => v.id));
    for (const id of obj.unlockedVehicles) {
      if (typeof id === 'string' && VEHICLE_MAP[id]) valid.add(id);
    }
    def.unlockedVehicles = Array.from(valid);
  }

  if (Array.isArray(obj.unlockedDrivers)) {
    const valid = new Set<DriverId>(
      DRIVERS.filter((d) => d.unlockedByDefault).map((d) => d.id)
    );
    for (const id of obj.unlockedDrivers) {
      if (typeof id === 'string' && DRIVER_MAP[id as DriverId]) valid.add(id as DriverId);
    }
    def.unlockedDrivers = Array.from(valid);
  }

  if (
    typeof obj.selectedVehicleId === 'string' &&
    def.unlockedVehicles.includes(obj.selectedVehicleId)
  ) {
    def.selectedVehicleId = obj.selectedVehicleId;
  }

  if (
    typeof obj.selectedDriverId === 'string' &&
    def.unlockedDrivers.includes(obj.selectedDriverId as DriverId)
  ) {
    def.selectedDriverId = obj.selectedDriverId as DriverId;
  }

  if (
    typeof obj.selectedPaintHex === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(obj.selectedPaintHex)
  ) {
    def.selectedPaintHex = obj.selectedPaintHex;
  }

  if (
    typeof obj.selectedPaintFinish === 'string' &&
    PAINT_FINISHES.some((f) => f.id === obj.selectedPaintFinish)
  ) {
    def.selectedPaintFinish = obj.selectedPaintFinish as PaintFinish;
  }

  if (
    typeof obj.selectedDecal === 'string' &&
    VALID_DECALS.includes(obj.selectedDecal as DecalId)
  ) {
    def.selectedDecal = obj.selectedDecal as DecalId;
  }

  if (obj.cardLevels && typeof obj.cardLevels === 'object') {
    for (const p of POWERUPS) {
      def.cardLevels[p.id] = safeNum(
        (obj.cardLevels as Record<string, unknown>)[p.id],
        1,
        1,
        MAX_CARD_LEVEL
      );
    }
  }

  if (obj.cardCounts && typeof obj.cardCounts === 'object') {
    for (const p of POWERUPS) {
      def.cardCounts[p.id] = safeNum(
        (obj.cardCounts as Record<string, unknown>)[p.id],
        def.cardCounts[p.id],
        0,
        9999
      );
    }
  }

  if (Array.isArray(obj.deck)) {
    const cleanDeck: PowerupId[] = [];
    for (const item of obj.deck) {
      if (
        typeof item === 'string' &&
        POWERUP_MAP[item as PowerupId] &&
        !cleanDeck.includes(item as PowerupId)
      ) {
        cleanDeck.push(item as PowerupId);
      }
    }
    for (const fallback of DEFAULT_DECK) {
      if (cleanDeck.length >= DECK_SIZE) break;
      if (!cleanDeck.includes(fallback)) cleanDeck.push(fallback);
    }
    def.deck = cleanDeck.slice(0, DECK_SIZE);
  }

  return def;
}

export function serializeProgress(progress: PlayerProgress): string {
  return JSON.stringify(progress);
}

export function deserializeProgress(raw: string | null | undefined): PlayerProgress {
  if (!raw) return createDefaultProgress();
  try {
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return createDefaultProgress();
  }
}

export function toggleDeckCard(progress: PlayerProgress, id: PowerupId): PlayerProgress {
  if (!POWERUP_MAP[id]) return progress;
  const idx = progress.deck.indexOf(id);
  if (idx >= 0) {
    // Only allow swap out if > DECK_SIZE (keep deck full at 8)
    return progress;
  }
  // Replace last slot cleanly so deck stays exactly 8 cards
  const next = progress.deck.slice();
  next[DECK_SIZE - 1] = id;
  return { ...progress, deck: next };
}

export function swapDeckSlot(
  progress: PlayerProgress,
  slotIndex: number,
  newCardId: PowerupId
): PlayerProgress {
  if (slotIndex < 0 || slotIndex >= DECK_SIZE || !POWERUP_MAP[newCardId]) return progress;
  const next = progress.deck.slice();
  const existingIdx = next.indexOf(newCardId);
  if (existingIdx >= 0) {
    const tmp = next[slotIndex];
    next[slotIndex] = newCardId;
    next[existingIdx] = tmp;
  } else {
    next[slotIndex] = newCardId;
  }
  return { ...progress, deck: next };
}

export function upgradeCard(
  progress: PlayerProgress,
  id: PowerupId
): { progress: PlayerProgress; ok: boolean; reason?: string } {
  const level = progress.cardLevels[id] ?? 1;
  if (level >= MAX_CARD_LEVEL) {
    return { progress, ok: false, reason: 'Max level reached' };
  }
  const needCards = getCardsNeededForUpgrade(level);
  const needCoins = getCoinCostForUpgrade(level);
  const owned = progress.cardCounts[id] ?? 0;
  if (owned < needCards) {
    return { progress, ok: false, reason: `Need ${needCards} cards` };
  }
  if (progress.coins < needCoins) {
    return { progress, ok: false, reason: `Need ${needCoins} coins` };
  }

  const nextLevels = { ...progress.cardLevels, [id]: level + 1 };
  const nextCounts = { ...progress.cardCounts, [id]: owned - needCards };
  let xp = progress.teamXP + 45 * level;
  let teamLevel = progress.teamLevel;
  while (xp >= getXPForNextTeamLevel(teamLevel)) {
    xp -= getXPForNextTeamLevel(teamLevel);
    teamLevel++;
  }

  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - needCoins,
      cardLevels: nextLevels,
      cardCounts: nextCounts,
      teamXP: xp,
      teamLevel,
    },
  };
}

export function unlockVehicle(
  progress: PlayerProgress,
  vehicleId: string
): { progress: PlayerProgress; ok: boolean; reason?: string } {
  const def = VEHICLE_MAP[vehicleId];
  if (!def) return { progress, ok: false, reason: 'Unknown vehicle' };
  if (progress.unlockedVehicles.includes(vehicleId)) {
    return { progress: { ...progress, selectedVehicleId: vehicleId }, ok: true };
  }
  if (progress.coins < def.coinCost) {
    return { progress, ok: false, reason: `Need ${def.coinCost} coins` };
  }
  if (progress.trophies < def.trophyCost) {
    return { progress, ok: false, reason: `Need ${def.trophyCost} trophies` };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - def.coinCost,
      unlockedVehicles: [...progress.unlockedVehicles, vehicleId],
      selectedVehicleId: vehicleId,
    },
  };
}

export function unlockDriver(
  progress: PlayerProgress,
  driverId: DriverId
): { progress: PlayerProgress; ok: boolean; reason?: string } {
  const def = DRIVER_MAP[driverId];
  if (!def) return { progress, ok: false, reason: 'Unknown driver' };
  if (progress.unlockedDrivers.includes(driverId)) {
    return { progress: { ...progress, selectedDriverId: driverId }, ok: true };
  }
  if (progress.coins < def.coinCost) {
    return { progress, ok: false, reason: `Need ${def.coinCost} coins` };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - def.coinCost,
      unlockedDrivers: [...progress.unlockedDrivers, driverId],
      selectedDriverId: driverId,
    },
  };
}

/**
 * Generates Victory Chest rewards after a race and applies them to PlayerProgress.
 */
export function awardRaceChest(
  progress: PlayerProgress,
  mode: GameModeType,
  rank: number,
  driftScore: number,
  seed: number
): { progress: PlayerProgress; reward: ChestReward } {
  const rng = new SeededRng(seed);
  const rankFactor = mode === 'driver_duel_1v1' ? (rank === 1 ? 1.35 : 0.45) : Math.max(0.3, (7 - rank) / 6);

  const coins = Math.round(140 + 260 * rankFactor + (mode === 'daily_drift' ? Math.min(200, driftScore * 0.04) : 0));
  const gems = rank === 1 ? rng.int(4, 9) : rank <= 3 ? rng.int(2, 5) : 1;
  const xp = Math.round(65 + 115 * rankFactor);
  const trophies = rank === 1 ? 5 : rank === 2 ? 3 : rank === 3 ? 2 : 1;

  const cards: { id: PowerupId; amount: number }[] = [];
  const cardRolls = rank === 1 ? 4 : rank <= 3 ? 3 : 2;
  const pool = rng.shuffle(POWERUPS);
  const nextCounts = { ...progress.cardCounts };

  for (let i = 0; i < cardRolls; i++) {
    const pick = pool[i % pool.length];
    const amt =
      pick.rarity === 'epic' ? rng.int(1, 2) : pick.rarity === 'rare' ? rng.int(2, 4) : rng.int(3, 6);
    cards.push({ id: pick.id, amount: amt });
    nextCounts[pick.id] = (nextCounts[pick.id] ?? 0) + amt;
  }

  let unlockedDriverId: DriverId | undefined;
  const nextDrivers = progress.unlockedDrivers.slice();
  if (mode === 'driver_duel_1v1' && rank === 1) {
    const locked = DRIVERS.filter((d) => d.unlockViaDuel && !nextDrivers.includes(d.id));
    if (locked.length > 0) {
      unlockedDriverId = rng.pick(locked).id;
      nextDrivers.push(unlockedDriverId);
    }
  }

  let xpTotal = progress.teamXP + xp;
  let teamLevel = progress.teamLevel;
  while (xpTotal >= getXPForNextTeamLevel(teamLevel)) {
    xpTotal -= getXPForNextTeamLevel(teamLevel);
    teamLevel++;
  }

  const reward: ChestReward = {
    coins,
    gems,
    xp,
    trophies,
    cards,
    unlockedDriverId,
  };

  return {
    reward,
    progress: {
      ...progress,
      coins: progress.coins + coins,
      gems: progress.gems + gems,
      teamXP: xpTotal,
      teamLevel,
      trophies: progress.trophies + trophies,
      wins: progress.wins + (rank === 1 ? 1 : 0),
      duelWins: progress.duelWins + (mode === 'driver_duel_1v1' && rank === 1 ? 1 : 0),
      racesCompleted: progress.racesCompleted + 1,
      unlockedDrivers: nextDrivers,
      cardCounts: nextCounts,
      bestDriftScore: Math.max(progress.bestDriftScore, Math.round(driftScore)),
    },
  };
}
