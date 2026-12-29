// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import * as THREE from 'three';
import type { DecalId, PaintFinish, SurfaceType } from '../sim/types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural tileable surface texture with rich micro-grain (no external images!). */
export function createSurfaceTexture(surface: SurfaceType): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  if (surface === 'asphalt') {
    ctx.fillStyle = '#3b4252';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const b = 45 + Math.floor(Math.random() * 48);
      ctx.fillStyle = `rgb(${b},${b + 4},${b + 10})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Crisp dashed lane marking
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(123, 0, 10, 76);
    ctx.fillRect(123, 128, 10, 76);
  } else if (surface === 'sand') {
    ctx.fillStyle = '#f3d08b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(217,169,89,0.28)' : 'rgba(255,244,205,0.24)';
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const wy = y + Math.sin(x * 0.05) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.lineTo(256, y + 6);
      ctx.lineTo(0, y + 6);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(180,125,45,0.3)' : 'rgba(255,255,235,0.35)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
  } else if (surface === 'dirt') {
    ctx.fillStyle = '#b46f3d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2800; i++) {
      const r = 125 + Math.floor(Math.random() * 65);
      ctx.fillStyle = `rgba(${r},${Math.floor(r * 0.58)},${Math.floor(r * 0.31)},0.45)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  } else if (surface === 'mud') {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(65,38,18,0.55)' : 'rgba(115,74,42,0.45)';
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (surface === 'ice') {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      const sx = Math.random() * 256;
      const sy = Math.random() * 256;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 90, sy + (Math.random() - 0.5) * 90);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
  } else if (surface === 'deep_water') {
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = 'rgba(224,242,254,0.35)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * 256, Math.random() * 256, 32, 9, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (surface === 'lava') {
    ctx.fillStyle = '#3b2c2a';
    ctx.fillRect(0, 0, 256, 256);
    // Glowing lava edges flanking central obsidian bridge!
    const leftGrad = ctx.createLinearGradient(0, 0, 52, 0);
    leftGrad.addColorStop(0, '#ff8c1a');
    leftGrad.addColorStop(0.7, '#dc2626');
    leftGrad.addColorStop(1, '#3b2c2a');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 52, 256);

    const rightGrad = ctx.createLinearGradient(204, 0, 256, 0);
    rightGrad.addColorStop(0, '#3b2c2a');
    rightGrad.addColorStop(0.3, '#dc2626');
    rightGrad.addColorStop(1, '#ff8c1a');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(204, 0, 52, 256);

    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = 'rgba(20,14,14,0.45)';
      ctx.fillRect(52 + Math.random() * 152, Math.random() * 256, 3, 3);
    }
  } else {
    // Boost pad chevron base
    return createBoostChevronTexture();
  }

  return finalizeTexture(c, 1, 1);
}

/** Crisp checkered start/finish banner texture. */
export function createCheckeredTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size) + (y / size)) % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, size, size);
    }
  }
  return finalizeTexture(c, 2, 1);
}

/** Glowing neon cyan/gold boost chevron arrow texture. */
export function createBoostChevronTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#082f49';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 3; i++) {
    const yOff = i * 86 + 18;
    const grad = ctx.createLinearGradient(0, yOff, 0, yOff + 58);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(64, yOff);
    ctx.lineTo(118, yOff + 48);
    ctx.lineTo(100, yOff + 64);
    ctx.lineTo(64, yOff + 30);
    ctx.lineTo(28, yOff + 64);
    ctx.lineTo(10, yOff + 48);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c, 1, 1);
}

/** Glossy `?` emblem texture for spinning powerup bubbles. */
export function createBubbleMarkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#22d3ee');
  grad.addColorStop(0.5, '#a855f7');
  grad.addColorStop(1, '#fde047');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.font = 'bold 88px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('?', 64, 68);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', 64, 68);
  return finalizeTexture(c, 1, 1);
}

/**
 * Live dynamic vehicle livery texture generator combining
 * base paint swatch, metallic/matte/rainbow/chrome finish, and decals.
 */
export function createVehicleLiveryMaterial(
  baseHex: string,
  finish: PaintFinish,
  decal: DecalId
): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);

  if (finish === 'rainbow') {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.2, '#f97316');
    grad.addColorStop(0.4, '#facc15');
    grad.addColorStop(0.6, '#22c55e');
    grad.addColorStop(0.8, '#06b6d4');
    grad.addColorStop(1, '#a855f7');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = baseHex;
  }
  ctx.fillRect(0, 0, 256, 256);

  // Subtle shading stripe for arcade richness
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 0, 256, 36);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 220, 256, 36);

  if (decal === 'stripes') {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(96, 0, 26, 256);
    ctx.fillRect(134, 0, 26, 256);
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(90, 0, 6, 256);
    ctx.fillRect(160, 0, 6, 256);
  } else if (decal === 'tiger') {
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    for (let i = 0; i < 9; i++) {
      const y = i * 30;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(85, y + 18, 128, y + 4);
      ctx.lineTo(128, y + 16);
      ctx.quadraticCurveTo(75, y + 28, 0, y + 12);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(256, y + 12);
      ctx.quadraticCurveTo(170, y + 26, 128, y + 14);
      ctx.lineTo(128, y + 26);
      ctx.quadraticCurveTo(185, y + 36, 256, y + 24);
      ctx.closePath();
      ctx.fill();
    }
  } else if (decal === 'polka') {
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    for (let y = 24; y < 256; y += 52) {
      for (let x = 24; x < 256; x += 52) {
        const off = ((y / 52) % 2) * 26;
        ctx.beginPath();
        ctx.arc((x + off) % 256, y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (decal === 'skulls') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [cx, cy] of [
      [64, 68],
      [192, 68],
      [128, 180],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 14, cy + 12, 28, 16);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx - 9, cy - 2, 6, 0, Math.PI * 2);
      ctx.arc(cx + 9, cy - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 2, cy + 7, 4, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
    }
  }

  const map = finalizeTexture(c, 1, 1);
  const metalness = finish === 'chrome' ? 0.92 : finish === 'metallic' ? 0.58 : finish === 'rainbow' ? 0.5 : 0.08;
  const roughness = finish === 'chrome' ? 0.12 : finish === 'metallic' ? 0.28 : finish === 'rainbow' ? 0.2 : 0.82;

  return new THREE.MeshStandardMaterial({
    map,
    color: finish === 'chrome' ? '#ffffff' : '#ffffff',
    metalness,
    roughness,
  });
}

/** Smooth continuous surface ribbon texture lookup with blended vertex color tinting. */
export function createRoadGrainTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Warm sunny micro-grain so vertex color blending (beach sand, snow, lava, asphalt) shines!
  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const shade = 216 + Math.floor(Math.random() * 39);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
  // Soft tire-track lines & subtle crisp center dashes
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.fillRect(123, 0, 10, 88);
  ctx.fillRect(123, 136, 10, 88);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(46, 0, 26, 256);
  ctx.fillRect(184, 0, 26, 256);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(240, 0, 16, 256);
  return finalizeTexture(c, 1, 48);
}
