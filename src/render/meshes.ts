// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import * as THREE from 'three';
import { DRIVER_MAP } from '../sim/catalog';
import { TrackSpline } from '../sim/spline';
import type {
  DecalId,
  DriverId,
  HazardKind,
  PaintFinish,
  ProjectileKind,
  PropKind,
  SurfaceType,
  TrackDef,
  VehicleArchetype,
} from '../sim/types';
import {
  createBoostChevronTexture,
  createCheckeredTexture,
  createRoadGrainTexture,
  createVehicleLiveryMaterial,
} from './textures';

function surfaceColor(surface: SurfaceType, sideT: number, trackId: string): THREE.Color {
  // sideT in [-1..1] allows glowing lava shoulders framing dark obsidian bridge!
  if (surface === 'lava') {
    if (Math.abs(sideT) > 0.58) return new THREE.Color('#ff5a00');
    return new THREE.Color('#443532');
  }
  if (trackId === 'paradise_cove') {
    // Sun-warmed tropical coastal road instead of dark grey!
    switch (surface) {
      case 'asphalt':
        return new THREE.Color('#e9cfa0');
      case 'sand':
        return new THREE.Color('#f7da92');
      case 'dirt':
        return new THREE.Color('#d29356');
      case 'deep_water':
        return new THREE.Color('#14b8e8');
      case 'boost_pad':
        return new THREE.Color('#0284c7');
      default:
        return new THREE.Color('#f3d28e');
    }
  }
  switch (surface) {
    case 'asphalt':
      return new THREE.Color('#5a6577');
    case 'sand':
      return new THREE.Color('#f4ce82');
    case 'dirt':
      return new THREE.Color('#c27841');
    case 'mud':
      return new THREE.Color('#6b4226');
    case 'ice':
      return new THREE.Color('#c7ebff');
    case 'deep_water':
      return new THREE.Color('#0ea5e9');
    case 'boost_pad':
      return new THREE.Color('#0284c7');
  }
}

export interface TrackMeshes {
  group: THREE.Group;
  boostTextures: THREE.CanvasTexture[];
  startFinishBanner: THREE.Mesh;
}

/**
 * Builds the continuous closed-loop Catmull-Rom track ribbon mesh
 * (zero overlapping box slabs!), grounded embankment skirt, alternating outer curbs,
 * checkered start/finish gantry arch, jump ramps, and glowing chevron boost pads.
 */
