import { Assets, Container, Sprite, Text, Texture } from 'pixi.js';
import { getDefaultVehicleId, getVehicle } from '@/vehicles/registry';
import type { VehicleDefinition } from '@/vehicles/types';
import type { WorldBounds } from '@/worlds/types';

export interface CarGiftPlayOptions {
  viewerName: string;
  vehicleId: string;
  /** Total sequence length in ms (default 5000). */
  durationMs: number;
  /** Foreground max scale multiplier (default 1). */
  maxScale: number;
  effectsEnabled: boolean;
  screenShakeEnabled: boolean;
  soundEnabled: boolean;
}

const SOUND_RETRY_WINDOW_MS = 15_000;

let pendingCarSoundAt: number | null = null;
let pendingCarSoundUrl: string | null = null;
let pendingCarSoundStartSec = 0;
let pendingCarSoundVolume = 0.2;
let carGestureListenerAdded = false;
let activeCarAudio: HTMLAudioElement | null = null;

function stopCarSound(): void {
  if (!activeCarAudio) return;
  try {
    activeCarAudio.pause();
    activeCarAudio.currentTime = 0;
  } catch {
    /* ignore */
  }
  activeCarAudio = null;
}

function playCarSound(url: string, startSec = 0, volume = 0.2): void {
  try {
    stopCarSound();
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    activeCarAudio = audio;
    pendingCarSoundUrl = url;
    pendingCarSoundStartSec = Math.max(0, startSec);
    pendingCarSoundVolume = audio.volume;

    const seekAndPlay = () => {
      try {
        if (pendingCarSoundStartSec > 0) {
          audio.currentTime = pendingCarSoundStartSec;
        }
      } catch {
        /* ignore seek errors before ready */
      }
      audio.play().then(
        () => {
          pendingCarSoundAt = null;
          pendingCarSoundUrl = null;
          pendingCarSoundStartSec = 0;
        },
        (err: unknown) => {
          console.warn('[car-gift] sound blocked until user clicks the page', err);
          pendingCarSoundAt = Date.now();
          addCarGestureListener();
        },
      );
    };

    if (pendingCarSoundStartSec > 0 && audio.readyState < 1) {
      audio.addEventListener('loadedmetadata', seekAndPlay, { once: true });
      audio.load();
    } else {
      seekAndPlay();
    }
  } catch (err) {
    console.warn('[car-gift] sound error', err);
  }
}

function addCarGestureListener(): void {
  if (carGestureListenerAdded) return;
  carGestureListenerAdded = true;
  const onGesture = () => {
    window.removeEventListener('pointerdown', onGesture);
    window.removeEventListener('keydown', onGesture);
    carGestureListenerAdded = false;
    if (
      pendingCarSoundUrl &&
      pendingCarSoundAt != null &&
      Date.now() - pendingCarSoundAt < SOUND_RETRY_WINDOW_MS
    ) {
      playCarSound(pendingCarSoundUrl, pendingCarSoundStartSec, pendingCarSoundVolume);
    }
    pendingCarSoundAt = null;
    pendingCarSoundUrl = null;
    pendingCarSoundStartSec = 0;
    pendingCarSoundVolume = 0.2;
  };
  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('keydown', onGesture);
}

type Phase = 'idle' | 'approach' | 'showcase' | 'exit';

interface LoadedVehicleFrames {
  approach: Texture[];
  drive: Texture[];
  exit: Texture[];
  trail: Texture[];
  smoke: Texture[];
  ice: Texture[];
}

const FRAME_MS = 90;
const DEFAULT_DURATION = 5000;
/** Fits ~67px sprites into the 194px overlay strip at a readable size when maxScale=1. */
const PRESENTATION_SCALE = 1.55;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

async function loadTextures(urls: string[]): Promise<Texture[]> {
  const out: Texture[] = [];
  for (const url of urls) {
    const tex = await Assets.load<Texture>(url);
    if (tex.source) tex.source.scaleMode = 'nearest';
    out.push(tex);
  }
  return out;
}

const frameCache = new Map<string, Promise<LoadedVehicleFrames>>();

