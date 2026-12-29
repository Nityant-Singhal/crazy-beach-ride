// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import * as THREE from 'three';
import { TrackSpline } from '../sim/spline';
import type {
  HazardEntity,
  KartState,
  ProjectileEntity,
  RaceSnapshot,
  SimVisualEvent,
  TrackDef,
} from '../sim/types';
import {
  buildHazardMesh,
  buildPropMesh,
  buildProjectileMesh,
  buildTrackMeshes,
  buildVehicleRig,
  type VehicleRig,
} from './meshes';
import { createSkyShaderMaterial, createWaterShaderMaterial } from './shaders';
import { createBubbleMarkTexture } from './textures';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface RingFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  targetScale: number;
}

interface ArcFX {
  line: THREE.Line;
  life: number;
}

/**
 * Full Three.js 3D scene manager:
 * ACESFilmicToneMapping, soft PCF shadows, animated GLSL ocean/lava/sky shaders,
 * smooth chase camera (FOV punch, banking, shake, live-title demo orbit),
 * pooled particle system, and screen-space overhead rival labels / Big Bang warning.
 */
export class RaceScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private labelLayer: HTMLElement | null = null;
  private labelNodes = new Map<string, HTMLDivElement>();

  private trackGroup: THREE.Group | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private waterMat: THREE.ShaderMaterial | null = null;
  private boostTextures: THREE.CanvasTexture[] = [];

  private kartRigs = new Map<string, VehicleRig>();
  private bubbleMeshes = new Map<number, THREE.Mesh>();
  private propMeshes = new Map<number, THREE.Object3D>();
  private projectileMeshes = new Map<number, THREE.Object3D>();
  private hazardMeshes = new Map<number, THREE.Object3D>();

  private particles: Particle[] = [];
  private particlePool: THREE.Mesh[] = [];
  private rings: RingFX[] = [];
  private arcs: ArcFX[] = [];
  private bubbleTex: THREE.CanvasTexture;

  private camPos = new THREE.Vector3(0, 12, 22);
  private camLook = new THREE.Vector3(0, 2, -10);
  private camShake = 0;
  private animTime = 0;
  private currentTrackId = '';

  constructor(canvas: HTMLCanvasElement, labelLayer?: HTMLElement) {
    this.labelLayer = labelLayer ?? null;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.5, 980);
    this.bubbleTex = createBubbleMarkTexture();

    this.initParticlePool();
    this.resize();
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.resize();
  };

  resize(): void {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private initParticlePool(): void {
    const geo = new THREE.SphereGeometry(0.32, 6, 5);
    for (let i = 0; i < 160; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push(m);
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: string,
    scale: number,
    life: number,
    gravity = 14
  ): void {
    const mesh = this.particlePool.pop();
    if (!mesh) return;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(color);
    mat.opacity = 1;
    mesh.visible = true;
    this.particles.push({ mesh, vx, vy, vz, life, maxLife: life, gravity });
  }

  private spawnRing(x: number, y: number, z: number, color: string, targetScale: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.5, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: 0.55, maxLife: 0.55, targetScale });
  }

  private spawnArc(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color: string
  ): void {
    const pts: THREE.Vector3[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jitter = i === 0 || i === steps ? 0 : 1.1;
      pts.push(
        new THREE.Vector3(
          x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter,
          z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
    this.scene.add(line);
    this.arcs.push({ line, life: 0.28 });
  }

  /** Rebuilds the 3D environment cleanly whenever track or race changes. */
  loadTrackAndRace(track: TrackDef, spline: TrackSpline, snapshot: RaceSnapshot): void {
    // Clear previous entities
    if (this.trackGroup) {
      this.scene.remove(this.trackGroup);
      this.trackGroup = null;
    }
    for (const r of this.kartRigs.values()) this.scene.remove(r.root);
    this.kartRigs.clear();
    for (const m of this.bubbleMeshes.values()) this.scene.remove(m);
    this.bubbleMeshes.clear();
    for (const m of this.propMeshes.values()) this.scene.remove(m);
    this.propMeshes.clear();
    for (const m of this.projectileMeshes.values()) this.scene.remove(m);
    this.projectileMeshes.clear();
    for (const m of this.hazardMeshes.values()) this.scene.remove(m);
    this.hazardMeshes.clear();
    for (const n of this.labelNodes.values()) n.remove();
    this.labelNodes.clear();

    // Reset lighting/fog
    this.scene.children = this.scene.children.filter(
      (c) => this.particlePool.includes(c as THREE.Mesh)
    );
    this.particles = [];
    this.rings = [];
    this.arcs = [];

    const isNight = track.timeOfDay === 'aurora_night';
    const sunDir =
      track.timeOfDay === 'sunset'
        ? new THREE.Vector3(-0.7, 0.28, -0.65)
        : isNight
          ? new THREE.Vector3(0.4, 0.55, -0.7)
          : new THREE.Vector3(0.55, 0.72, -0.45);

    this.scene.fog = new THREE.FogExp2(
      isNight ? '#0a2538' : track.timeOfDay === 'sunset' ? '#fdba74' : track.timeOfDay === 'golden_mesa' ? '#f5c086' : '#8ed6fb',
      isNight ? 0.0022 : 0.00145
    );

    // Sky Dome
    this.skyMat = createSkyShaderMaterial(track.timeOfDay, sunDir);
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(760, 28, 18), this.skyMat);
    this.scene.add(skyDome);

    // Animated Ocean / Lava / Arctic Sea plane
    this.waterMat = createWaterShaderMaterial(track.waterType, sunDir);
    const waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400, 54, 54),
      this.waterMat
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(85, track.waterLevel, -5);
    this.scene.add(waterMesh);

    // Lighting rig tuned per time-of-day
    const hemi = new THREE.HemisphereLight(
      isNight ? '#67e8f9' : '#e0f2fe',
      track.timeOfDay === 'sunset' ? '#7c2d12' : '#d97706',
      isNight ? 0.85 : 1.1
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isNight ? '#a5f3fc' : track.timeOfDay === 'sunset' ? '#ffedd5' : '#fff7dc',
      isNight ? 1.2 : 2.35
    );
    sun.position.set(85 + sunDir.x * 210, sunDir.y * 210, -5 + sunDir.z * 210);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 560;
    const d = 195;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.target.position.set(85, 0, -5);
    this.scene.add(sun);
    this.scene.add(sun.target);

    // Build smooth continuous Catmull-Rom track ribbon + embankment + curbs + gantry + landmarks
    const trackMeshes = buildTrackMeshes(track, spline);
    this.trackGroup = trackMeshes.group;
    this.boostTextures = trackMeshes.boostTextures;
    this.scene.add(this.trackGroup);

    // Props
    for (const p of snapshot.props) {
      const mesh = buildPropMesh(p.kind, p.scale);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = p.rotation;
      this.scene.add(mesh);
      this.propMeshes.set(p.id, mesh);
    }

    // Powerup Bubbles
    const bubbleGeo = new THREE.SphereGeometry(1.15, 16, 12);
    const bubbleMat = new THREE.MeshStandardMaterial({
      map: this.bubbleTex,
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.25,
    });
    for (const b of snapshot.bubbles) {
      const m = new THREE.Mesh(bubbleGeo, bubbleMat);
      m.position.set(b.x, b.y, b.z);
      this.scene.add(m);
      this.bubbleMeshes.set(b.id, m);
    }

    // Vehicles
    for (const k of snapshot.karts) {
      const rig = buildVehicleRig(
        k.archetype,
        k.driverId,
        k.paintHex,
        k.paintFinish,
        k.decal,
        k.isPlayer,
        isNight
      );
      this.scene.add(rig.root);
      this.kartRigs.set(k.id, rig);

      // Screen-space overhead label for rivals
      if (this.labelLayer && !k.isPlayer) {
        const el = document.createElement('div');
        el.className = 'rival-tag';
        el.style.borderColor = k.paintHex;
        el.textContent = k.name;
        this.labelLayer.appendChild(el);
        this.labelNodes.set(k.id, el);
      }
    }

    this.currentTrackId = track.id;

    // Snap camera immediately (elevated 3/4 hero framing on title demo, crisp chase in race!)
    const isDemo = snapshot.phase === 'title_demo';
    const focus = isDemo
      ? snapshot.karts.find((k) => k.rank === 1) ?? snapshot.karts[0]
      : snapshot.karts.find((k) => k.isPlayer) ?? snapshot.karts[0];
    if (focus) {
      const fx = Math.sin(focus.heading);
      const fz = -Math.cos(focus.heading);
      const rx = Math.cos(focus.heading);
      const rz = Math.sin(focus.heading);
      if (isDemo) {
        this.camPos.set(focus.x - fx * 11.5 + rx * 11.5, focus.y + 8.6, focus.z - fz * 11.5 + rz * 11.5);
        this.camLook.set(focus.x + fx * 6.5, focus.y + 1.4, focus.z + fz * 6.5);
      } else {
        this.camPos.set(focus.x - fx * 11.8, focus.y + 5.2, focus.z - fz * 11.8);
        this.camLook.set(focus.x + fx * 11, focus.y + 1.65, focus.z + fz * 11);
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }
  }

  getTrackId(): string {
    return this.currentTrackId;
  }

  /** Consumes simulation visual events to fire pooled particles, shockwave rings, lightning arcs & shake. */
  processVisualEvents(events: SimVisualEvent[]): void {
    for (const e of events) {
      if (e.kind === 'explosion' || e.kind === 'crash' || e.kind === 'prop_destroy') {
        const count = e.kind === 'crash' ? 18 : 14;
        for (let i = 0; i < count; i++) {
          this.spawnParticle(
            e.x,
            e.y,
            e.z,
            (Math.random() - 0.5) * 18,
            4 + Math.random() * 14,
            (Math.random() - 0.5) * 18,
            i % 2 === 0 ? e.color : '#fef08a',
            0.7 + Math.random() * 0.9,
            0.5 + Math.random() * 0.35,
            18
          );
        }
        if (e.isPlayer) this.camShake = Math.max(this.camShake, e.kind === 'crash' ? 0.85 : 0.45);
      } else if (e.kind === 'big_bang') {
        this.spawnRing(e.x, e.y - 0.8, e.z, '#facc15', 16);
        for (let i = 0; i < 36; i++) {
          this.spawnParticle(
            e.x,
            e.y,
            e.z,
            (Math.random() - 0.5) * 32,
            6 + Math.random() * 24,
            (Math.random() - 0.5) * 32,
            i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#facc15' : '#ffffff',
            1.4 + Math.random() * 1.2,
            0.8 + Math.random() * 0.45,
            14
          );
        }
        this.camShake = Math.max(this.camShake, 1.4);
      } else if (e.kind === 'sonic_pulse' || e.kind === 'ability_cast') {
        this.spawnRing(e.x, e.y - 0.5, e.z, e.color, e.scale * 7.5);
      } else if (e.kind === 'lightning_arc' && e.x2 !== undefined && e.y2 !== undefined && e.z2 !== undefined) {
        this.spawnArc(e.x, e.y, e.z, e.x2, e.y2, e.z2, e.color);
      } else if (e.kind === 'splash' || e.kind === 'lava_splash') {
        for (let i = 0; i < 8; i++) {
          this.spawnParticle(
            e.x,
            e.y + 0.3,
            e.z,
            (Math.random() - 0.5) * 10,
            4 + Math.random() * 8,
            (Math.random() - 0.5) * 10,
            e.color,
            0.55 + Math.random() * 0.45,
            0.42,
            20
          );
        }
      } else if (e.kind === 'boost_burst' || e.kind === 'drift_pop' || e.kind === 'pickup') {
        for (let i = 0; i < 10; i++) {
          this.spawnParticle(
            e.x,
            e.y,
            e.z,
            (Math.random() - 0.5) * 10,
            2 + Math.random() * 6,
            (Math.random() - 0.5) * 10,
            e.color,
            0.5 + Math.random() * 0.5,
            0.35,
            8
          );
        }
        if (e.isPlayer && e.kind === 'drift_pop') this.camShake = Math.max(this.camShake, 0.25);
      } else if (e.kind === 'confetti') {
        const colors = ['#facc15', '#22d3ee', '#fb7185', '#4ade80', '#c084fc'];
        for (let i = 0; i < 42; i++) {
          this.spawnParticle(
            e.x + (Math.random() - 0.5) * 8,
            e.y + 2,
            e.z + (Math.random() - 0.5) * 8,
            (Math.random() - 0.5) * 18,
            6 + Math.random() * 14,
            (Math.random() - 0.5) * 18,
            colors[i % colors.length],
            0.65,
            1.6,
            6
          );
        }
      } else if (e.kind === 'cure_sparkle' || e.kind === 'shield_block') {
        this.spawnRing(e.x, e.y, e.z, e.color, 5.5);
      } else if (e.kind === 'vacuum_steal' && e.x2 !== undefined && e.y2 !== undefined && e.z2 !== undefined) {
        this.spawnArc(e.x, e.y, e.z, e.x2, e.y2, e.z2, '#ec4899');
      }
    }
  }

  /** Syncs all 3D meshes, camera, shaders, particles & overhead tags, then renders frame. */
  render(snapshot: RaceSnapshot, dt: number): void {
    this.animTime += dt;

    // Animate GLSL shaders & boost chevrons
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.animTime;
    if (this.skyMat) this.skyMat.uniforms.uTime.value = this.animTime;
    for (const tex of this.boostTextures) {
      tex.offset.y -= dt * 1.4;
    }

    // Update props visibility
    for (const p of snapshot.props) {
      const m = this.propMeshes.get(p.id);
      if (m) m.visible = !p.destroyed;
    }

    // Spin & bob powerup bubbles
    for (const b of snapshot.bubbles) {
      const m = this.bubbleMeshes.get(b.id);
      if (!m) continue;
      m.visible = b.respawnTimer <= 0;
      if (m.visible) {
        m.position.y = b.y + Math.sin(b.bobPhase) * 0.35;
        m.rotation.y += dt * 2.1;
      }
    }

    // Update dynamic projectiles
    const activeProjIds = new Set<number>();
    for (const p of snapshot.projectiles) {
      activeProjIds.add(p.id);
      let m = this.projectileMeshes.get(p.id);
      if (!m) {
        m = buildProjectileMesh(p.kind);
        this.scene.add(m);
        this.projectileMeshes.set(p.id, m);
      }
      this.syncProjectileMesh(m, p, dt);
    }
    for (const [id, m] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(m);
        this.projectileMeshes.delete(id);
      }
    }

    // Update dynamic hazards
    const activeHazIds = new Set<number>();
    for (const h of snapshot.hazards) {
      activeHazIds.add(h.id);
      let m = this.hazardMeshes.get(h.id);
      if (!m) {
        m = buildHazardMesh(h.kind);
        this.scene.add(m);
        this.hazardMeshes.set(h.id, m);
      }
      this.syncHazardMesh(m, h, dt);
    }
    for (const [id, m] of this.hazardMeshes.entries()) {
      if (!activeHazIds.has(id)) {
        this.scene.remove(m);
        this.hazardMeshes.delete(id);
      }
    }

    // Sync karts + emit continuous tire dust / drift sparks!
    for (const k of snapshot.karts) {
      const rig = this.kartRigs.get(k.id);
      if (!rig) continue;
      this.syncKartRig(rig, k, dt);
    }

    // Update pooled particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.mesh.visible = false;
        this.particlePool.push(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const ratio = pt.life / pt.maxLife;
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      pt.mesh.scale.multiplyScalar(0.975);
    }

    // Update expanding shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + prog * r.targetScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.9;
    }

    // Update lightning / vacuum arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.line);
        a.line.geometry.dispose();
        this.arcs.splice(i, 1);
      }
    }

    // Update camera (dynamic follow chase OR cinematic live title orbit behind lead pack!)
    this.updateCamera(snapshot, dt);

    // Project rival screen-space labels
    this.updateLabels(snapshot);

    this.renderer.render(this.scene, this.camera);
  }

  private syncKartRig(rig: VehicleRig, k: KartState, dt: number): void {
    rig.root.position.set(k.x, k.y, k.z);
    // Heading convention: forward = (sin(h), 0, -cos(h)) => Three rotation.y = -heading
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = -k.heading;
    rig.bodyGroup.rotation.x = k.pitch;
    rig.bodyGroup.rotation.z = k.roll;

    // Invulnerability blink after respawn
    rig.root.visible = k.invulnTimer > 0 ? Math.floor(this.animTime * 18) % 2 === 0 : true;

    // Suspension bounce + steer + donut tire inflation!
    const wheelScale = k.donutTimer > 0 ? 1.55 : 1.0;
    const baseWheelY = k.archetype === 'monster' ? 0.78 : k.archetype === 'supercar' ? 0.44 : 0.54;
    for (let i = 0; i < 4; i++) {
      const comp = k.suspension[i];
      rig.wheels[i].position.y = baseWheelY - comp * 0.28;
      rig.wheels[i].scale.setScalar(wheelScale);
      if (i < 2) rig.wheels[i].rotation.y = -k.steerAngle;
      rig.wheelMeshes[i].rotation.x = -k.wheelSpin;
    }

    // Driver ejection upward arc on crash!
    if (k.crashTimer > 0) {
      const arc = Math.sin(k.ejectionProgress * Math.PI);
      rig.driverPivot.position.y = 1.0 + arc * 5.2;
      rig.driverPivot.rotation.x = k.ejectionProgress * Math.PI * 4;
      rig.driverPivot.rotation.z = k.ejectionProgress * Math.PI * 2;
    } else {
      rig.driverPivot.position.y = (k.archetype === 'monster' ? 1.05 : 0.68) + 0.38;
      rig.driverPivot.rotation.set(0, 0, -k.steerAngle * 0.35);
    }

    // Exhaust boost flames
    const boosting = k.boostTimer > 0 || k.untouchableTimer > 0 || k.autopilotTimer > 0;
    for (const flame of rig.flames) {
      flame.visible = boosting;
      if (boosting) {
        const flicker = 0.85 + Math.sin(this.animTime * 42) * 0.28;
        flame.scale.set(1, flicker * 1.4, 1);
      }
    }

    // Status visuals
    rig.shieldDome.visible = k.shieldCharges > 0;
    if (rig.shieldDome.visible) {
      rig.shieldDome.rotation.y += dt * 1.8;
    }
    rig.untouchableShell.visible = k.untouchableTimer > 0;
    rig.freezeBlock.visible = k.frozenTimer > 0;
    rig.roxySpikes.visible = k.roxyArmorTimer > 0;
    if (rig.roxySpikes.visible) rig.roxySpikes.rotation.z += dt * 8;

    rig.bigBangOrb.visible = k.bigBangTimer > 0;
    if (rig.bigBangOrb.visible) {
      const pulse = 1 + Math.sin(this.animTime * (k.bigBangTimer < 1.0 ? 28 : 14)) * 0.28;
      rig.bigBangOrb.scale.setScalar(pulse);
      (rig.bigBangOrb.material as THREE.MeshBasicMaterial).color.set(
        k.bigBangTimer < 1.1 && Math.floor(this.animTime * 12) % 2 === 0 ? '#ef4444' : '#facc15'
      );
    }

    // Continuous drift sparks (cyan -> amber -> purple!) & surface dust
    if (k.grounded && k.speed > 12 && Math.random() < (k.drifting ? 0.85 : 0.28)) {
      const fx = Math.sin(k.heading);
      const fz = -Math.cos(k.heading);
      const rx = Math.cos(k.heading);
      const rz = Math.sin(k.heading);
      if (k.drifting) {
        const sparkCol =
          k.driftTier === 3 ? '#c084fc' : k.driftTier === 2 ? '#fb923c' : k.driftTier === 1 ? '#22d3ee' : '#fef9c3';
        for (const s of [-1.1, 1.1]) {
          this.spawnParticle(
            k.x - fx * 1.2 + rx * s,
            k.y + 0.25,
            k.z - fz * 1.2 + rz * s,
            (Math.random() - 0.5) * 4 - fx * 4,
            1.8 + Math.random() * 2.8,
            (Math.random() - 0.5) * 4 - fz * 4,
            sparkCol,
            0.38 + k.driftTier * 0.14,
            0.22,
            12
          );
        }
      } else if (k.surface === 'sand' || k.surface === 'dirt' || k.surface === 'mud') {
        this.spawnParticle(
          k.x - fx * 1.6 + (Math.random() - 0.5) * 1.4,
          k.y + 0.2,
          k.z - fz * 1.6 + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 2,
          1.4 + Math.random() * 2,
          (Math.random() - 0.5) * 2,
          k.surface === 'mud' ? '#78350f' : '#fde68a',
          0.48,
          0.32,
          5
        );
      }
    }
  }

  private syncProjectileMesh(m: THREE.Object3D, p: ProjectileEntity, dt: number): void {
    m.position.set(p.x, p.y, p.z);
    m.rotation.y = -Math.atan2(p.vx, -p.vz);
    if (p.kind === 'beach_ball' || p.kind === 'dodgeball') {
      m.rotation.x += dt * 9;
    } else if (p.kind === 'night_bat') {
      m.rotation.z = Math.sin(this.animTime * 22) * 0.28;
    }
  }

  private syncHazardMesh(m: THREE.Object3D, h: HazardEntity, dt: number): void {
    m.position.set(h.x, h.y + (h.kind === 'chicken' ? Math.abs(Math.sin(this.animTime * 10 + h.id)) * 0.45 : 0), h.z);
    if (h.kind === 'fake_bubble') {
      m.rotation.y += dt * 2.6;
      m.position.y = h.y + Math.sin(this.animTime * 4 + h.id) * 0.25;
    } else if (h.kind === 'chicken') {
      m.rotation.y = -Math.atan2(h.vx, -h.vz);
    }
  }

  private updateCamera(snapshot: RaceSnapshot, dt: number): void {
    const isDemo = snapshot.phase === 'title_demo';
    const focus = isDemo
      ? snapshot.karts.find((k) => k.rank === 1) ?? snapshot.karts[0]
      : snapshot.karts.find((k) => k.isPlayer) ?? snapshot.karts[0];
    if (!focus) return;

    const fx = Math.sin(focus.heading);
    const fz = -Math.cos(focus.heading);
    const rx = Math.cos(focus.heading);
    const rz = Math.sin(focus.heading);

    if (isDemo) {
      // Elevated 3/4 scenic hero camera sweeping beside & above the moving beach pack (zero gantry blockage!)
      const sideSwing = Math.sin(this.animTime * 0.28) * 11.5;
      const sideDist = sideSwing >= 0 ? Math.max(8.5, sideSwing) : Math.min(-8.5, sideSwing);
      const backDist = 11.5 + Math.cos(this.animTime * 0.22) * 3.5;
      const desiredPos = new THREE.Vector3(
        focus.x - fx * backDist + rx * sideDist,
        focus.y + 8.4 + Math.sin(this.animTime * 0.4) * 1.1,
        focus.z - fz * backDist + rz * sideDist
      );
      const desiredLook = new THREE.Vector3(
        focus.x + fx * 6.5,
        focus.y + 1.35,
        focus.z + fz * 6.5
      );
      this.camPos.lerp(desiredPos, Math.min(1, dt * 3.2));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 4.5));
      this.camera.fov += (58 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    } else {
      const boosting = focus.boostTimer > 0 || focus.untouchableTimer > 0 || focus.autopilotTimer > 0;
      const airPull = focus.grounded ? 0 : Math.min(3.5, focus.airTime * 3.2);
      const driftBank = focus.drifting ? focus.driftDir * 1.45 : 0;
      const dist = 10.6 + (boosting ? 1.8 : 0) + airPull;
      const height = 4.9 + airPull * 0.45;

      const desiredPos = new THREE.Vector3(
        focus.x - fx * dist + rx * driftBank,
        focus.y + height,
        focus.z - fz * dist + rz * driftBank
      );
      const desiredLook = new THREE.Vector3(
        focus.x + fx * 11.5,
        focus.y + 1.65,
        focus.z + fz * 11.5
      );

      this.camPos.lerp(desiredPos, Math.min(1, dt * 9.5));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 12.0));

      const targetFov = boosting ? 76 : 64 + Math.min(6, (focus.speed / 45) * 5);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6.5);
      this.camera.updateProjectionMatrix();
    }

    // Apply hit shake
    let sx = 0;
    let sy = 0;
    if (this.camShake > 0.01) {
      sx = (Math.random() - 0.5) * this.camShake * 1.4;
      sy = (Math.random() - 0.5) * this.camShake * 1.4;
      this.camShake = Math.max(0, this.camShake - dt * 2.8);
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private updateLabels(snapshot: RaceSnapshot): void {
    if (!this.labelLayer) return;
    const hideAll = snapshot.phase === 'title_demo' || snapshot.phase === 'finished';
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const temp = new THREE.Vector3();

    for (const k of snapshot.karts) {
      const el = this.labelNodes.get(k.id);
      if (!el) continue;
      if (hideAll) {
        el.style.display = 'none';
        continue;
      }
      temp.set(k.x, k.y + 3.4, k.z);
      temp.project(this.camera);
      const dist = this.camera.position.distanceTo(new THREE.Vector3(k.x, k.y, k.z));
      if (temp.z < 1 && dist < 95 && dist > 6) {
        const sx = (temp.x * 0.5 + 0.5) * w;
        const sy = (-temp.y * 0.5 + 0.5) * h;
        el.style.display = 'flex';
        el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        el.textContent = `${k.rank} · ${k.name}`;
      } else {
        el.style.display = 'none';
      }
    }
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