export function buildTrackMeshes(track: TrackDef, spline: TrackSpline): TrackMeshes {
  const group = new THREE.Group();
  const nodes = spline.nodes;
  const n = nodes.length;
  const cols = 6; // cross-track subdivisions for smooth lava bank & camber coloring

  // 1. Main Continuous Track Ribbon
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const node = nodes[i % n];
    const vCoord = i / 20;
    const halfW = node.width * 0.5;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const sideT = u * 2 - 1; // -1 left .. +1 right
      const px = node.pos.x + node.right.x * (sideT * halfW);
      const pz = node.pos.z + node.right.z * (sideT * halfW);
      const rampLift = node.isJumpRamp ? 0.65 * (1 - Math.abs(sideT) * 0.15) : 0;
      const waterDip = node.surface === 'deep_water' ? -0.22 : 0;
      positions.push(px, node.pos.y + rampLift + waterDip, pz);
      uvs.push(u, vCoord);
      const col = surfaceColor(node.surface, sideT, track.id);
      colors.push(col.r, col.g, col.b);
    }
  }

  const stride = cols + 1;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < cols; c++) {
      const a = i * stride + c;
      const b = a + 1;
      const d = (i + 1) * stride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  const roadTex = createRoadGrainTexture();
  roadTex.repeat.set(1, 2);
  const roadMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: roadTex,
    roughness: track.id === 'glacier_bay' ? 0.28 : 0.78,
    metalness: track.id === 'glacier_bay' ? 0.22 : 0.05,
    side: THREE.DoubleSide,
  });

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 2. Wide Lush Multi-Ring Terrain Shoulder Ribbon (golden beach sand / volcanic basalt / snowbanks / canyon rock)
  const skirtPos: number[] = [];
  const skirtCols: number[] = [];
  const skirtIdx: number[] = [];
  const shoulderTop =
    track.id === 'tiki_volcano'
      ? new THREE.Color('#52362a')
      : track.id === 'glacier_bay'
        ? new THREE.Color('#edf7ff')
        : track.id === 'red_mesa'
          ? new THREE.Color('#c86d28')
          : new THREE.Color('#f7d894');
  const shoulderMid =
    track.id === 'tiki_volcano'
      ? new THREE.Color('#3b241d')
      : track.id === 'glacier_bay'
        ? new THREE.Color('#bae6fd')
        : track.id === 'red_mesa'
          ? new THREE.Color('#9a4718')
          : new THREE.Color('#ebd08c');
  const shoulderShore =
    track.id === 'tiki_volcano'
      ? new THREE.Color('#23120e')
      : track.id === 'glacier_bay'
        ? new THREE.Color('#7dd3fc')
        : track.id === 'red_mesa'
          ? new THREE.Color('#78350f')
          : new THREE.Color('#c8e4d8');

  const ringCount = 4; // 0: road edge, 1: flat lush terrace, 2: rolling dune/slope, 3: shoreline, 4: underwater shoal
  for (const side of [-1, 1]) {
    const baseV = skirtPos.length / 3;
    for (let i = 0; i <= n; i++) {
      const node = nodes[i % n];
      const hw = node.width * 0.5;
      const dune = Math.sin(i * 0.22 + side * 1.4) * 0.55 + Math.cos(i * 0.11) * 0.35;
      const isLagoon = node.surface === 'deep_water' || node.surface === 'lava';
      const offsets = isLagoon
        ? [
            { d: hw + 0.4, y: node.pos.y - 0.12, c: shoulderTop },
            { d: hw + 5.5, y: track.waterLevel + 0.25, c: shoulderMid },
            { d: hw + 11.5, y: track.waterLevel - 0.65, c: shoulderShore },
            { d: hw + 18.0, y: track.waterLevel - 2.2, c: shoulderShore },
            { d: hw + 24.0, y: track.waterLevel - 3.6, c: shoulderShore },
          ]
        : [
            { d: hw + 0.4, y: node.pos.y - 0.08, c: shoulderTop },
            { d: hw + 10.5, y: node.pos.y - 0.02 + Math.max(-0.2, dune * 0.5), c: shoulderTop },
            { d: hw + 21.5, y: Math.max(track.waterLevel + 0.45, node.pos.y * 0.45 + dune * 0.4), c: shoulderMid },
            { d: hw + 33.0, y: track.waterLevel - 0.25, c: shoulderShore },
            { d: hw + 44.0, y: track.waterLevel - 2.8, c: shoulderShore },
          ];
      for (const o of offsets) {
        skirtPos.push(
          node.pos.x + node.right.x * side * o.d,
          o.y,
          node.pos.z + node.right.z * side * o.d
        );
        skirtCols.push(o.c.r, o.c.g, o.c.b);
      }
    }
    const strideR = ringCount + 1;
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < ringCount; r++) {
        const a = baseV + i * strideR + r;
        const b = a + 1;
        const c = a + strideR;
        const d = c + 1;
        if (side === 1) skirtIdx.push(a, c, b, b, c, d);
        else skirtIdx.push(a, b, c, b, d, c);
      }
    }
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(skirtCols, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(
    skirtGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide })
  );
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  // Decorative coastal boulders, tiki torches & extra lush palms scattered along the wide shoulder terrace!
  const decoGroup = buildShoulderDecorations(track, spline);
  group.add(decoGroup);

  // 3. Raised Alternating Curbs strictly on outer edges (left & right!)
  const curbPos: number[] = [];
  const curbColors: number[] = [];
  const curbIdx: number[] = [];
  const curbA =
    track.id === 'glacier_bay'
      ? new THREE.Color('#0284c7')
      : track.id === 'red_mesa'
        ? new THREE.Color('#facc15')
        : track.id === 'paradise_cove'
          ? new THREE.Color('#f43f5e')
          : new THREE.Color('#ef4444');
  const curbB =
    track.id === 'paradise_cove'
      ? new THREE.Color('#fffbeb')
      : new THREE.Color('#f8fafc');

  for (const side of [-1, 1]) {
    const startV = curbPos.length / 3;
    for (let i = 0; i <= n; i++) {
      const node = nodes[i % n];
      const hw = node.width * 0.5;
      const ix = node.pos.x + node.right.x * side * (hw - 0.15);
      const iz = node.pos.z + node.right.z * side * (hw - 0.15);
      const ox = node.pos.x + node.right.x * side * (hw + 1.15);
      const oz = node.pos.z + node.right.z * side * (hw + 1.15);
      const lift = node.isJumpRamp ? 0.8 : 0.28;
      const col = Math.floor(i / 2) % 2 === 0 ? curbA : curbB;

      curbPos.push(ix, node.pos.y + lift, iz);
      curbColors.push(col.r, col.g, col.b);
      curbPos.push(ox, node.pos.y + 0.08, oz);
      curbColors.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < n; i++) {
      const a = startV + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (side === 1) curbIdx.push(a, c, b, b, c, d);
      else curbIdx.push(a, b, c, b, d, c);
    }
  }
  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(
    curbGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })
  );
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // 4. Glowing Chevron Boost Pads along flagged segments
  const boostTex = createBoostChevronTexture();
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: new THREE.Color('#22d3ee'),
    emissiveMap: boostTex,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const boostTextures = [boostTex];
  let i = 0;
  while (i < n) {
    if (nodes[i].boostPad) {
      const midIdx = (i + 3) % n;
      const node = nodes[midIdx];
      const padGeo = new THREE.PlaneGeometry(7.2, 13.5);
      const pad = new THREE.Mesh(padGeo, boostMat);
      pad.position.set(node.pos.x, node.pos.y + 0.14, node.pos.z);
      pad.rotation.order = 'YXZ';
      pad.rotation.y = -Math.atan2(node.forward.x, -node.forward.z);
      pad.rotation.x = -Math.PI / 2;
      group.add(pad);
      i += 12;
    } else {
      i++;
    }
  }

  // 5. Start/Finish Checkered Line & Gantry Arch
  const startNode = nodes[0];
  const checkerTex = createCheckeredTexture();
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(startNode.width - 0.5, 4.2),
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  startLine.position.set(startNode.pos.x, startNode.pos.y + 0.12, startNode.pos.z);
  startLine.rotation.order = 'YXZ';
  startLine.rotation.y = -Math.atan2(startNode.forward.x, -startNode.forward.z);
  startLine.rotation.x = -Math.PI / 2;
  group.add(startLine);

  const gantry = new THREE.Group();
  gantry.position.set(startNode.pos.x, startNode.pos.y, startNode.pos.z);
  gantry.rotation.y = -Math.atan2(startNode.forward.x, -startNode.forward.z);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: track.accentColor,
    metalness: 0.35,
    roughness: 0.35,
  });
  const halfSpan = startNode.width * 0.5 + 1.8;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 11.5, 10), pillarMat);
    pillar.position.set(side * halfSpan, 5.75, 0);
    pillar.castShadow = true;
    gantry.add(pillar);

    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 1.4 })
    );
    lantern.position.set(side * halfSpan, 11.8, 0);
    gantry.add(lantern);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(halfSpan * 2 + 1.2, 2.5, 1.2),
    new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.35 })
  );
  banner.position.set(0, 10.6, 0);
  banner.castShadow = true;
  gantry.add(banner);
  group.add(gantry);

  // 6. Distant Scenic Horizon Landmarks (strict spline-clearance checked!)
  const landmarkGroup = buildHorizonLandmarks(track, spline);
  group.add(landmarkGroup);

  return { group, boostTextures, startFinishBanner: banner };
}

