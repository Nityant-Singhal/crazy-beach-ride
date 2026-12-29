// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import {
  DECALS,
  DRIVERS,
  DRIVER_MAP,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  POWERUPS,
  POWERUP_MAP,
  TRACKS,
  VEHICLES,
  VEHICLE_MAP,
} from '../sim/catalog';
import {
  getCardsNeededForUpgrade,
  getCoinCostForUpgrade,
  getXPForNextTeamLevel,
  swapDeckSlot,
  unlockDriver,
  unlockVehicle,
  upgradeCard,
} from '../sim/progression';
import {
  COPYRIGHT_TEXT,
  DRIFT_TIER_TIMES,
  EQUIP_CHARGE_TIME,
  MAX_CARD_LEVEL,
  type ChestReward,
  type DecalId,
  type DriverId,
  type GameModeType,
  type PaintFinish,
  type PlayerProgress,
  type PowerupId,
  type RaceSnapshot,
  type TrackId,
} from '../sim/types';
import { getPowerupIconSvg, UI_ICONS } from './icons';

export type ScreenMode = 'title' | 'garage' | 'deck' | 'racing' | 'paused' | 'finished';

export interface HudCallbacks {
  onStartRace: (mode: GameModeType, trackId: TrackId) => void;
  onTrackPreview: (trackId: TrackId) => void;
  onPauseToggle: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onMuteToggle: () => void;
  onProgressChange: (next: PlayerProgress) => void;
  onFireSlot: (slot: 0 | 1) => void;
  onAbility: () => void;
  onTouchSteer: (dir: number) => void;
  onTouchDrift: (active: boolean) => void;
}

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export class GameHud {
  private root: HTMLElement;
  private cb: HudCallbacks;
  private screen: ScreenMode = 'title';
  private selectedMode: GameModeType = 'standard_race';
  private selectedTrack: TrackId = 'paradise_cove';
  private selectedDeckSlot = 0;
  private garageTab: 'vehicles' | 'drivers' = 'vehicles';
  private progress: PlayerProgress;
  private toastMsg = '';
  private toastTimer = 0;
  private latestReward: ChestReward | null = null;
  private lastFeedIds = '';

  // Cached live HUD elements for zero-thrash 60fps updates
  private hudRefs: {
    rankNum: HTMLElement;
    lapVal: HTMLElement;
    timeVal: HTMLElement;
    driftBox: HTMLElement;
    driftVal: HTMLElement;
    speedVal: HTMLElement;
    driftBarFill: HTMLElement;
    progressDots: HTMLElement[];
    slot0: HTMLElement;
    slot1: HTMLElement;
    abilityBtn: HTMLElement;
    feedList: HTMLElement;
    countdownEl: HTMLElement;
    dangerBanner: HTMLElement;
    wrongWayEl: HTMLElement;
    debuffRow: HTMLElement;
  } | null = null;

  constructor(root: HTMLElement, initialProgress: PlayerProgress, cb: HudCallbacks) {
    this.root = root;
    this.progress = initialProgress;
    this.cb = cb;
    this.renderStatic();
  }

  getScreen(): ScreenMode {
    return this.screen;
  }

  setProgress(p: PlayerProgress): void {
    this.progress = p;
    if (this.screen === 'title' || this.screen === 'garage' || this.screen === 'deck') {
      this.renderStatic();
    }
  }

  setScreen(mode: ScreenMode, reward?: ChestReward | null): void {
    this.screen = mode;
    if (reward !== undefined) this.latestReward = reward;
    this.hudRefs = null;
    this.renderStatic();
  }

  showToast(msg: string): void {
    this.toastMsg = msg;
    this.toastTimer = 2.4;
    const el = this.root.querySelector('.hud-toast') as HTMLElement | null;
    if (el) {
      el.textContent = msg;
      el.classList.add('visible');
    }
  }

  private renderStatic(): void {
    const muteIcon = this.progress.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;

    if (this.screen === 'title') {
      this.root.innerHTML = `
        <div class="screen-overlay title-screen">
          <div class="title-upper">
            <div class="title-topbar">
              <div class="currency-pills">
                <span class="pill pill-level">LV ${this.progress.teamLevel}</span>
                <span class="pill pill-coin">${UI_ICONS.coin} ${this.progress.coins}</span>
                <span class="pill pill-trophy">${UI_ICONS.trophy} ${this.progress.trophies}</span>
              </div>
              <button class="icon-btn" id="btn-mute" aria-label="Toggle audio">${muteIcon}</button>
            </div>
            <div class="title-hero-head">
              <div class="brand-badge">Built by Nityant Singhal</div>
              <h1 class="game-title">CRAZY <span>BEACH RIDE</span></h1>
            </div>
          </div>

          <div class="title-viewport-window" aria-hidden="true"></div>

          <div class="title-lower-dock">
            <div class="mode-pills" role="group" aria-label="Game Mode">
              <button class="mode-pill ${this.selectedMode === 'standard_race' ? 'active' : ''}" data-mode="standard_race">6-Car Race</button>
              <button class="mode-pill ${this.selectedMode === 'driver_duel_1v1' ? 'active' : ''}" data-mode="driver_duel_1v1">1v1 Duel</button>
              <button class="mode-pill ${this.selectedMode === 'daily_drift' ? 'active' : ''}" data-mode="daily_drift">Drift Trial</button>
            </div>

            <div class="track-strip">
              ${TRACKS.map(
                (t) => `
                <button class="track-card ${this.selectedTrack === t.id ? 'active' : ''}" data-track="${t.id}" style="--track-accent:${t.accentColor};--track-ambient:${t.ambientColor}">
                  <span class="track-dot"></span>
                  <strong>${t.name}</strong>
                  <small>${t.timeOfDay === 'aurora_night' ? 'Aurora Night' : t.timeOfDay === 'sunset' ? 'Sunset Lava' : t.timeOfDay === 'golden_mesa' ? 'Golden Canyon' : 'Tropical Beach'}</small>
                </button>
              `
              ).join('')}
            </div>

            <div class="title-actions">
              <button class="btn-secondary" id="btn-garage">GARAGE</button>
              <button class="btn-play" id="btn-play">PLAY</button>
              <button class="btn-secondary" id="btn-deck">DECK</button>
            </div>

            <footer class="title-footer">
              <span>${COPYRIGHT_TEXT}</span>
            </footer>
          </div>
          <div class="hud-toast"></div>
        </div>
      `;
      this.bindTitleEvents();
      return;
    }

    if (this.screen === 'garage') {
      const selVeh = VEHICLE_MAP[this.progress.selectedVehicleId] ?? VEHICLES[0];
      const selDriver = DRIVER_MAP[this.progress.selectedDriverId] ?? DRIVERS[0];
      this.root.innerHTML = `
        <div class="screen-overlay modal-backdrop">
          <div class="panel-modal garage-modal">
            <header class="panel-header">
              <h2>GARAGE &amp; DRIVERS</h2>
              <div class="currency-pills">
                <span class="pill pill-coin">${UI_ICONS.coin} ${this.progress.coins}</span>
                <span class="pill pill-trophy">${UI_ICONS.trophy} ${this.progress.trophies}</span>
                <button class="btn-secondary small" id="btn-close-modal">BACK</button>
              </div>
            </header>

            <div class="tab-row">
              <button class="tab-btn ${this.garageTab === 'vehicles' ? 'active' : ''}" data-tab="vehicles">VEHICLES (${this.progress.unlockedVehicles.length}/12)</button>
              <button class="tab-btn ${this.garageTab === 'drivers' ? 'active' : ''}" data-tab="drivers">DRIVERS (${this.progress.unlockedDrivers.length}/8)</button>
            </div>

            ${
              this.garageTab === 'vehicles'
                ? `
              <div class="garage-grid">
                <div class="catalog-list">
                  ${VEHICLES.map((v) => {
                    const unlocked = this.progress.unlockedVehicles.includes(v.id);
                    const selected = this.progress.selectedVehicleId === v.id;
                    return `
                      <button class="item-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-veh="${v.id}">
                        <div class="item-top">
                          <span class="arch-badge arch-${v.archetype}">${v.archetype}</span>
                          ${unlocked ? (selected ? '<span class="tag-eq">ACTIVE</span>' : '') : `<span class="tag-lock">${UI_ICONS.lock} ${v.coinCost}</span>`}
                        </div>
                        <strong>${v.name}</strong>
                        <div class="mini-bars">
                          <div title="Speed"><i style="width:${Math.min(100, ((v.stats.topSpeed - 30) / 16) * 100)}%"></i></div>
                          <div title="Accel"><i style="width:${Math.min(100, ((v.stats.acceleration - 18) / 12) * 100)}%"></i></div>
                          <div title="Handling"><i style="width:${Math.min(100, ((v.stats.handling - 0.7) / 0.45) * 100)}%"></i></div>
                          <div title="Mass"><i style="width:${Math.min(100, ((v.stats.strengthMass - 0.6) / 0.85) * 100)}%"></i></div>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
                <div class="customizer-pane">
                  <h3>${selVeh.name}</h3>
                  <p class="muted">${selVeh.description}</p>
                  <div class="stat-list">
                    <label>Top Speed <span>${Math.round(selVeh.stats.topSpeed * 3.6)} km/h</span></label>
                    <div class="stat-bar"><i style="width:${Math.min(100, ((selVeh.stats.topSpeed - 30) / 16) * 100)}%"></i></div>
                    <label>Acceleration</label>
                    <div class="stat-bar"><i style="width:${Math.min(100, ((selVeh.stats.acceleration - 18) / 12) * 100)}%"></i></div>
                    <label>Handling</label>
                    <div class="stat-bar"><i style="width:${Math.min(100, ((selVeh.stats.handling - 0.7) / 0.45) * 100)}%"></i></div>
                    <label>Strength / Mass</label>
                    <div class="stat-bar"><i style="width:${Math.min(100, ((selVeh.stats.strengthMass - 0.6) / 0.85) * 100)}%"></i></div>
                  </div>
                  <div class="cust-group">
                    <label>Paint Finish</label>
                    <div class="chip-row">
                      ${PAINT_FINISHES.map((f) => `<button class="chip ${this.progress.selectedPaintFinish === f.id ? 'active' : ''}" data-finish="${f.id}">${f.name}</button>`).join('')}
                    </div>
                  </div>
                  <div class="cust-group">
                    <label>Paint Color</label>
                    <div class="swatch-row">
                      ${PAINT_SWATCHES.map((s) => `<button class="swatch ${this.progress.selectedPaintHex === s.hex ? 'active' : ''}" data-hex="${s.hex}" style="background:${s.hex}" title="${s.name}"></button>`).join('')}
                    </div>
                  </div>
                  <div class="cust-group">
                    <label>Decal</label>
                    <div class="chip-row">
                      ${DECALS.map((d) => `<button class="chip ${this.progress.selectedDecal === d.id ? 'active' : ''}" data-decal="${d.id}">${d.name}</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>
            `
                : `
              <div class="drivers-grid">
                ${DRIVERS.map((d) => {
                  const unlocked = this.progress.unlockedDrivers.includes(d.id);
                  const selected = this.progress.selectedDriverId === d.id;
                  return `
                    <button class="driver-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-driver="${d.id}" style="--dcol:${d.color}">
                      <div class="driver-icon">${getPowerupIconSvg(d.id)}</div>
                      <strong>${d.name}</strong>
                      <span class="ability-name">${d.abilityName}</span>
                      <small>${d.abilityDesc}</small>
                      ${unlocked ? (selected ? '<span class="tag-eq">ACTIVE</span>' : '') : `<span class="tag-lock">${UI_ICONS.lock} ${d.coinCost} or Win 1v1</span>`}
                    </button>
                  `;
                }).join('')}
              </div>
              <p class="muted driver-note">Selected Driver: <strong>${selDriver.name}</strong> — Ability unlocks 5s after GO!</p>
            `
            }
            <footer class="modal-footer">${COPYRIGHT_TEXT}</footer>
          </div>
          <div class="hud-toast"></div>
        </div>
      `;
      this.bindGarageEvents();
      return;
    }

    if (this.screen === 'deck') {
      const xpNeed = getXPForNextTeamLevel(this.progress.teamLevel);
      this.root.innerHTML = `
        <div class="screen-overlay modal-backdrop">
          <div class="panel-modal deck-modal">
            <header class="panel-header">
              <h2>POWERUP DECK (${this.progress.deck.length}/8)</h2>
              <div class="currency-pills">
                <span class="pill pill-level">TEAM LV ${this.progress.teamLevel} (${this.progress.teamXP}/${xpNeed} XP)</span>
                <span class="pill pill-coin">${UI_ICONS.coin} ${this.progress.coins}</span>
                <button class="btn-secondary small" id="btn-close-modal">BACK</button>
              </div>
            </header>

            <p class="deck-hint">Tap an equipped slot below, then tap any card in your collection to swap it in.</p>
            <div class="equipped-deck">
              ${this.progress.deck
                .map((id, idx) => {
                  const def = POWERUP_MAP[id];
                  const lvl = this.progress.cardLevels[id] ?? 1;
                  return `
                    <button class="deck-slot rarity-${def.rarity} ${this.selectedDeckSlot === idx ? 'selected' : ''}" data-slot="${idx}">
                      <span class="card-lvl">Lv.${lvl}</span>
                      <div class="card-svg" style="color:${def.color}">${getPowerupIconSvg(id)}</div>
                      <strong>${def.name}</strong>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div class="collection-grid">
              ${POWERUPS.map((def) => {
                const lvl = this.progress.cardLevels[def.id] ?? 1;
                const count = this.progress.cardCounts[def.id] ?? 0;
                const need = getCardsNeededForUpgrade(lvl);
                const cost = getCoinCostForUpgrade(lvl);
                const canUp = lvl < MAX_CARD_LEVEL && count >= need && this.progress.coins >= cost;
                const equipped = this.progress.deck.includes(def.id);
                return `
                  <div class="coll-card rarity-${def.rarity} ${equipped ? 'in-deck' : ''}">
                    <button class="coll-main" data-pick-card="${def.id}">
                      <div class="coll-top">
                        <span class="rarity-tag">${def.rarity}</span>
                        <span class="card-lvl">Lv.${lvl}</span>
                      </div>
                      <div class="card-svg" style="color:${def.color}">${getPowerupIconSvg(def.id)}</div>
                      <strong>${def.name}</strong>
                      <small>${def.description}</small>
                    </button>
                    <button class="btn-upgrade ${canUp ? 'ready' : ''}" data-upgrade="${def.id}" ${canUp ? '' : 'disabled'}>
                      ${lvl >= MAX_CARD_LEVEL ? 'MAX' : `${count}/${need} • $${cost}`}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
            <footer class="modal-footer">${COPYRIGHT_TEXT}</footer>
          </div>
          <div class="hud-toast"></div>
        </div>
      `;
      this.bindDeckEvents();
      return;
    }

    if (this.screen === 'racing' || this.screen === 'paused') {
      this.root.innerHTML = `
        <div class="race-hud">
          <!-- Top Horizontal Race Progress Bar -->
          <div class="progress-bar-wrap">
            <div class="progress-track">
              <div class="progress-finish-flag"></div>
              <div class="progress-dots" id="progress-dots"></div>
            </div>
          </div>

          <!-- Top Left: Rank, Lap, Timer -->
          <div class="hud-top-left">
            <div class="rank-badge" id="hud-rank">1st</div>
            <div class="race-meta">
              <div class="lap-row">LAP <span id="hud-lap">1/3</span></div>
              <div class="time-row" id="hud-time">0:00.0</div>
              <div class="drift-score-box" id="hud-drift-box" style="display:none">DRIFT <span id="hud-drift-score">0</span></div>
            </div>
          </div>

          <!-- Top Right: Reverse Powerup Feed + Controls -->
          <div class="hud-top-right">
            <div class="top-btns">
              <button class="icon-btn small" id="btn-mute" aria-label="Toggle audio">${muteIcon}</button>
              <button class="icon-btn small" id="btn-pause" aria-label="Pause">${UI_ICONS.pause}</button>
            </div>
            <div class="feed-list" id="hud-feed"></div>
          </div>

          <!-- Center Countdown / Big Bang Danger / Wrong Way -->
          <div class="countdown-banner" id="hud-countdown"></div>
          <div class="danger-banner" id="hud-danger" style="display:none"></div>
          <div class="wrong-way-banner" id="hud-wrongway" style="display:none">WRONG WAY!</div>
          <div class="debuff-row" id="hud-debuffs"></div>

          <!-- Bottom Left: Speedometer, Drift Tier Bar, Key Strip, Corner Credit -->
          <div class="hud-bottom-left">
            <div class="speedo-box">
              <span class="speed-val" id="hud-speed">0</span>
              <span class="speed-unit">KM/H</span>
            </div>
            <div class="drift-bar"><i id="hud-drift-fill"></i></div>
            <div class="key-strip">WASD / Arrows Drive • Shift Drift • Q/E Powerups • Space Ability • R Respawn</div>
            <div class="corner-credit">Built by Nityant Singhal — © 2026 Nityant Singhal</div>
          </div>

          <!-- Bottom Right: 2 Circular Powerup Slots + Golden Ability Button -->
          <div class="hud-bottom-right">
            <button class="powerup-orb empty" id="slot-btn-0" aria-label="Powerup Slot 1">
              <span class="orb-key">Q</span>
              <div class="orb-content"></div>
            </button>
            <button class="powerup-orb empty" id="slot-btn-1" aria-label="Powerup Slot 2">
              <span class="orb-key">E</span>
              <div class="orb-content"></div>
            </button>
            <button class="ability-orb cooldown" id="ability-btn" aria-label="Driver Special Ability">
              <span class="orb-key">SPC</span>
              <div class="orb-content"></div>
            </button>
          </div>

          <!-- Mobile Touch Controls (auto-shown on coarse pointers) -->
          <div class="touch-controls">
            <button class="touch-btn" id="touch-left">◀</button>
            <button class="touch-btn" id="touch-right">▶</button>
            <button class="touch-btn touch-drift" id="touch-drift">DRIFT</button>
          </div>

          ${
            this.screen === 'paused'
              ? `
            <div class="pause-overlay">
              <div class="panel-modal pause-modal">
                <h2>PAUSED</h2>
                <div class="pause-actions">
                  <button class="btn-play" id="btn-resume">RESUME</button>
                  <button class="btn-secondary" id="btn-restart">RESTART</button>
                  <button class="btn-secondary" id="btn-home">MAIN MENU</button>
                </div>
                <footer class="modal-footer">${COPYRIGHT_TEXT}</footer>
              </div>
            </div>
          `
              : ''
          }
          <div class="hud-toast"></div>
        </div>
      `;

      const dotsWrap = this.root.querySelector('#progress-dots') as HTMLElement;
      const dots: HTMLElement[] = [];
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('span');
        d.className = 'prog-dot';
        d.style.display = 'none';
        dotsWrap.appendChild(d);
        dots.push(d);
      }

      this.hudRefs = {
        rankNum: this.root.querySelector('#hud-rank') as HTMLElement,
        lapVal: this.root.querySelector('#hud-lap') as HTMLElement,
        timeVal: this.root.querySelector('#hud-time') as HTMLElement,
        driftBox: this.root.querySelector('#hud-drift-box') as HTMLElement,
        driftVal: this.root.querySelector('#hud-drift-score') as HTMLElement,
        speedVal: this.root.querySelector('#hud-speed') as HTMLElement,
        driftBarFill: this.root.querySelector('#hud-drift-fill') as HTMLElement,
        progressDots: dots,
        slot0: this.root.querySelector('#slot-btn-0') as HTMLElement,
        slot1: this.root.querySelector('#slot-btn-1') as HTMLElement,
        abilityBtn: this.root.querySelector('#ability-btn') as HTMLElement,
        feedList: this.root.querySelector('#hud-feed') as HTMLElement,
        countdownEl: this.root.querySelector('#hud-countdown') as HTMLElement,
        dangerBanner: this.root.querySelector('#hud-danger') as HTMLElement,
        wrongWayEl: this.root.querySelector('#hud-wrongway') as HTMLElement,
        debuffRow: this.root.querySelector('#hud-debuffs') as HTMLElement,
      };
      this.bindRaceHudEvents();
      return;
    }

    // Finished / Podium Rewards Screen
    if (this.screen === 'finished') {
      const reward = this.latestReward;
      this.root.innerHTML = `
        <div class="screen-overlay modal-backdrop">
          <div class="panel-modal finish-modal">
            <h2 id="finish-headline">RACE COMPLETE!</h2>
            <div id="finish-standings" class="standings-table"></div>
            ${
              reward
                ? `
              <div class="chest-panel">
                <h3>VICTORY CHEST</h3>
                <div class="chest-rewards">
                  <span class="reward-pill">+${reward.coins} Coins</span>
                  <span class="reward-pill">+${reward.gems} Gems</span>
                  <span class="reward-pill">+${reward.xp} XP</span>
                  <span class="reward-pill">+${reward.trophies} Trophies</span>
                </div>
                <div class="chest-cards">
                  ${reward.cards
                    .map((c) => {
                      const def = POWERUP_MAP[c.id];
                      return `<span class="mini-card rarity-${def.rarity}">+${c.amount} ${def.name}</span>`;
                    })
                    .join('')}
                </div>
                ${
                  reward.unlockedDriverId
                    ? `<div class="unlock-callout">NEW DRIVER UNLOCKED: ${DRIVER_MAP[reward.unlockedDriverId].name}!</div>`
                    : ''
                }
              </div>
            `
                : ''
            }
            <div class="finish-actions">
              <button class="btn-play" id="btn-race-again">RACE AGAIN</button>
              <button class="btn-secondary" id="btn-open-garage">GARAGE / DECK</button>
              <button class="btn-secondary" id="btn-home">MAIN MENU</button>
            </div>
            <footer class="modal-footer">${COPYRIGHT_TEXT}</footer>
          </div>
        </div>
      `;
      this.root.querySelector('#btn-race-again')?.addEventListener('click', () => this.cb.onRestart());
      this.root.querySelector('#btn-open-garage')?.addEventListener('click', () => this.setScreen('garage'));
      this.root.querySelector('#btn-home')?.addEventListener('click', () => this.cb.onReturnTitle());
    }
  }

  updateLiveHud(snapshot: RaceSnapshot, dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        const el = this.root.querySelector('.hud-toast') as HTMLElement | null;
        if (el) el.classList.remove('visible');
        this.toastMsg = '';
      } else {
        void this.toastMsg;
      }
    }

    if (this.screen === 'finished') {
      const headline = this.root.querySelector('#finish-headline');
      const table = this.root.querySelector('#finish-standings');
      if (headline) {
        headline.textContent =
          snapshot.mode === 'daily_drift'
            ? `DRIFT SCORE: ${snapshot.standings[0]?.driftScore ?? 0}`
            : `${ordinal(snapshot.playerRank)} PLACE!`;
      }
      if (table) {
        table.innerHTML = snapshot.standings
          .map(
            (s) => `
            <div class="standing-row ${s.isPlayer ? 'is-player' : ''}">
              <span class="st-rank">${ordinal(s.rank)}</span>
              <span class="st-dot" style="background:${s.paintHex}"></span>
              <span class="st-name">${s.name}</span>
              <span class="st-time">${snapshot.mode === 'daily_drift' ? `${s.driftScore} pts` : formatTime(s.finishTime)}</span>
            </div>
          `
          )
          .join('');
      }
      return;
    }

    if (!this.hudRefs) return;
    const refs = this.hudRefs;
    const player = snapshot.karts.find((k) => k.isPlayer) ?? snapshot.karts[0];
    if (!player) return;

    refs.rankNum.textContent = ordinal(player.rank);
    refs.lapVal.textContent = `${Math.min(snapshot.laps, player.lap)}/${snapshot.laps}`;
    refs.timeVal.textContent = formatTime(snapshot.elapsedTime);

    if (snapshot.mode === 'daily_drift') {
      refs.driftBox.style.display = 'block';
      refs.driftVal.textContent = String(Math.round(player.driftScore + player.currentDriftPoints));
    } else {
      refs.driftBox.style.display = 'none';
    }

    refs.speedVal.textContent = String(Math.round(Math.max(0, player.speed) * 3.6));

    // Drift 3-tier progress fill
    const pct = Math.min(100, (player.driftCharge / DRIFT_TIER_TIMES[2]) * 100);
    refs.driftBarFill.style.width = `${player.drifting ? pct : 0}%`;
    refs.driftBarFill.style.background =
      player.driftTier === 3
        ? '#c084fc'
        : player.driftTier === 2
          ? '#fb923c'
          : player.driftTier === 1
            ? '#22d3ee'
            : '#fef08a';

    // Horizontal progress bar dots (0% -> 100%)
    for (let i = 0; i < refs.progressDots.length; i++) {
      const k = snapshot.karts[i];
      const dot = refs.progressDots[i];
      if (!k) {
        dot.style.display = 'none';
        continue;
      }
      const norm = Math.max(0, Math.min(1, k.raceProgress / snapshot.laps));
      dot.style.display = 'block';
      dot.style.left = `${(norm * 100).toFixed(2)}%`;
      dot.style.background = k.paintHex;
      dot.classList.toggle('is-player', k.isPlayer);
    }

    // Countdown overlay
    if (snapshot.phase === 'countdown') {
      refs.countdownEl.style.display = 'flex';
      refs.countdownEl.textContent = snapshot.countdownStep > 0 ? String(snapshot.countdownStep) : 'GO!';
    } else if (snapshot.phase === 'racing' && snapshot.elapsedTime < 0.75) {
      refs.countdownEl.style.display = 'flex';
      refs.countdownEl.textContent = 'GO!';
    } else {
      refs.countdownEl.style.display = 'none';
    }

    // Big Bang danger flash & Wrong way warning
    if (player.bigBangTimer > 0) {
      refs.dangerBanner.style.display = 'block';
      refs.dangerBanner.textContent = `BIG BANG! ${player.bigBangTimer.toFixed(1)}s — USE CURE / SHIELD!`;
    } else {
      refs.dangerBanner.style.display = 'none';
    }
    refs.wrongWayEl.style.display = player.wrongWay ? 'block' : 'none';

    // Active debuff micro-badges
    const badges: string[] = [];
    if (player.frozenTimer > 0) badges.push('FROZEN');
    if (player.confusedTimer > 0) badges.push('CONFUSED!');
    if (player.jammerTimer > 0) badges.push('JAMMED!');
    if (player.donutTimer > 0) badges.push('DONUT TIRES');
    if (player.discoTimer > 0) badges.push('DISCO!');
    if (player.shieldCharges > 0) badges.push(`SHIELD x${player.shieldCharges}`);
    refs.debuffRow.innerHTML = badges.map((b) => `<span class="debuff-pill">${b}</span>`).join('');

    // Circular Powerup Slots with rarity border & radial sweep
    this.syncSlotButton(refs.slot0, player.slots[0], 'Q', player.jammerTimer > 0);
    this.syncSlotButton(refs.slot1, player.slots[1], 'E', player.jammerTimer > 0);

    // Golden Driver Special Ability button
    const ab = refs.abilityBtn;
    const dDef = DRIVER_MAP[player.driverId];
    ab.classList.remove('ready', 'cooldown', 'used');
    const abContent = ab.querySelector('.orb-content') as HTMLElement;
    if (player.abilityUsed) {
      ab.classList.add('used');
      abContent.innerHTML = `<span class="orb-label">USED</span>`;
    } else if (player.abilityCooldown > 0) {
      ab.classList.add('cooldown');
      const deg = ((5 - player.abilityCooldown) / 5) * 360;
      ab.style.background = `conic-gradient(#f59e0b ${deg}deg, rgba(15,23,42,0.82) ${deg}deg)`;
      abContent.innerHTML = `<span class="orb-cd">${Math.ceil(player.abilityCooldown)}</span>`;
    } else {
      ab.classList.add('ready');
      ab.style.background = '';
      abContent.innerHTML = `<div class="orb-svg">${getPowerupIconSvg(player.driverId)}</div><span class="orb-sub">${dDef.abilityName.split(' ')[0]}</span>`;
    }

    // Reverse-direction Powerup Event Feed
    const feedSig = snapshot.eventFeed.map((f) => f.id).join(',');
    if (feedSig !== this.lastFeedIds) {
      this.lastFeedIds = feedSig;
      refs.feedList.innerHTML = snapshot.eventFeed
        .slice(0, 4)
        .map((f) => {
          const icon = `<span class="feed-svg">${getPowerupIconSvg(f.powerupId)}</span>`;
          if (f.isPlayerHit) {
            return `<div class="feed-item hit">${icon}<span class="arrow">←</span><strong style="color:${f.attackerColor}">${f.attackerName}</strong></div>`;
          }
          return `<div class="feed-item ${f.isPlayerFire ? 'fire' : ''}"><strong style="color:${f.attackerColor}">${f.attackerName}</strong><span class="arrow">→</span>${icon}<span class="feed-target">${f.targetName}</span></div>`;
        })
        .join('');
    }
  }

  private syncSlotButton(
    el: HTMLElement,
    slot: RaceSnapshot['karts'][0]['slots'][0],
    hotkey: string,
    jammed: boolean
  ): void {
    const content = el.querySelector('.orb-content') as HTMLElement;
    el.className = 'powerup-orb';
    if (jammed) el.classList.add('jammed');
    if (!slot.id) {
      el.classList.add('empty');
      el.style.background = '';
      content.innerHTML = `<span class="orb-label">${jammed ? 'JAM' : '—'}</span>`;
      return;
    }
    const def = POWERUP_MAP[slot.id];
    el.classList.add(`rarity-${def.rarity}`);
    if (!slot.ready) {
      const frac = 1 - slot.chargeRemaining / EQUIP_CHARGE_TIME;
      const deg = Math.max(0, Math.min(360, frac * 360));
      el.style.background = `conic-gradient(${def.color} ${deg}deg, rgba(15,23,42,0.85) ${deg}deg)`;
      el.classList.add('charging');
    } else {
      el.style.background = '';
      el.classList.add('ready');
    }
    el.querySelector('.orb-key')!.textContent = hotkey;
    content.innerHTML = `<div class="orb-svg" style="color:${def.color}">${getPowerupIconSvg(slot.id)}</div><span class="orb-sub">Lv.${slot.level}</span>`;
  }

  private bindTitleEvents(): void {
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onMuteToggle());
    this.root.querySelector('#btn-play')?.addEventListener('click', () =>
      this.cb.onStartRace(this.selectedMode, this.selectedTrack)
    );
    this.root.querySelector('#btn-garage')?.addEventListener('click', () => this.setScreen('garage'));
    this.root.querySelector('#btn-deck')?.addEventListener('click', () => this.setScreen('deck'));

    this.root.querySelectorAll('[data-mode]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.selectedMode = btn.getAttribute('data-mode') as GameModeType;
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-track]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.selectedTrack = btn.getAttribute('data-track') as TrackId;
        this.cb.onTrackPreview(this.selectedTrack);
        this.renderStatic();
      })
    );
  }

  private bindGarageEvents(): void {
    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.setScreen('title'));
    this.root.querySelectorAll('[data-tab]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.garageTab = btn.getAttribute('data-tab') as 'vehicles' | 'drivers';
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-veh]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-veh')!;
        const res = unlockVehicle(this.progress, id);
        if (res.ok) {
          this.progress = res.progress;
          this.cb.onProgressChange(this.progress);
          this.renderStatic();
        } else {
          this.showToast(res.reason ?? 'Locked');
        }
      })
    );
    this.root.querySelectorAll('[data-driver]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-driver') as DriverId;
        const res = unlockDriver(this.progress, id);
        if (res.ok) {
          this.progress = res.progress;
          this.cb.onProgressChange(this.progress);
          this.renderStatic();
        } else {
          this.showToast(res.reason ?? 'Locked');
        }
      })
    );
    this.root.querySelectorAll('[data-finish]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.progress = {
          ...this.progress,
          selectedPaintFinish: btn.getAttribute('data-finish') as PaintFinish,
        };
        this.cb.onProgressChange(this.progress);
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-hex]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.progress = { ...this.progress, selectedPaintHex: btn.getAttribute('data-hex')! };
        this.cb.onProgressChange(this.progress);
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-decal]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.progress = { ...this.progress, selectedDecal: btn.getAttribute('data-decal') as DecalId };
        this.cb.onProgressChange(this.progress);
        this.renderStatic();
      })
    );
  }

  private bindDeckEvents(): void {
    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.setScreen('title'));
    this.root.querySelectorAll('[data-slot]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.selectedDeckSlot = Number(btn.getAttribute('data-slot'));
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-pick-card]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pick-card') as PowerupId;
        this.progress = swapDeckSlot(this.progress, this.selectedDeckSlot, id);
        this.cb.onProgressChange(this.progress);
        this.renderStatic();
      })
    );
    this.root.querySelectorAll('[data-upgrade]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-upgrade') as PowerupId;
        const res = upgradeCard(this.progress, id);
        if (res.ok) {
          this.progress = res.progress;
          this.cb.onProgressChange(this.progress);
          this.renderStatic();
        } else {
          this.showToast(res.reason ?? 'Cannot upgrade');
        }
      })
    );
  }

  private bindRaceHudEvents(): void {
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onMuteToggle());
    this.root.querySelector('#btn-pause')?.addEventListener('click', () => this.cb.onPauseToggle());
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onPauseToggle());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('#btn-home')?.addEventListener('click', () => this.cb.onReturnTitle());

    this.root.querySelector('#slot-btn-0')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onFireSlot(0);
    });
    this.root.querySelector('#slot-btn-1')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onFireSlot(1);
    });
    this.root.querySelector('#ability-btn')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onAbility();
    });

    const left = this.root.querySelector('#touch-left');
    const right = this.root.querySelector('#touch-right');
    const drift = this.root.querySelector('#touch-drift');
    left?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchSteer(-1);
    });
    left?.addEventListener('pointerup', () => this.cb.onTouchSteer(0));
    left?.addEventListener('pointercancel', () => this.cb.onTouchSteer(0));
    right?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchSteer(1);
    });
    right?.addEventListener('pointerup', () => this.cb.onTouchSteer(0));
    right?.addEventListener('pointercancel', () => this.cb.onTouchSteer(0));
    drift?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchDrift(true);
    });
    drift?.addEventListener('pointerup', () => this.cb.onTouchDrift(false));
    drift?.addEventListener('pointercancel', () => this.cb.onTouchDrift(false));
  }
}
