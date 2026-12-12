import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { WorldBounds } from '@/worlds/types';

const FRAME_COUNT = 16;
const FRAME_BASE = '/assets/props/airdrop';
const CUSTOM_SOUND_URL = '/assets/props/airdrop/airdrop.mp3?v=3';
const SOUND_RETRY_WINDOW_MS = 15_000;
const DROP_MS = 750;
const SMOKE_HOLD_MS = 5_000;
const FADE_MS = 800;
const FRAME_MS = 100; // 10 fps
const TARGET_HEIGHT = 230;

let pendingSoundAt: number | null = null;
let gestureListenerAdded = false;

function playAirdropSound(): void {
  try {
    const audio = new Audio(CUSTOM_SOUND_URL);
    audio.volume = 0.8;
    audio.play().then(
      () => {
        pendingSoundAt = null;
      },
      (err: unknown) => {
        // 瀏覽器自動播放限制：頁面重新整理後未點擊過就會被擋。
        // 記住這次空投，等使用者第一次點擊頁面時補播（OBS 內通常不受限制）。
        console.warn('[airdrop] sound blocked until user clicks the page', err);
        pendingSoundAt = Date.now();
        addGestureListener();
      },
    );
  } catch (err) {
    console.warn('[airdrop] sound error', err);
  }
}

function addGestureListener(): void {
  if (gestureListenerAdded) return;
  gestureListenerAdded = true;
  const onGesture = () => {
    window.removeEventListener('pointerdown', onGesture);
    window.removeEventListener('keydown', onGesture);
    gestureListenerAdded = false;
    if (pendingSoundAt != null && Date.now() - pendingSoundAt < SOUND_RETRY_WINDOW_MS) {
      playAirdropSound();
    }
    pendingSoundAt = null;
  };
  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('keydown', onGesture);
}

type Phase = 'idle' | 'dropping' | 'smoking' | 'fading';

let cachedFrames: Texture[] | null = null;
let loadingPromise: Promise<Texture[]> | null = null;

async function loadAirdropFrames(): Promise<Texture[]> {
  if (cachedFrames) return cachedFrames;
  if (!loadingPromise) {
    loadingPromise = (async () => {
      const frames: Texture[] = [];
      for (let i = 0; i < FRAME_COUNT; i++) {
        const url = `${FRAME_BASE}/frame_${String(i).padStart(2, '0')}.png?v=3`;
        const tex = await Assets.load<Texture>(url);
        if (tex.source) tex.source.scaleMode = 'nearest';
        frames.push(tex);
      }
      cachedFrames = frames;
      return frames;
    })();
  }
  return loadingPromise;
}

export class AirdropEffect extends Container {
  private sprite: Sprite | null = null;
  private frames: Texture[] = [];
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private animElapsed = 0;
  private frameIndex = 0;
  private baseScale = 0.58;
  private holdIndefinitely = false;
  private targetX: number | null = null;
  private soundEnabled = true;

  constructor() {
    super();
    this.visible = false;
    this.zIndex = 500;
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
  }

  async setVictoryHold(active: boolean, bounds: WorldBounds): Promise<void> {
    this.holdIndefinitely = active;
    if (active) {
      await this.trigger(bounds, true);
    } else if (this.phase === 'dropping' || this.phase === 'smoking') {
      this.phase = 'fading';
      this.phaseElapsed = 0;
    }
  }

  async trigger(bounds: WorldBounds, keepHolding = false): Promise<void> {
    if (!keepHolding) {
      this.holdIndefinitely = false;
    }
    if (this.frames.length === 0) {
      try {
        this.frames = await loadAirdropFrames();
      } catch {
        return;
      }
    }

    if (!this.sprite && this.frames.length > 0) {
      const sp = new Sprite(this.frames[0]);
      sp.anchor.set(0.5, 1);
      const naturalH = this.frames[0].height || 270;
      this.baseScale = TARGET_HEIGHT / naturalH;
      sp.scale.set(this.baseScale);
      this.sprite = sp;
      this.addChild(sp);
    }

    if (!this.sprite) return;

    const safeMinX = bounds.minX + 58;
    const safeMaxX = Math.max(safeMinX, bounds.maxX - 58);
    // 勝利雕像空投固定在右側（避免擋到中間雕像）；送禮空投隨機落在畫面內
    this.targetX = keepHolding
      ? safeMaxX
      : safeMinX + Math.random() * (safeMaxX - safeMinX);
    this.x = this.targetX;
    this.y = -20;
    this.alpha = 1;
    this.visible = true;
    this.phase = 'dropping';
    this.phaseElapsed = 0;
    this.animElapsed = 0;
    this.frameIndex = 0;
    this.sprite.texture = this.frames[0];
    this.sprite.scale.set(this.baseScale);
    if (this.soundEnabled) playAirdropSound();
  }

  update(deltaMS: number, bounds: WorldBounds): void {
    if (this.phase === 'idle' || !this.sprite || this.frames.length === 0) return;

    const safeMinX = bounds.minX + 58;
    const safeMaxX = Math.max(safeMinX, bounds.maxX - 58);
    const targetX =
      this.targetX != null
        ? Math.min(safeMaxX, Math.max(safeMinX, this.targetX))
        : safeMaxX;
    const groundY = bounds.groundY + 2;
    this.x = targetX;
    this.phaseElapsed += deltaMS;

    if (this.phase === 'dropping') {
      const t = Math.min(1, this.phaseElapsed / DROP_MS);
      // Ease-in gravity with slight bounce at end
      const eased = t < 0.85 ? Math.pow(t / 0.85, 2) : 1 - Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.06;
      this.y = -20 + (groundY + 20) * eased;
      if (t >= 1) {
        this.y = groundY;
        this.phase = 'smoking';
        this.phaseElapsed = 0;
        this.animElapsed = 0;
        this.frameIndex = 0;
      }
      return;
    }

    // Advance smoke animation (play 0..15, then loop 10..15)
    this.animElapsed += deltaMS;
    while (this.animElapsed >= FRAME_MS) {
      this.animElapsed -= FRAME_MS;
      if (this.frameIndex < this.frames.length - 1) {
        this.frameIndex++;
      } else {
        this.frameIndex = 10;
      }
      this.sprite.texture = this.frames[this.frameIndex];
    }

    this.y = groundY;

    if (this.phase === 'smoking') {
      if (!this.holdIndefinitely && this.phaseElapsed >= SMOKE_HOLD_MS) {
        this.phase = 'fading';
        this.phaseElapsed = 0;
      }
      return;
    }

    if (this.phase === 'fading') {
      const t = Math.min(1, this.phaseElapsed / FADE_MS);
      this.alpha = 1 - t;
      if (t >= 1) {
        this.visible = false;
        this.alpha = 1;
        this.phase = 'idle';
      }
    }
  }
}