function buildShoulderDecorations(track: TrackDef, spline: TrackSpline): THREE.Group {
  const g = new THREE.Group();
  const n = spline.nodes.length;
  const rockColor =
    track.id === 'tiki_volcano'
      ? '#44403c'
      : track.id === 'glacier_bay'
        ? '#e0f2fe'
        : track.id === 'red_mesa'
          ? '#a1481d'
          : '#a89f91';
  const rockMat = new THREE.MeshStandardMaterial({ color: rockColor, roughness: 0.88 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });

  for (let i = 0; i < n; i += 6) {
    const node = spline.nodes[i];
    if (node.surface === 'deep_water' || node.surface === 'lava') continue;
    for (const side of [-1, 1]) {
      // Pseudo-random deterministic scatter along wide sand/snow/rock shoulders
      const hash = Math.sin(i * 12.9898 + side * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const dist = node.width * 0.5 + 8.5 + frac * 11.5;
      const px = node.pos.x + node.right.x * side * dist;
      const pz = node.pos.z + node.right.z * side * dist;
      const proj = spline.projectToSpline(px, pz);
      if (proj.distance < node.width * 0.5 + 4.5) continue;

      if (frac > 0.68) {
        // Coastal boulder cluster
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.4 + (frac - 0.68) * 5.0, 0),
          rockMat
        );
        rock.scale.set(1.25, 0.72, 1.0);
        rock.position.set(px, node.pos.y - 0.15, pz);
        rock.rotation.set(frac * 2, frac * 5, 0.2);
        rock.castShadow = true;
        rock.receiveShadow = true;
        g.add(rock);
      } else if (frac < 0.22 && (track.id === 'paradise_cove' || track.id === 'tiki_volcano')) {
        // Warm glowing Tiki torch right off the curb
        const tx = node.pos.x + node.right.x * side * (node.width * 0.5 + 3.2);
        const tz = node.pos.z + node.right.z * side * (node.width * 0.5 + 3.2);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 3.6, 6), poleMat);
        pole.position.set(tx, node.pos.y + 1.8, tz);
        pole.castShadow = true;
        g.add(pole);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), flameMat);
        flame.position.set(tx, node.pos.y + 3.85, tz);
        g.add(flame);
      } else if (track.id === 'paradise_cove' && frac >= 0.22 && frac < 0.45) {
        // Extra lush palm grove cluster filling out beach horizon
        const extraPalm = buildPropMesh('palm', 0.9 + frac * 0.65);
        extraPalm.position.set(px, node.pos.y - 0.1, pz);
        extraPalm.rotation.y = frac * Math.PI * 2;
        g.add(extraPalm);
      }
    }
  }
  return g;
}

function findClearLandmarkPos(
  spline: TrackSpline,
  center: THREE.Vector3,
  x: number,
  z: number,
  radius: number,
  pad = 22
): [number, number] {
  let px = x;
  let pz = z;
  const dx = x - center.x;
  const dz = z - center.z;
  const dLen = Math.max(1, Math.hypot(dx, dz));
  const ux = dx / dLen;
  const uz = dz / dLen;

  for (let tries = 0; tries < 14; tries++) {
    let minMargin = Infinity;
    for (let i = 0; i < spline.nodes.length; i += 2) {
      const node = spline.nodes[i];
      const dist = Math.hypot(px - node.pos.x, pz - node.pos.z);
      const margin = dist - (node.width * 0.5 + radius + pad);
      if (margin < minMargin) minMargin = margin;
    }
    if (minMargin >= 0) return [px, pz];
    px += ux * 28;
    pz += uz * 28;
  }
  return [px, pz];
}