function loadVehicleFrames(def: VehicleDefinition): Promise<LoadedVehicleFrames> {
  const cached = frameCache.get(def.id);
  if (cached) return cached;
  const promise = (async () => {
    const [approach, drive, exit, trail, smoke, ice] = await Promise.all([
      loadTextures(def.frames.approach),
      loadTextures(def.frames.drive),
      loadTextures(def.frames.exit),
      loadTextures(def.frames.trail),
      loadTextures(def.frames.smoke),
      loadTextures(def.frames.ice),
    ]);
    return { approach, drive, exit, trail, smoke, ice };
  })();
  frameCache.set(def.id, promise);
  return promise;
}

export class LuxuryCarEffect extends Container {
  private readonly car = new Sprite();
  private readonly trail = new Sprite();
  private readonly smoke = new Sprite();
  private readonly ice = new Sprite();
  private readonly nameLabel: Text;
  private frames: LoadedVehicleFrames | null = null;
  private vehicle: VehicleDefinition | null = null;

  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private animElapsed = 0;
  private frameIndex = 0;
  private totalElapsed = 0;
  private durationMs = DEFAULT_DURATION;
  private maxScale = 1;
  private presentationScale = PRESENTATION_SCALE;
  private effectsEnabled = true;
  private screenShakeEnabled = true;
  private soundEnabled = true;
  private shakeAmount = 0;

  private startX = 540;
  private startY = 110;
  private showcaseX = 540;
  private showcaseY = 178;
  private exitX = 1180;
  private exitY = 230;

  private readonly queue: CarGiftPlayOptions[] = [];
  private loading = false;
  private bounds: WorldBounds = { minX: 40, maxX: 1040, groundY: 184 };

  constructor() {
    super();
    this.visible = false;
    this.zIndex = 650;
    this.sortableChildren = true;

    this.trail.anchor.set(0.85, 0.55);
    this.trail.zIndex = 1;
    this.trail.visible = false;

    this.smoke.anchor.set(0.5, 0.85);
    this.smoke.zIndex = 2;
    this.smoke.visible = false;

    this.ice.anchor.set(0.5, 0.5);
    this.ice.zIndex = 4;
    this.ice.visible = false;

    this.car.anchor.set(0.5, 1);
    this.car.zIndex = 3;

    this.nameLabel = new Text({
      text: '',
      style: {
        fontFamily: 'Arial Black, Impact, Segoe UI Black, Arial, sans-serif',
        fontSize: 20,
        fontWeight: '800',
        fill: '#fffef7',
        stroke: { color: '#0b1220', width: 7 },
        align: 'center',
        dropShadow: {
          color: '#000000',
          alpha: 0.95,
          blur: 3,
          distance: 2,
          angle: Math.PI / 4,
        },
      },
    });
    this.nameLabel.anchor.set(0.5, 1);
    this.nameLabel.zIndex = 20;
    this.nameLabel.visible = false;

    this.addChild(this.trail, this.smoke, this.car, this.ice, this.nameLabel);
  }

  /** Latest shake amplitude for WorldRenderer to apply (pixels). */
  getScreenShake(): number {
    return this.phase === 'exit' && this.screenShakeEnabled ? this.shakeAmount : 0;
  }

  enqueue(options: CarGiftPlayOptions): void {
    this.queue.push(options);
    void this.kick();
  }

  private async kick(): Promise<void> {
    if (this.loading || this.phase !== 'idle') return;
    const next = this.queue.shift();
    if (!next) return;
    this.loading = true;
    try {
      await this.start(next);
    } finally {
      this.loading = false;
    }
  }

