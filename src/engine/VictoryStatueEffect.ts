import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { WorldBounds } from '@/worlds/types';

const FRAME_COUNT = 12;
const FRAME_BASE = '/assets/props/victory_statue';
const RISE_FRAME_MS = 110; // ~9 fps for smooth summon rise
const SPARKLE_FRAME_MS = 260; // sparkle toggle on last frames
const FADE_MS = 800;
const TARGET_HEIGHT = 198;

type Phase = 'idle' | 'rising' | 'holding' | 'fading';

let cachedFrames: Texture[] | null = null;
let loadingPromise: Promise<Texture[]> | null = null;

async function loadStatueFrames(): Promise<Texture[]> {
  if (cachedFrames) return cachedFrames;
  if (!loadingPromise) {
    loadingPromise = (async () => {
      const frames: Texture[] = [];
      for (let i = 0; i < FRAME_COUNT; i++) {
        const url = `${FRAME_BASE}/frame_${String(i).padStart(2, '0')}.png`;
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

export class VictoryStatueEffect extends Container {
  private sprite: Sprite | null = null;
  private frames: Texture[] = [];
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private animElapsed = 0;
  private frameIndex = 0;
  private baseScale = 0.77;

  constructor() {
    super();
    this.visible = false;
    this.zIndex = 510;
  }

  async setActive(active: boolean, bounds: WorldBounds): Promise<void> {
    if (!active) {
      if (this.phase === 'rising' || this.phase === 'holding') {
        this.phase = 'fading';
        this.phaseElapsed = 0;
      }
      return;
    }

    if (this.frames.length === 0) {
      try {
        this.frames = await loadStatueFrames();
      } catch {
        return;
      }
    }

    if (!this.sprite && this.frames.length > 0) {
      const sp = new Sprite(this.frames[0]);
      sp.anchor.set(0.5, 1);
      const naturalH = this.frames[0].height || 223;
      this.baseScale = TARGET_HEIGHT / naturalH;
      sp.scale.set(this.baseScale);
      this.sprite = sp;
      this.addChild(sp);
    }

    if (!this.sprite) return;

    this.x = (bounds.minX + bounds.maxX) / 2;
    this.y = bounds.groundY + 26;
    this.alpha = 1;
    this.visible = true;
    this.phase = 'rising';
    this.phaseElapsed = 0;
    this.animElapsed = 0;
    this.frameIndex = 0;
    this.sprite.texture = this.frames[0];
    this.sprite.scale.set(this.baseScale);
  }

  update(deltaMS: number, bounds: WorldBounds): void {
    if (this.phase === 'idle' || !this.sprite || this.frames.length === 0) return;

    this.x = (bounds.minX + bounds.maxX) / 2;
    this.y = bounds.groundY + 26;
    this.phaseElapsed += deltaMS;

    if (this.phase === 'rising') {
      this.animElapsed += deltaMS;
      while (this.animElapsed >= RISE_FRAME_MS) {
        this.animElapsed -= RISE_FRAME_MS;
        if (this.frameIndex < this.frames.length - 1) {
          this.frameIndex++;
          this.sprite.texture = this.frames[this.frameIndex];
        } else {
          this.phase = 'holding';
          this.phaseElapsed = 0;
          this.animElapsed = 0;
          break;
        }
      }
      return;
    }

    // Hold on final pose with subtle thumbs-up sparkle toggle (frame 10 <-> 11)
    this.animElapsed += deltaMS;
    if (this.animElapsed >= SPARKLE_FRAME_MS) {
      this.animElapsed -= SPARKLE_FRAME_MS;
      this.frameIndex = this.frameIndex === 11 ? 10 : 11;
      this.sprite.texture = this.frames[this.frameIndex];
    }

    if (this.phase === 'holding') {
      // 持續停留直到實況主手動關閉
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
