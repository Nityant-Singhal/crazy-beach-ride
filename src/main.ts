// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import './style.css';
import { SoundEngine } from './audio/sound';
import { RaceScene } from './render/scene';
import { RaceSimulation, SIM_DT } from './sim/engine';
import {
  awardRaceChest,
  deserializeProgress,
  serializeProgress,
} from './sim/progression';
import type { GameModeType, KartInput, PlayerProgress, TrackId } from './sim/types';
import { GameHud } from './ui/hud';

const STORAGE_KEY = 'crazy-beach-ride-progress-v1';

function loadProgress(): PlayerProgress {
  try {
    return deserializeProgress(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return deserializeProgress(null);
  }
}

function saveProgress(p: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeProgress(p));
  } catch {
    // Ignore storage quota or private mode failures gracefully
  }
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

// Screen-space rival label layer sitting between canvas & HUD
const labelLayer = document.createElement('div');
labelLayer.id = 'label-layer';
document.getElementById('app')?.insertBefore(labelLayer, uiRoot);

let progress = loadProgress();
let activeMode: GameModeType = 'standard_race';
let activeTrack: TrackId = 'paradise_cove';
let rewardClaimed = false;

const sound = new SoundEngine(progress.muted);
const scene = new RaceScene(canvas, labelLayer);

// Input state (keyboard + touch merged cleanly)
const keys = new Set<string>();
let queuedFire0 = false;
let queuedFire1 = false;
let queuedAbility = false;
let queuedRespawn = false;
let touchSteer = 0;
let touchDrift = false;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

function createSim(trackId: TrackId, mode: GameModeType, isDemo: boolean): RaceSimulation {
  const sim = new RaceSimulation({
    mode,
    trackId,
    playerVehicleId: progress.selectedVehicleId,
    playerDriverId: progress.selectedDriverId,
    playerPaintHex: progress.selectedPaintHex,
    playerPaintFinish: progress.selectedPaintFinish,
    playerDecal: progress.selectedDecal,
    playerDeck: progress.deck,
    cardLevels: progress.cardLevels,
    seed: Math.floor(Math.random() * 0xffffffff),
    isDemo,
    playerName: 'You',
  });
  scene.loadTrackAndRace(sim.track, sim.spline, sim.getSnapshot());
  return sim;
}

let sim = createSim(activeTrack, 'standard_race', true);

const hud = new GameHud(uiRoot, progress, {
  onStartRace: (mode, trackId) => {
    sound.unlock();
    activeMode = mode;
    activeTrack = trackId;
    rewardClaimed = false;
    sim = createSim(trackId, mode, false);
    hud.setScreen('racing');
  },
  onTrackPreview: (trackId) => {
    activeTrack = trackId;
    if (sim.phase === 'title_demo') {
      sim = createSim(trackId, 'standard_race', true);
    }
  },
  onPauseToggle: () => {
    if (sim.phase === 'paused') {
      sim.setPaused(false);
      hud.setScreen('racing');
    } else if (sim.phase === 'racing' || sim.phase === 'countdown') {
      sim.setPaused(true);
      hud.setScreen('paused');
    }
  },
  onRestart: () => {
    sound.unlock();
    rewardClaimed = false;
    sim = createSim(activeTrack, activeMode, false);
    hud.setScreen('racing');
  },
  onReturnTitle: () => {
    rewardClaimed = false;
    sim = createSim(activeTrack, 'standard_race', true);
    hud.setScreen('title');
  },
  onMuteToggle: () => {
    sound.unlock();
    const nextMuted = !progress.muted;
    sound.setMuted(nextMuted);
    progress = { ...progress, muted: nextMuted };
    saveProgress(progress);
    hud.setProgress(progress);
  },
  onProgressChange: (next) => {
    progress = next;
    saveProgress(progress);
  },
  onFireSlot: (slot) => {
    sound.unlock();
    if (slot === 0) queuedFire0 = true;
    else queuedFire1 = true;
  },
  onAbility: () => {
    sound.unlock();
    queuedAbility = true;
  },
  onTouchSteer: (dir) => {
    sound.unlock();
    touchSteer = dir;
  },
  onTouchDrift: (active) => {
    sound.unlock();
    touchDrift = active;
  },
});

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
  ) {
    e.preventDefault();
  }
  sound.unlock();
  keys.add(code);

  if (code === 'KeyQ' || code === 'Digit1') queuedFire0 = true;
  if (code === 'KeyE' || code === 'Digit2') queuedFire1 = true;
  if (code === 'Space' || code === 'KeyF') queuedAbility = true;
  if (code === 'KeyR') queuedRespawn = true;
  if (code === 'KeyM') {
    const nextMuted = !progress.muted;
    sound.setMuted(nextMuted);
    progress = { ...progress, muted: nextMuted };
    saveProgress(progress);
    hud.setProgress(progress);
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (sim.phase === 'paused') {
      sim.setPaused(false);
      hud.setScreen('racing');
    } else if (sim.phase === 'racing' || sim.phase === 'countdown') {
      sim.setPaused(true);
      hud.setScreen('paused');
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  touchSteer = 0;
  touchDrift = false;
});

function buildPlayerInput(): KartInput {
  let throttle = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 1;
  if (isCoarsePointer && throttle === 0) throttle = 1; // Auto-accelerate on mobile touch!

  let steer = touchSteer;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
  steer = Math.max(-1, Math.min(1, steer));

  const drift =
    touchDrift || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyB');

  const input: KartInput = {
    throttle,
    steer,
    drift,
    fireSlot0: queuedFire0,
    fireSlot1: queuedFire1,
    activateAbility: queuedAbility,
    manualRespawn: queuedRespawn,
  };
  queuedFire0 = false;
  queuedFire1 = false;
  queuedAbility = false;
  queuedRespawn = false;
  return input;
}

// Fixed-timestep simulation loop with clamped delta (max 0.1s)
let lastTime = performance.now();
let accumulator = 0;

function loop(now: number): void {
  const frameDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  while (accumulator >= SIM_DT) {
    const input = sim.phase === 'racing' ? buildPlayerInput() : undefined;
    sim.step(SIM_DT, input);
    accumulator -= SIM_DT;

    const events = sim.drainVisualEvents();
    if (events.length > 0) {
      scene.processVisualEvents(events);
      sound.processVisualEvents(events);
    }
  }

  const snap = sim.getSnapshot();

  // Transition to Finished podium + Victory Chest rewards cleanly once
  if (snap.phase === 'finished' && !rewardClaimed && hud.getScreen() === 'racing') {
    rewardClaimed = true;
    const playerEntry = snap.standings.find((s) => s.isPlayer);
    const { progress: nextP, reward } = awardRaceChest(
      progress,
      snap.mode,
      snap.playerRank,
      playerEntry?.driftScore ?? 0,
      Math.floor(Date.now() % 0xffffffff)
    );
    progress = nextP;
    saveProgress(progress);
    hud.setProgress(progress);
    hud.setScreen('finished', reward);
  }

  // Update RPM-reactive audio engine
  const playerKart = snap.karts.find((k) => k.isPlayer);
  sound.updateEngine(
    playerKart?.speed ?? 0,
    Boolean(playerKart && (playerKart.boostTimer > 0 || playerKart.untouchableTimer > 0)),
    Boolean(playerKart?.drifting),
    snap.phase === 'racing'
  );

  // Render 3D scene & update live HUD
  scene.render(snap, frameDt);
  hud.updateLiveHud(snap, frameDt);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