function buildHorizonLandmarks(track: TrackDef, spline: TrackSpline): THREE.Group {
  const g = new THREE.Group();
  const center = new THREE.Vector3(85, track.waterLevel, -5);

  if (track.id === 'tiki_volcano') {
    const botR = 88;
    const topR = 24;
    const h = 96;
    const [vx, vz] = findClearLandmarkPos(spline, center, center.x + 215, center.z - 195, botR, 28);

    const coneMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.94 });
    // Truncated crater cone (flat top, zero sharp spike!)
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, h, 16), coneMat);
    cone.position.set(vx, track.waterLevel + h * 0.44, vz);
    g.add(cone);

    // Jagged rocky crater rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(topR - 1, 5.2, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.96 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(vx, track.waterLevel + h * 0.94, vz);
    g.add(rim);

    // Glowing molten crater lava pool inside the rim
    const magmaTop = new THREE.Mesh(
      new THREE.CylinderGeometry(topR - 3, topR - 4, 2.5, 16),
      new THREE.MeshBasicMaterial({ color: '#ff5a00' })
    );
    magmaTop.position.set(vx, track.waterLevel + h * 0.935, vz);
    g.add(magmaTop);

    // Soft volcanic smoke plumes rising gently above crater
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#d6d3d1',
      transparent: true,
      opacity: 0.36,
    });
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(14 + s * 6, 10, 8), smokeMat);
      puff.position.set(vx + s * 10, track.waterLevel + h + 18 + s * 16, vz - s * 5);
      g.add(puff);
    }

    // Distant volcanic ridges spaced cleanly outside road
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#3b1d12', roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.9;
      const r = 46;
      const [rx, rz] = findClearLandmarkPos(
        spline,
        center,
        center.x + Math.cos(ang) * 285,
        center.z + Math.sin(ang) * 285,
        r,
        24
      );
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(16, r, 48 + i * 6, 10), ridgeMat);
      ridge.position.set(rx, track.waterLevel + 22, rz);
      g.add(ridge);
    }
  } else if (track.id === 'glacier_bay') {
    const peakMat = new THREE.MeshStandardMaterial({ color: '#cfeefe', roughness: 0.52 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = 40;
      const dist = 265 + (i % 3) * 40;
      const [px, pz] = findClearLandmarkPos(
        spline,
        center,
        center.x + Math.cos(ang) * dist,
        center.z + Math.sin(ang) * dist,
        r,
        20
      );
      const h = 48 + (i % 4) * 20;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), peakMat);
      peak.position.set(px, h * 0.42, pz);
      g.add(peak);
    }
  } else if (track.id === 'red_mesa') {
    const mesaMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.9 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.85 });
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + 0.3;
      const r = 36;
      const dist = 265 + (i % 2) * 50;
      const [mx, mz] = findClearLandmarkPos(
        spline,
        center,
        center.x + Math.cos(ang) * dist,
        center.z + Math.sin(ang) * dist,
        r,
        22
      );
      const h = 36 + (i % 3) * 18;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(26, r, h, 8), mesaMat);
      base.position.set(mx, h * 0.45, mz);
      g.add(base);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(29, 28, 5, 8), capMat);
      cap.position.set(mx, base.position.y + h * 0.5, mz);
      g.add(cap);
    }
  } else {
    // Paradise Cove: gentle rounded lush tropical islands topped with tiny palms (zero sharp cones!)
    const sandMat = new THREE.MeshStandardMaterial({ color: '#f7d894', roughness: 0.9 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#22a84b', roughness: 0.84 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const r = 46;
      const dist = 275 + (i % 2) * 48;
      const [ix, iz] = findClearLandmarkPos(
        spline,
        center,
        center.x + Math.cos(ang) * dist,
        center.z + Math.sin(ang) * dist,
        r,
        22
      );
      const beach = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, 6.5, 14), sandMat);
      beach.position.set(ix, track.waterLevel + 2.2, iz);
      g.add(beach);

      const hill = new THREE.Mesh(new THREE.SphereGeometry(r * 0.56, 12, 8), greenMat);
      hill.scale.set(1.15, 0.48, 1.0);
      hill.position.set(ix, track.waterLevel + 4.8, iz);
      g.add(hill);

      // Add 2-3 lush tiny palm trees perched on each island!
      for (let p = 0; p < 3; p++) {
        const pAng = ang + p * 2.1;
        const palm = buildPropMesh('palm', 1.45 + (p % 2) * 0.4);
        palm.position.set(
          ix + Math.cos(pAng) * (r * 0.25),
          track.waterLevel + 10.5 + (p === 0 ? 2.5 : 0),
          iz + Math.sin(pAng) * (r * 0.25)
        );
        palm.rotation.y = pAng;
        g.add(palm);
      }
    }

    // Central lagoon rounded sandbar with palms (verified clear of spline!)
    let centerClear = true;
    for (let i = 0; i < spline.nodes.length; i += 2) {
      const node = spline.nodes[i];
      if (Math.hypot(82 - node.pos.x, -18 - node.pos.z) < node.width * 0.5 + 48) {
        centerClear = false;
        break;
      }
    }
    if (centerClear) {
      const centerIsle = new THREE.Mesh(new THREE.CylinderGeometry(28, 42, 6, 14), sandMat);
      centerIsle.position.set(82, track.waterLevel + 2.0, -18);
      g.add(centerIsle);
      const centerHill = new THREE.Mesh(new THREE.SphereGeometry(22, 12, 8), greenMat);
      centerHill.scale.set(1.15, 0.44, 0.95);
      centerHill.position.set(82, track.waterLevel + 4.8, -18);
      g.add(centerHill);
      for (let p = 0; p < 3; p++) {
        const palm = buildPropMesh('palm', 1.2 + (p % 2) * 0.25);
        palm.position.set(82 + Math.cos(p * 2.1) * 9, track.waterLevel + 10, -18 + Math.sin(p * 2.1) * 8);
        palm.rotation.y = p * 2.1;
        g.add(palm);
      }
    }
  }

  return g;
}

