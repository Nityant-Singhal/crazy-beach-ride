// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import type {
  SplineControlPoint,
  SplineNode,
  SplineProjection,
  SurfaceType,
  Vec3,
} from './types';

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function catmullRomDeriv(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  return (
    0.5 *
    (-p0 +
      p2 +
      2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t +
      3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2)
  );
}

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) return { x: 0, y: 0, z: -1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * Closed-loop C¹ Catmull-Rom spline with dense baked lookup nodes,
 * cumulative arc lengths, surface/ramp/boost metadata, and fast projection.
 */
export class TrackSpline {
  readonly nodes: SplineNode[];
  readonly totalLength: number;
  readonly samplesPerSegment: number;
  readonly controlPoints: SplineControlPoint[];

  constructor(controlPoints: SplineControlPoint[], samplesPerSegment = 20) {
    this.controlPoints = controlPoints;
    this.samplesPerSegment = samplesPerSegment;
    const count = controlPoints.length;
    const rawNodes: SplineNode[] = [];
    let arcLen = 0;

    for (let seg = 0; seg < count; seg++) {
      const p0 = controlPoints[(seg - 1 + count) % count];
      const p1 = controlPoints[seg];
      const p2 = controlPoints[(seg + 1) % count];
      const p3 = controlPoints[(seg + 2) % count];

      for (let j = 0; j < samplesPerSegment; j++) {
        const t = j / samplesPerSegment;
        const x = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
        const y = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
        const z = catmullRom(p0.z, p1.z, p2.z, p3.z, t);

        const dx = catmullRomDeriv(p0.x, p1.x, p2.x, p3.x, t);
        const dy = catmullRomDeriv(p0.y, p1.y, p2.y, p3.y, t);
        const dz = catmullRomDeriv(p0.z, p1.z, p2.z, p3.z, t);

        const forward = normalizeVec3({ x: dx, y: dy, z: dz });
        const horizForward = normalizeVec3({ x: forward.x, y: 0, z: forward.z });
        // Right-handed +Y up: forward × (0,1,0) = (-fz, 0, fx)
        const right = normalizeVec3({ x: -horizForward.z, y: 0, z: horizForward.x });
        const up = normalizeVec3(crossVec3(right, forward));

        // Smooth width interpolation
        const width = p1.width + (p2.width - p1.width) * t;
        // Dominant surface & flags come from the segment start control point
        const activePt = t < 0.5 ? p1 : p2;
        const surface: SurfaceType = p1.surface;
        const isJumpRamp = Boolean(p1.isJumpRamp && t < 0.65);
        const boostPad = Boolean(p1.boostPad && t >= 0.15 && t <= 0.6);
        const isRespawnSafe =
          surface !== 'deep_water' && surface !== 'lava' && !isJumpRamp && !activePt.isJumpRamp;

        if (rawNodes.length > 0) {
          const prev = rawNodes[rawNodes.length - 1].pos;
          arcLen += Math.hypot(x - prev.x, y - prev.y, z - prev.z);
        }

        rawNodes.push({
          index: rawNodes.length,
          s: 0,
          arcLen,
          pos: { x, y, z },
          forward,
          right,
          up,
          width,
          surface,
          isJumpRamp,
          isRespawnSafe,
          boostPad,
          curvature: 0,
        });
      }
    }

    // Close loop arc length
    const last = rawNodes[rawNodes.length - 1].pos;
    const first = rawNodes[0].pos;
    this.totalLength = arcLen + Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);

    // Assign normalized s ∈ [0, 1) and signed horizontal curvature
    const n = rawNodes.length;
    for (let i = 0; i < n; i++) {
      const node = rawNodes[i];
      node.s = node.arcLen / this.totalLength;
      const prev = rawNodes[(i - 2 + n) % n];
      const next = rawNodes[(i + 2) % n];
      const angleA = Math.atan2(prev.forward.x, -prev.forward.z);
      const angleB = Math.atan2(next.forward.x, -next.forward.z);
      let dAngle = angleB - angleA;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      node.curvature = dAngle; // positive = turning right
    }

    this.nodes = rawNodes;
  }

  /** Interpolates a point, frame, and metadata at normalized arc parameter s (wraps cleanly). */
  sampleAtS(sInput: number): {
    s: number;
    pos: Vec3;
    forward: Vec3;
    right: Vec3;
    up: Vec3;
    width: number;
    surface: SurfaceType;
    isJumpRamp: boolean;
    boostPad: boolean;
    nodeIdx: number;
    curvature: number;
  } {
    let s = sInput % 1;
    if (s < 0) s += 1;
    const targetLen = s * this.totalLength;
    const n = this.nodes.length;

    // Binary search for node before targetLen
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.nodes[mid].arcLen <= targetLen) lo = mid;
      else hi = mid - 1;
    }

    const a = this.nodes[lo];
    const b = this.nodes[(lo + 1) % n];
    const segLen = lo === n - 1 ? this.totalLength - a.arcLen : b.arcLen - a.arcLen;
    const t = segLen > 1e-5 ? Math.max(0, Math.min(1, (targetLen - a.arcLen) / segLen)) : 0;

    return {
      s,
      pos: {
        x: a.pos.x + (b.pos.x - a.pos.x) * t,
        y: a.pos.y + (b.pos.y - a.pos.y) * t,
        z: a.pos.z + (b.pos.z - a.pos.z) * t,
      },
      forward: normalizeVec3({
        x: a.forward.x + (b.forward.x - a.forward.x) * t,
        y: a.forward.y + (b.forward.y - a.forward.y) * t,
        z: a.forward.z + (b.forward.z - a.forward.z) * t,
      }),
      right: normalizeVec3({
        x: a.right.x + (b.right.x - a.right.x) * t,
        y: a.right.y + (b.right.y - a.right.y) * t,
        z: a.right.z + (b.right.z - a.right.z) * t,
      }),
      up: normalizeVec3({
        x: a.up.x + (b.up.x - a.up.x) * t,
        y: a.up.y + (b.up.y - a.up.y) * t,
        z: a.up.z + (b.up.z - a.up.z) * t,
      }),
      width: a.width + (b.width - a.width) * t,
      surface: a.surface,
      isJumpRamp: a.isJumpRamp,
      boostPad: a.boostPad,
      nodeIdx: lo,
      curvature: a.curvature + (b.curvature - a.curvature) * t,
    };
  }

  /**
   * Projects world (x, z) onto the nearest point of the closed spline.
   * Uses a fast local range around hintIdx and falls back to full scan if far.
   */
  projectToSpline(x: number, z: number, hintIdx?: number): SplineProjection {
    const n = this.nodes.length;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined && hintIdx >= 0 && hintIdx < n) {
      const searchWindow = 28;
      for (let off = -searchWindow; off <= searchWindow; off++) {
        const idx = (hintIdx + off + n) % n;
        const p = this.nodes[idx].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    // Fallback to global search if no hint or too far from hint
    if (bestDistSq > 625) {
      bestDistSq = Infinity;
      for (let i = 0; i < n; i++) {
        const p = this.nodes[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    // Refine projection against the two adjacent segments
    let bestS = this.nodes[bestIdx].s;
    let bestPt = this.nodes[bestIdx].pos;
    let bestFwd = this.nodes[bestIdx].forward;
    let bestRight = this.nodes[bestIdx].right;
    let refinedDistSq = Infinity;

    const candidates = [(bestIdx - 1 + n) % n, bestIdx];
    for (const segStart of candidates) {
      const segEnd = (segStart + 1) % n;
      const a = this.nodes[segStart];
      const b = this.nodes[segEnd];
      const sx = b.pos.x - a.pos.x;
      const sz = b.pos.z - a.pos.z;
      const lenSq = sx * sx + sz * sz;
      const t =
        lenSq > 1e-6
          ? Math.max(0, Math.min(1, ((x - a.pos.x) * sx + (z - a.pos.z) * sz) / lenSq))
          : 0;
      const px = a.pos.x + sx * t;
      const py = a.pos.y + (b.pos.y - a.pos.y) * t;
      const pz = a.pos.z + sz * t;
      const dx = x - px;
      const dz = z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < refinedDistSq) {
        refinedDistSq = dSq;
        const segLen = segStart === n - 1 ? this.totalLength - a.arcLen : b.arcLen - a.arcLen;
        const sVal = (a.arcLen + segLen * t) / this.totalLength;
        bestS = sVal >= 1 ? sVal - 1 : sVal < 0 ? sVal + 1 : sVal;
        bestPt = { x: px, y: py, z: pz };
        bestFwd = normalizeVec3({
          x: a.forward.x + (b.forward.x - a.forward.x) * t,
          y: a.forward.y + (b.forward.y - a.forward.y) * t,
          z: a.forward.z + (b.forward.z - a.forward.z) * t,
        });
        bestRight = normalizeVec3({
          x: a.right.x + (b.right.x - a.right.x) * t,
          y: a.right.y + (b.right.y - a.right.y) * t,
          z: a.right.z + (b.right.z - a.right.z) * t,
        });
        bestIdx = t < 0.5 ? segStart : segEnd;
      }
    }

    const dx = x - bestPt.x;
    const dz = z - bestPt.z;
    const lateralOffset = dx * bestRight.x + dz * bestRight.z;

    return {
      s: bestS,
      worldPt: bestPt,
      forward: bestFwd,
      right: bestRight,
      nearestNodeIdx: bestIdx,
      lateralOffset,
      distance: Math.sqrt(refinedDistSq),
    };
  }

  /** Finds the nearest safe node behind or around a given node index for respawn. */
  findSafeRespawnNode(fromIdx: number): SplineNode {
    const n = this.nodes.length;
    for (let step = 0; step < n; step++) {
      const back = this.nodes[(fromIdx - step + n) % n];
      if (back.isRespawnSafe) return back;
    }
    return this.nodes[0];
  }
}