  private async start(options: CarGiftPlayOptions): Promise<void> {
    const vehicleId = options.vehicleId || getDefaultVehicleId();
    const def = getVehicle(vehicleId) ?? getVehicle(getDefaultVehicleId());
    if (!def) return;

    try {
      this.frames = await loadVehicleFrames(def);
    } catch (err) {
      console.warn('[car-gift] failed to load frames', err);
      this.phase = 'idle';
      void this.kick();
      return;
    }

    this.vehicle = def;
    this.durationMs = Math.max(2500, Math.min(12000, options.durationMs || DEFAULT_DURATION));
    this.maxScale = Math.max(0.4, Math.min(2.2, options.maxScale || 1));
    this.presentationScale =
      PRESENTATION_SCALE * Math.max(0.6, Math.min(2.2, def.presentationScale ?? 1));
    this.effectsEnabled = options.effectsEnabled !== false;
    this.screenShakeEnabled = options.screenShakeEnabled !== false;
    this.soundEnabled = options.soundEnabled !== false;

    const cx = (this.bounds.minX + this.bounds.maxX) / 2;
    const ground = this.bounds.groundY;
    const lift = def.altitudeLift ?? 0;
    this.startX = cx;
    this.startY = Math.max(36, ground - 95 - lift * 0.35);
    this.showcaseX = cx + 18;
    this.showcaseY = ground + 2 - lift;
    this.exitX = this.bounds.maxX + 180;
    this.exitY = ground + 20 - lift * 0.55;

    this.nameLabel.text = options.viewerName?.trim() || 'Gift';
    this.nameLabel.visible = false;

    this.car.texture = this.frames.approach[0] ?? this.frames.drive[0];
    this.trail.texture = this.frames.trail[0];
    this.smoke.texture = this.frames.smoke[0];
    this.ice.texture = this.frames.ice[0];

    this.x = this.startX;
    this.y = this.startY;
    this.alpha = 1;
    this.visible = true;
    const startScale = 0.2 * this.maxScale * this.presentationScale;
    this.car.scale.set(startScale);
    this.syncEffectTransforms(startScale);

    this.phase = 'approach';
    this.phaseElapsed = 0;
    this.totalElapsed = 0;
    this.animElapsed = 0;
    this.frameIndex = 0;
    this.shakeAmount = 0;
    if (this.soundEnabled && def.soundUrl) {
      playCarSound(def.soundUrl, def.soundStartSec ?? 0, def.soundVolume ?? 0.2);
    }
  }

  update(deltaMS: number, bounds: WorldBounds): void {
    this.bounds = bounds;
    if (this.phase === 'idle') {
      if (!this.loading && this.queue.length > 0) void this.kick();
      return;
    }
    if (!this.frames || !this.vehicle) return;

    this.totalElapsed += deltaMS;
    this.phaseElapsed += deltaMS;
    this.animElapsed += deltaMS;

    const approachMs = this.durationMs * 0.3;
    const showcaseMs = this.durationMs * 0.4;
    const exitMs = this.durationMs * 0.3;

    if (this.phase === 'approach') {
      const t = Math.min(1, this.phaseElapsed / approachMs);
      const e = easeOutCubic(t);
      // Sheet approach frames already grow; keep a mild extra perspective scale
      const scaleMul = (0.55 + 0.45 * e) * this.maxScale * this.presentationScale;
      this.x = this.startX + (this.showcaseX - this.startX) * e;
      this.y = this.startY + (this.showcaseY - this.startY) * e;
      this.car.scale.set(scaleMul);
      // Sync approach texture to progress (4 frames)
      if (this.frames.approach.length > 0) {
        const fi = Math.min(
          this.frames.approach.length - 1,
          Math.floor(t * this.frames.approach.length),
        );
        this.car.texture = this.frames.approach[fi];
      }
      this.nameLabel.visible = false;
      this.hideFx();
      this.syncEffectTransforms(scaleMul);
      if (t >= 1) {
        this.phase = 'showcase';
        this.phaseElapsed = 0;
        this.animElapsed = 0;
        this.frameIndex = 0;
        this.car.texture = this.frames.drive[0];
        this.car.scale.set(this.maxScale * this.presentationScale);
        this.nameLabel.visible = true;
      }
      return;
    }

    if (this.phase === 'showcase') {
      const bounce = Math.sin(this.phaseElapsed / 140) * 1.6;
      this.x = this.showcaseX;
      this.y = this.showcaseY + bounce;
      this.car.scale.set(this.maxScale * this.presentationScale);
      // Drive sheet turns front→side once, then hold the final side pose
      this.advanceDriveFramesOnce();
      this.nameLabel.visible = true;
      this.syncNameLabel();
      if (this.effectsEnabled) {
        this.ice.visible = true;
        this.advanceFx(this.ice, this.frames.ice);
        this.trail.visible = false;
        this.smoke.visible = false;
      } else {
        this.hideFx();
      }
      this.syncEffectTransforms(this.maxScale * this.presentationScale);
      if (this.phaseElapsed >= showcaseMs) {
        this.phase = 'exit';
        this.phaseElapsed = 0;
        this.animElapsed = 0;
        this.frameIndex = 0;
        this.car.texture = this.frames.exit[0];
      }
      return;
    }

    if (this.phase === 'exit') {
      const t = Math.min(1, this.phaseElapsed / exitMs);
      const e = easeInCubic(t);
      const scaleMul = this.maxScale * this.presentationScale * (1 - 0.35 * e);
      this.x = this.showcaseX + (this.exitX - this.showcaseX) * e;
      this.y = this.showcaseY + (this.exitY - this.showcaseY) * e;
      this.car.scale.set(scaleMul);
      this.advanceVehicleFrames(this.frames.exit, false);
      this.nameLabel.visible = t < 0.55;
      this.syncNameLabel();
      this.nameLabel.alpha = 1 - Math.max(0, (t - 0.35) / 0.35);
      if (this.effectsEnabled) {
        this.trail.visible = true;
        this.smoke.visible = true;
        this.ice.visible = t < 0.7;
        this.advanceFx(this.trail, this.frames.trail);
        this.advanceFx(this.smoke, this.frames.smoke);
        if (this.ice.visible) this.advanceFx(this.ice, this.frames.ice);
      } else {
        this.hideFx();
      }
      this.syncEffectTransforms(scaleMul);
      if (this.screenShakeEnabled) {
        this.shakeAmount = (1 - t) * 2.8 * Math.sin(this.phaseElapsed / 28);
      } else {
        this.shakeAmount = 0;
      }
      this.alpha = t > 0.82 ? 1 - (t - 0.82) / 0.18 : 1;
      if (t >= 1) {
        this.finish();
      }
    }
  }

