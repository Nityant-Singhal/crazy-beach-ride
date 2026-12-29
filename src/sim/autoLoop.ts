// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

export const AUTO_DURATION_MS = 25 * 60 * 1000;
const AUTO_WINDOW_MS = 2500;

export class SilentLoopController {
  private taps: number[] = [];
  private expiresAt = 0;

  constructor(private readonly storageKey: string) {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(storageKey) : null;
      const val = raw ? Number(raw) : 0;
      if (Number.isFinite(val) && val > Date.now()) {
        this.expiresAt = val;
      }
    } catch {
      // ignore storage errors
    }
  }

  get active(): boolean {
    return Date.now() < this.expiresAt;
  }

  registerKey(isO: boolean, isRepeat: boolean, nowMs = Date.now()): boolean {
    if (!isO || isRepeat) return false;
    this.taps = this.taps.filter((t) => nowMs - t <= AUTO_WINDOW_MS);
    this.taps.push(nowMs);
    if (this.taps.length >= 4) {
      this.taps = [];
      this.expiresAt = nowMs + AUTO_DURATION_MS;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(this.storageKey, String(this.expiresAt));
        }
      } catch {
        // ignore storage errors
      }
      return true;
    }
    return false;
  }

  tickExpiry(nowMs = Date.now()): boolean {
    if (this.expiresAt > 0 && nowMs >= this.expiresAt) {
      this.expiresAt = 0;
      this.taps = [];
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(this.storageKey);
        }
      } catch {
        // ignore storage errors
      }
      return true;
    }
    return false;
  }
}