/** Builds a scenic or destructible track prop mesh. */
export function buildPropMesh(kind: PropKind, scale: number): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  if (kind === 'palm') {
    // Curved segmented tropical trunk + coconuts + 7 arching lush fronds
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 });
    let tx = 0;
    let ty = 0;
    for (let seg = 0; seg < 4; seg++) {
      const rBot = 0.46 - seg * 0.06;
      const rTop = rBot - 0.05;
      const h = 1.75;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), trunkMat);
      const tilt = 0.07 + seg * 0.03;
      cyl.position.set(tx + Math.sin(tilt) * h * 0.35, ty + h * 0.48, 0);
      cyl.rotation.z = -tilt;
      cyl.castShadow = true;
      g.add(cyl);
      tx += Math.sin(tilt) * h * 0.85;
      ty += Math.cos(tilt) * h * 0.94;
    }

    const cocoMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 6), cocoMat);
      coco.position.set(tx + Math.cos(i * 2.1) * 0.35, ty - 0.2, Math.sin(i * 2.1) * 0.35);
      g.add(coco);
    }

    const leafMatA = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 });
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 4.4, 5),
        i % 2 === 0 ? leafMatA : leafMatB
      );
      leaf.scale.set(1.0, 1.0, 0.25);
      leaf.position.set(tx, ty + 0.15, 0);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = (i / 7) * Math.PI * 2;
      leaf.rotation.x = 1.24 + (i % 2) * 0.12;
      leaf.castShadow = true;
      g.add(leaf);
    }
  } else if (kind === 'hut') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.85 })
    );
    base.position.y = 1.2;
    base.castShadow = true;
    g.add(base);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.9, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.9 })
    );
    roof.position.y = 3.4;
    roof.castShadow = true;
    g.add(roof);
  } else if (kind === 'umbrella') {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6),
      new THREE.MeshStandardMaterial({ color: '#f8fafc' })
    );
    pole.position.y = 1.6;
    g.add(pole);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 0.8, 8),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.6 })
    );
    top.position.y = 3.2;
    top.castShadow = true;
    g.add(top);
  } else if (kind === 'barrel') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45, metalness: 0.25 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    g.add(body);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.4, 10),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.3 })
    );
    stripe.position.y = 0.95;
    g.add(stripe);
  } else if (kind === 'tiki_totem') {
    const wood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.78, 3.4, 7),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
    );
    wood.position.y = 1.7;
    wood.castShadow = true;
    g.add(wood);
    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.28, 0.8),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.8 })
    );
    eyes.position.set(0, 2.5, 0.25);
    g.add(eyes);
  } else if (kind === 'snow_pine') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.45, 2.0, 6),
      new THREE.MeshStandardMaterial({ color: '#451a03' })
    );
    trunk.position.y = 1.0;
    g.add(trunk);
    const pineMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f0f9ff', roughness: 0.65 });
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - i * 0.48, 2.6, 7), i === 2 ? snowMat : pineMat);
      cone.position.y = 2.6 + i * 1.5;
      cone.castShadow = true;
      g.add(cone);
    }
  } else if (kind === 'cactus') {
    const mat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 4.4, 8), mat);
    stem.position.y = 2.2;
    stem.castShadow = true;
    g.add(stem);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.8, 7), mat);
    arm.position.set(0.85, 2.6, 0);
    arm.rotation.z = -0.8;
    g.add(arm);
  } else if (kind === 'rock_arch') {
    const mat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.92 });
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(3.2, 13, 3.6), mat);
      col.position.set(side * 12.2, 6.5, 0);
      col.castShadow = true;
      g.add(col);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(27.6, 3.4, 4.2), mat);
    top.position.set(0, 12.6, 0);
    top.castShadow = true;
    g.add(top);
  }

  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Rich 3D Vehicle Rig with 4 Compressing/Steering Wheels & Ejecting Driver
