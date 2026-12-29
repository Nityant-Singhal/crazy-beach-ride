// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import type { DriverId, PowerupId } from '../sim/types';

/**
 * Crisp zero-dependency inline SVG icons for all 27 powerups, 8 drivers, and HUD actions.
 */
export function getPowerupIconSvg(id: PowerupId | DriverId): string {
  switch (id) {
    case 'firework':
    case 'rocket_barrage':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l4 7H8l4-7z" fill="currentColor" opacity="0.9"/><path d="M9 9v7h6V9M8 19l-2 3m6-3v3m4-3l2 3"/></svg>`;
    case 'freeze_ray':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`;
    case 'fireball':
    case 'blitz':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c2 4 6 6.2 6 11a6 6 0 11-12 0c0-2.8 1.8-5.2 3.2-6.8-.2 2 .8 3.2 2 3.5C11 6.8 11.4 4.2 12 2z"/></svg>`;
    case 'seeker_totem':
    case 'koa':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="6" y="4" width="12" height="16" rx="2"/><circle cx="9.5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="14.5" cy="9.5" r="1.2" fill="currentColor"/><path d="M8.5 14.5h7M12 2v2"/></svg>`;
    case 'dodgeball_fury':
    case 'salty':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8.5"/><path d="M4.5 9.5Q12 13 19.5 9.5M4.5 14.5Q12 11 19.5 14.5"/></svg>`;
    case 'chain_lightning':
    case 'volt_bot':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 11-12h-6l-1-8z"/></svg>`;
    case 'spring_glove':
    case 'lucha':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M5 10h9a3 3 0 013 3v2a4 4 0 01-4 4H8a3 3 0 01-3-3v-6z" fill="currentColor" opacity="0.3"/><path d="M10 10V7a2 2 0 114 0v3M5 13H2"/></svg>`;
    case 'night_bat':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 9c1.5-2 3-2 4 0 2-1.5 4.5-1.5 6 1-2.5 1-3.5 2.5-4 4.5-1.8-1-3-1-4 1-1-1-1.5-1.5-2-1.5s-1 .5-2 1.5c-1-2-2.2-2-4-1-.5-2-1.5-3.5-4-4.5 1.5-2.5 4-2.5 6-1 1-2 2.5-2 4 0z"/></svg>`;
    case 'big_bang':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="14" r="6.5" fill="currentColor" opacity="0.8"/><path d="M15.5 9.5L18 6m0-2l2 2m-4-1l1 3m4 0l-2 1"/></svg>`;
    case 'boost_juice':
    case 'rocket_boost':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 17l6-10 3 5 4-7 3 12H4z"/></svg>`;
    case 'warp_autopilot':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 014 14M4 12h16M12 4v16"/></svg>`;
    case 'police_pursuit':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 17h14l-1.5-7a5.5 5.5 0 00-11 0L5 17z" fill="currentColor" opacity="0.4"/><path d="M12 2v3M3 8l2 1m16-1l-2 1"/></svg>`;
    case 'angry_bull':
    case 'roxy':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 5c0 4 2 6 5 6h6c3 0 5-2 5-6"/><circle cx="12" cy="15" r="5" fill="currentColor" opacity="0.35"/><path d="M10 15h.1M14 15h.1"/></svg>`;
    case 'jump_spring':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m-4-6l4-4 4 4M7 16h10M7 19h10M7 22h10"/></svg>`;
    case 'oil_slick':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3s6.5 6.8 6.5 11.8a6.5 6.5 0 01-13 0C5.5 9.8 12 3 12 3z"/></svg>`;
    case 'spiked_jacks':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.5 6.5L21 9l-5 4.2L17.5 20 12 16.2 6.5 20 8 13.2 3 9l6.5-.5L12 2z"/></svg>`;
    case 'fake_bubble':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 114.2 1.8c-.9.7-1.7 1.2-1.7 2.2M12 17h.01"/></svg>`;
    case 'cluck_crate':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 11h16M9 6v14M15 6v14"/></svg>`;
    case 'donut_tires':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>`;
    case 'haze_of_confusion':
    case 'groove':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 12m-2 0a2 2 0 104 0 4 4 0 10-8 0 6 6 0 1012 0 8 8 0 10-16 0"/></svg>`;
    case 'jammer':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 12h.01M8.5 8.5a5 5 0 000 7m7-7a5 5 0 010 7M5 5a10 10 0 000 14m14-14a10 10 0 010 14"/></svg>`;
    case 'shield':
      return `<svg viewBox="0 0 24 24" fill="currentColor" opacity="0.92"><path d="M12 2l8 3.6v5.8c0 5-3.4 9.2-8 10.6-4.6-1.4-8-5.6-8-10.6V5.6L12 2z"/></svg>`;
    case 'cure':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z"/></svg>`;
    case 'untouchable':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 7.1-1.01L12 2z"/></svg>`;
    case 'power_vacuum':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M6 12V7a6 6 0 1112 0v5m-12 0h3v5H6zm9 0h3v5h-3z"/></svg>`;
    case 'bones':
      return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a7 7 0 00-7 7c0 2.6 1.4 4.8 3.5 6V19h7v-3A7 7 0 0019 10a7 7 0 00-7-7zm-2.5 8a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="7"/></svg>`;
  }
}

export const UI_ICONS = {
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a9.5 9.5 0 010 14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6m0-6l6 6"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 118 0v4"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" fill="#facc15" stroke="#92400e" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="900" fill="#78350f" stroke="none">$</text></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="#f59e0b" stroke="#78350f" stroke-width="1.6"><path d="M7 4h10v5a5 5 0 01-10 0V4zm-3 2h3v3H5a1 1 0 01-1-1V6zm13 0h3v2a1 1 0 01-1 1h-2V6zm-6 8h2v4h3v2H8v-2h3v-4z"/></svg>`,
};
