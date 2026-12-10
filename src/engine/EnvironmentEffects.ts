import { Container, Graphics } from 'pixi.js';
import type { EnvironmentEffectConfig } from '@/worlds/types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export class EnvironmentEffects extends Container {
  private particles: Particle[] = [];
  private readonly gfx = new Graphics();
  private configs: EnvironmentEffectConfig[] = [];
  private viewWidth = 1080;
  private viewHeight = 194;

  constructor() {
    super();
    this.addChild(this.gfx);
  }

  setSize(width: number, height: number): void {
    this.viewWidth = width;
    this.viewHeight = height;
  }

  setEffects(effects: EnvironmentEffectConfig[]): void {
    this.configs = effects.filter((e) => e.enabled);
    this.rebuild();
  }

  private rebuild(): void {
    this.particles = [];
    for (const cfg of this.configs) {
      const count = Math.max(0, Math.floor(cfg.density));
      for (let i = 0; i < count; i++) {
        this.particles.push(this.spawn(cfg));
      }
    }
  }

  private spawn(cfg: EnvironmentEffectConfig): Particle {
    const isSnow = cfg.type === 'snow' || cfg.type === 'leaves';
    const isRain = cfg.type === 'rain';
    return {
      x: Math.random() * this.viewWidth,
      y: Math.random() * this.viewHeight,
      vx: isRain ? 8 + Math.random() * 10 : (Math.random() - 0.5) * cfg.speed * 0.4,
      vy: isSnow || isRain ? cfg.speed * (0.5 + Math.random()) : (Math.random() - 0.5) * cfg.speed,
      size: isRain ? 1 + Math.random() : 1.5 + Math.random() * 2.5,
      alpha: cfg.opacity * (0.5 + Math.random() * 0.5),
    };
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    this.gfx.clear();

    let index = 0;
    for (const cfg of this.configs) {
      const color = cfg.color ?? '#ffffff';
      const count = Math.max(0, Math.floor(cfg.density));
      for (let i = 0; i < count; i++) {
        const p = this.particles[index++];
        if (!p) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (cfg.type === 'snow' || cfg.type === 'leaves') {
          p.x += Math.sin((p.y + performance.now() * 0.001) * 0.05) * 8 * dt;
        }

        if (p.y > this.viewHeight + 4) {
          p.y = -4;
          p.x = Math.random() * this.viewWidth;
        }
        if (p.y < -8) p.y = this.viewHeight + 4;
        if (p.x > this.viewWidth + 4) p.x = -4;
        if (p.x < -4) p.x = this.viewWidth + 4;

        this.gfx.circle(p.x, p.y, p.size);
        this.gfx.fill({ color, alpha: p.alpha });
      }
    }
  }
}