// ─────────────────────────────────────────────────────────────────────────────

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  driverPivot: THREE.Group;
  wheels: THREE.Group[]; // FL, FR, RL, RR
  wheelMeshes: THREE.Mesh[];
  flames: THREE.Mesh[];
  shieldDome: THREE.Mesh;
  freezeBlock: THREE.Mesh;
  bigBangOrb: THREE.Mesh;
  untouchableShell: THREE.Mesh;
  roxySpikes: THREE.Mesh;
  headlights: THREE.SpotLight | null;
}

function normalizeBoxUVs(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const sizeX = Math.max(0.01, box.max.x - box.min.x);
  const sizeY = Math.max(0.01, box.max.y - box.min.y);
  const sizeZ = Math.max(0.01, box.max.z - box.min.z);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const px = (pos.getX(i) - box.min.x) / sizeX;
    const py = (pos.getY(i) - box.min.y) / sizeY;
    const pz = (pos.getZ(i) - box.min.z) / sizeZ;
    if (ny > 0.6) {
      uvs[i * 2] = px;
      uvs[i * 2 + 1] = pz;
    } else if (nx > 0.6) {
      uvs[i * 2] = pz;
      uvs[i * 2 + 1] = py;
    } else {
      uvs[i * 2] = px;
      uvs[i * 2 + 1] = py;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function makeSculptedBody(pts: [number, number][], width: number, bevel = 0.08): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.translate(0, 0, -width / 2);
  // Rotate +X (shape horizontal) -> -Z (vehicle front), +Z (extrude depth) -> +X (vehicle width)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  normalizeBoxUVs(geo);
  return geo;
}

export function buildVehicleRig(
  archetype: VehicleArchetype,
  driverId: DriverId,
  paintHex: string,
  finish: PaintFinish,
  decal: DecalId,
  isPlayer: boolean,
  isNight: boolean
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = createVehicleLiveryMaterial(paintHex, finish, decal);
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.14, metalness: 0.92 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.88, roughness: 0.16 });

  const isMonster = archetype === 'monster';
  const isSuper = archetype === 'supercar';
  const isDrift = archetype === 'drift';

  const bodyY = isMonster ? 0.9 : isSuper ? 0.42 : 0.52;

  // Sculpted beveled ExtrudeGeometry side silhouettes (front nose -> +shapeX -> -Z world!)
  if (isMonster) {
    const profile: [number, number][] = [
      [-1.95, 0.0],
      [1.85, 0.0],
      [2.02, 0.35],
      [1.88, 0.72],
      [0.72, 0.85],
      [0.32, 1.55],
      [-0.95, 1.55],
      [-1.12, 0.9],
      [-2.02, 0.85],
    ];
    const hull = new THREE.Mesh(makeSculptedBody(profile, 2.05, 0.1), bodyMat);
    hull.position.set(0, bodyY, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    // Tinted pickup windshield
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.52, 0.12), glassMat);
    glass.position.set(0, bodyY + 1.18, -0.58);
    glass.rotation.x = 0.52;
    bodyGroup.add(glass);

    // Heavy chrome bull-bar + roll-bar roof lights
    const bull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 0.22), chromeMat);
    bull.position.set(0, bodyY + 0.25, -2.14);
    bodyGroup.add(bull);
    const roofBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.85, 8), chromeMat);
    roofBar.rotation.z = Math.PI / 2;
    roofBar.position.set(0, bodyY + 1.72, 0.35);
    bodyGroup.add(roofBar);
  } else if (isSuper) {
    const profile: [number, number][] = [
      [-2.05, 0.0],
      [1.85, 0.0],
      [2.15, 0.18],
      [1.65, 0.48],
      [0.65, 0.62],
      [0.05, 1.02],
      [-0.95, 0.95],
      [-1.85, 0.68],
      [-2.12, 0.42],
    ];
    const hull = new THREE.Mesh(makeSculptedBody(profile, 2.02, 0.09), bodyMat);
    hull.position.set(0, bodyY, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    // Panoramic tinted canopy
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.36, 1.2), glassMat);
    glass.position.set(0, bodyY + 0.8, -0.15);
    glass.rotation.x = 0.22;
    bodyGroup.add(glass);

    // Swan-neck wide GT rear wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.72), darkMat);
    wing.position.set(0, bodyY + 1.18, 1.78);
    wing.rotation.x = -0.12;
    wing.castShadow = true;
    bodyGroup.add(wing);
    for (const s of [-0.75, 0.75]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.36), chromeMat);
      strut.position.set(s, bodyY + 0.85, 1.72);
      bodyGroup.add(strut);
    }
  } else if (isDrift) {
    const profile: [number, number][] = [
      [-1.98, 0.0],
      [1.88, 0.0],
      [2.05, 0.26],
      [1.72, 0.56],
      [0.62, 0.68],
      [0.12, 1.18],
      [-0.95, 1.14],
      [-1.68, 0.76],
      [-2.04, 0.94], // aggressive ducktail!
    ];
    const hull = new THREE.Mesh(makeSculptedBody(profile, 2.08, 0.09), bodyMat);
    hull.position.set(0, bodyY, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.42, 0.95), glassMat);
    glass.position.set(0, bodyY + 0.92, -0.25);
    glass.rotation.x = 0.36;
    bodyGroup.add(glass);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 0.55), darkMat);
    splitter.position.set(0, bodyY + 0.04, -1.96);
    bodyGroup.add(splitter);
  } else {
    // Sleek Dune Buggy: tapered upturned nose, side pods, exposed rear motor, thick rounded roll cage!
    const profile: [number, number][] = [
      [-1.85, 0.02],
      [1.62, 0.02],
      [2.02, 0.24],
      [1.78, 0.52],
      [0.65, 0.66],
      [-0.55, 0.58],
      [-1.42, 0.88],
      [-1.96, 0.68],
    ];
    const hull = new THREE.Mesh(makeSculptedBody(profile, 1.72, 0.09), bodyMat);
    hull.position.set(0, bodyY, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    // Side aero fenders
    for (const s of [-0.95, 0.95]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 2.1), darkMat);
      pod.position.set(s, bodyY + 0.22, 0.05);
      bodyGroup.add(pod);
    }

    // Thick rounded chrome roll-cage hoop + rear V-bars
    const cageGeo = new THREE.TorusGeometry(0.76, 0.095, 8, 16, Math.PI);
    const cage = new THREE.Mesh(cageGeo, chromeMat);
    cage.position.set(0, bodyY + 0.68, 0.08);
    cage.castShadow = true;
    bodyGroup.add(cage);
    for (const s of [-0.66, 0.66]) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.65, 8), darkMat);
      brace.position.set(s, bodyY + 0.96, 0.86);
      brace.rotation.x = 0.82;
      bodyGroup.add(brace);
    }

    // Front tubular bull-bar & rear GT wing
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.075, 6, 12, Math.PI), chromeMat);
    bumper.position.set(0, bodyY + 0.14, -2.02);
    bumper.rotation.x = Math.PI / 2;
    bodyGroup.add(bumper);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.56), darkMat);
    wing.position.set(0, bodyY + 1.18, 1.65);
    wing.rotation.x = -0.14;
    bodyGroup.add(wing);
    for (const s of [-0.65, 0.65]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.28), darkMat);
      st.position.set(s, bodyY + 0.94, 1.62);
      bodyGroup.add(st);
    }
  }

  // Twin chrome exhaust pipes sticking out the rear (+Z)
  for (const side of [-0.48, 0.48]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.72, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.15;
    pipe.position.set(side, bodyY + 0.42, 2.02);
    bodyGroup.add(pipe);
  }

  // Headlight glow pods on front (-Z)
  const glowMat = new THREE.MeshBasicMaterial({ color: isNight ? '#fef9c3' : '#fffbeb' });
  for (const side of [-0.68, 0.68]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), glowMat);
    lamp.position.set(side, bodyY + 0.28, -1.96);
    bodyGroup.add(lamp);
  }

  let headlights: THREE.SpotLight | null = null;
  if (isPlayer && isNight) {
    headlights = new THREE.SpotLight('#fef9c3', 38, 65, Math.PI / 5, 0.45, 1.2);
    headlights.position.set(0, bodyY + 0.4, -2.0);
    headlights.target.position.set(0, -0.5, -24);
    bodyGroup.add(headlights);
    bodyGroup.add(headlights.target);
  }

  // Larger, sharper Helmeted Driver Figure (ejects spinning upward on crash!)
  const driverDef = DRIVER_MAP[driverId];
  const driverPivot = new THREE.Group();
  driverPivot.position.set(0, bodyY + 0.46, 0.08);
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.4, 0.72, 10),
    new THREE.MeshStandardMaterial({ color: driverDef.color, roughness: 0.48 })
  );
  torso.position.y = 0.34;
  driverPivot.add(torso);
  for (const side of [-0.38, 0.38]) {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.09, 0.56, 6),
      new THREE.MeshStandardMaterial({ color: driverDef.color, roughness: 0.5 })
    );
    arm.position.set(side, 0.52, -0.22);
    arm.rotation.x = 1.05;
    arm.rotation.z = side > 0 ? 0.35 : -0.35;
    driverPivot.add(arm);
  }
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    new THREE.MeshStandardMaterial({ color: driverDef.helmetColor, roughness: 0.18, metalness: 0.4 })
  );
  helmet.position.y = 0.9;
  helmet.castShadow = true;
  driverPivot.add(helmet);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.22, 0.34),
    new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.92, roughness: 0.08 })
  );
  visor.position.set(0, 0.91, -0.26);
  driverPivot.add(visor);
  bodyGroup.add(driverPivot);

  // 4 Independently Compressing & Steering Wheels (chunky treads + bright alloy spokes!)
  const wheelR = isMonster ? 0.82 : isSuper ? 0.46 : 0.58;
  const wheelW = isMonster ? 0.68 : isDrift ? 0.5 : 0.44;
  const trackW = isMonster ? 1.42 : 1.24;
  const wheelBase = isMonster ? 1.28 : 1.22;

  const wheelCoords: [number, number][] = [
    [-trackW, -wheelBase],
    [trackW, -wheelBase],
    [-trackW, wheelBase],
    [trackW, wheelBase],
  ];
  const wheels: THREE.Group[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  for (const [wx, wz] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelR, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    pivot.add(tire);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, wheelW + 0.04, 10),
      rimMat
    );
    hub.rotation.z = Math.PI / 2;
    pivot.add(hub);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, wheelW + 0.08, 8),
      new THREE.MeshStandardMaterial({ color: paintHex, metalness: 0.7, roughness: 0.25 })
    );
    cap.rotation.z = Math.PI / 2;
    pivot.add(cap);
    root.add(pivot);
    wheels.push(pivot);
    wheelMeshes.push(tire);
  }

  // Twin exhaust boost flames
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.92 });
  for (const side of [-0.48, 0.48]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.4, 8), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side, bodyY + 0.36, 2.55);
    flame.visible = false;
    bodyGroup.add(flame);
    flames.push(flame);
  }

  // Status overlays attached to kart root
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.55, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
    })
  );
  shieldDome.position.y = 1.0;
  shieldDome.visible = false;
  root.add(shieldDome);

  const untouchableShell = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  untouchableShell.position.y = 1.0;
  untouchableShell.visible = false;
  root.add(untouchableShell);

  const freezeBlock = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.5, 4.4),
    new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.58,
      roughness: 0.08,
      metalness: 0.3,
    })
  );
  freezeBlock.position.y = 1.15;
  freezeBlock.visible = false;
  root.add(freezeBlock);

  const bigBangOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#facc15' })
  );
  bigBangOrb.position.set(0, 3.85, 0);
  bigBangOrb.visible = false;
  root.add(bigBangOrb);

  const roxySpikes = new THREE.Mesh(
    new THREE.TorusGeometry(2.25, 0.24, 8, 16),
    new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#be185d', emissiveIntensity: 0.8 })
  );
  roxySpikes.rotation.x = Math.PI / 2;
  roxySpikes.position.y = 0.8;
  roxySpikes.visible = false;
  root.add(roxySpikes);

  return {
    root,
    bodyGroup,
    driverPivot,
    wheels,
    wheelMeshes,
    flames,
    shieldDome,
    freezeBlock,
    bigBangOrb,
    untouchableShell,
    roxySpikes,
    headlights,
  };
}