  private finish(): void {
    this.visible = false;
    this.alpha = 1;
    this.shakeAmount = 0;
    this.nameLabel.visible = false;
    this.nameLabel.alpha = 1;
    this.hideFx();
    stopCarSound();
    this.phase = 'idle';
    this.phaseElapsed = 0;
    void this.kick();
  }

  private hideFx(): void {
    this.trail.visible = false;
    this.smoke.visible = false;
    this.ice.visible = false;
  }

  /** Keep the donor name readable and inside the OBS strip. */
  private syncNameLabel(): void {
    const below = this.vehicle?.nameBelow === true;
    this.nameLabel.anchor.set(0.5, below ? 0 : 1);
    // Jet canvases have bottom padding; sit just under the visible body, not under the canvas.
    const idealLocalY = below
      ? -Math.min(this.car.height * 0.38, 58) + 2
      : -Math.min(this.car.height * 0.52, 78) - 10;
    const worldY = this.y + idealLocalY;
    const minWorld = below ? 24 : 20;
    const maxWorld = Math.max(
      minWorld + 10,
      below ? this.bounds.groundY - 6 : this.bounds.groundY - 36,
    );
    this.nameLabel.y = Math.min(maxWorld, Math.max(minWorld, worldY)) - this.y;
  }

  private syncEffectTransforms(scaleMul: number): void {
    const w = this.car.width || 80;
    this.trail.scale.set(scaleMul * 0.95);
    this.trail.x = -w * 0.42;
    this.trail.y = -this.car.height * 0.35;

    this.smoke.scale.set(scaleMul * 0.85);
    this.smoke.x = -w * 0.18;
    this.smoke.y = -2;

    this.ice.scale.set(scaleMul * 0.9);
    this.ice.x = w * 0.05;
    this.ice.y = -this.car.height * 0.55;
  }

  private advanceVehicleFrames(list: Texture[], loop: boolean): void {
    if (list.length === 0) return;
    while (this.animElapsed >= FRAME_MS) {
      this.animElapsed -= FRAME_MS;
      if (this.frameIndex < list.length - 1) {
        this.frameIndex++;
      } else if (loop) {
        this.frameIndex = 0;
      }
      this.car.texture = list[this.frameIndex];
    }
  }

  private advanceDriveFramesOnce(): void {
    if (!this.frames || this.frames.drive.length === 0) return;
    const list = this.frames.drive;
    while (this.animElapsed >= FRAME_MS) {
      this.animElapsed -= FRAME_MS;
      if (this.frameIndex < list.length - 1) {
        this.frameIndex++;
        this.car.texture = list[this.frameIndex];
      }
      // stay on last frame (side pose) for the rest of showcase
    }
  }

  private advanceFx(sprite: Sprite, list: Texture[]): void {
    if (list.length === 0) return;
    const idx = Math.floor(this.phaseElapsed / FRAME_MS) % list.length;
    sprite.texture = list[idx];
  }
}