export function buildProjectileMesh(kind: ProjectileKind): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === 'beach_ball') {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#f43f5e', emissiveIntensity: 0.2, roughness: 0.3 })
    );
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.16, 8, 18),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    g.add(ball, stripe);
  } else if (kind === 'night_bat') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#581c87', emissive: '#9333ea', emissiveIntensity: 0.9 })
    );
    g.add(body);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.18, 1.1),
        new THREE.MeshBasicMaterial({ color: '#c084fc' })
      );
      wing.position.set(s * 1.4, 0.15, 0);
      wing.rotation.z = s * 0.25;
      g.add(wing);
    }
  } else if (kind === 'freeze_ray') {
    g.add(
      new THREE.Mesh(
        new THREE.OctahedronGeometry(0.95, 0),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      )
    );
  } else if (kind === 'fireball') {
    g.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#f97316' })
      )
    );
  } else if (kind === 'seeker_totem') {
    g.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 1.8, 6),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.8 })
      )
    );
  } else if (kind === 'phantom_skull') {
    g.add(
      new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.05, 0),
        new THREE.MeshBasicMaterial({ color: '#c4b5fd' })
      )
    );
  } else if (kind === 'dodgeball') {
    g.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      )
    );
  } else {
    // firework / rocket
    const rocket = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.9, 8),
      new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#e11d48', emissiveIntensity: 0.7 })
    );
    rocket.rotation.x = -Math.PI / 2;
    g.add(rocket);
  }
  return g;
}

export function buildHazardMesh(kind: HazardKind): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === 'oil_slick') {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.25, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.7 })
    );
    disc.position.y = 0.08;
    g.add(disc);
  } else if (kind === 'spiked_jacks') {
    const mat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
      sp.position.set(Math.cos(i * 2.1) * 0.45, 0.48, Math.sin(i * 2.1) * 0.45);
      g.add(sp);
    }
  } else if (kind === 'fake_bubble') {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.86 })
    );
    orb.position.y = 0.35;
    g.add(orb);
  } else if (kind === 'chicken') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 })
    );
    body.position.y = 0.65;
    g.add(body);
    const comb = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.32, 0.45),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    comb.position.set(0, 1.32, 0);
    g.add(comb);
  } else if (kind === 'fire_patch') {
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.9, 0.22, 10),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.85 })
    );
    glow.position.y = 0.14;
    g.add(glow);
  } else if (kind === 'flower_patch') {
    const fl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.7, 0.2, 8),
      new THREE.MeshBasicMaterial({ color: '#f472b6' })
    );
    fl.position.y = 0.12;
    g.add(fl);
  }
  return g;
}
