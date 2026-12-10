import { Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { SceneLayerConfig, WorldDefinition } from '@/worlds/types';
import { EnvironmentEffects } from './EnvironmentEffects';

const ASSET_REV = '10';

export class SceneManager {
  readonly root = new Container();
  readonly characterLayer = new Container();
  private readonly effects = new EnvironmentEffects();
  private layerNodes = new Map<string, Container>();
  private world: WorldDefinition | null = null;
  private timeMs = 0;
  private loadToken = 0;

  async load(world: WorldDefinition, width: number, height: number): Promise<void> {
    const token = ++this.loadToken;
    this.world = world;
    this.root.removeChildren();
    this.layerNodes.clear();
    this.characterLayer.removeChildren();

    const sorted = [...world.layers].sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of sorted) {
      if (layer.kind === 'characters') {
        this.characterLayer.zIndex = layer.zIndex;
        this.characterLayer.sortableChildren = true;
        this.root.addChild(this.characterLayer);
        this.layerNodes.set(layer.id, this.characterLayer);
        continue;
      }
      if (layer.kind === 'effects') {
        this.effects.zIndex = layer.zIndex;
        this.effects.setSize(width, height);
        this.effects.setEffects(world.effects);
        this.root.addChild(this.effects);
        this.layerNodes.set(layer.id, this.effects);
        continue;
      }
      const node = await this.buildLayer(layer, width, height);
      if (token !== this.loadToken) return;
      node.zIndex = layer.zIndex;
      this.root.addChild(node);
      this.layerNodes.set(layer.id, node);
    }
    this.root.sortableChildren = true;
  }

  private async buildLayer(
    layer: SceneLayerConfig,
    width: number,
    height: number,
  ): Promise<Container> {
    const container = new Container();
    container.visible = layer.visible !== false;
    container.alpha = layer.opacity ?? 1;
    container.x = layer.x ?? 0;
    container.y = layer.y ?? 0;
    container.scale.set(layer.scale ?? 1);

    if (layer.image) {
      const url = layer.image.includes('?')
        ? `${layer.image}&v=${ASSET_REV}`
        : `${layer.image}?v=${ASSET_REV}`;
      try {
        const texture = await Assets.load<Texture>(url);
        texture.source.scaleMode = 'nearest';
        const sprite = new Sprite(texture);
        sprite.width = width;
        sprite.height = height;
        container.addChild(sprite);
        return container;
      } catch (err) {
        console.warn(`[scene] failed to load layer image ${layer.image}`, err);
      }
    }

    const g = new Graphics();
    if (layer.gradient) {
      g.rect(0, 0, width, height);
      g.fill(layer.gradient[0]);
      g.rect(0, height * 0.45, width, height * 0.55);
      g.fill({ color: layer.gradient[1], alpha: 0.85 });
    } else if (layer.fill) {
      const h =
        layer.kind === 'ground' || layer.kind === 'foreground'
          ? Math.max(20, height - (layer.y ?? 0))
          : layer.kind === 'distant' || layer.kind === 'main'
            ? 120
            : height;
      if (layer.kind === 'distant' || layer.kind === 'main') {
        this.drawHills(g, width, h, layer.fill, layer.kind === 'main' ? 18 : 28);
      } else {
        g.rect(0, 0, width, h);
        g.fill(layer.fill);
      }
    }

    container.addChild(g);
    return container;
  }

  private drawHills(g: Graphics, width: number, h: number, color: string, peak: number): void {
    g.moveTo(0, h);
    for (let x = 0; x <= width; x += 24) {
      const y = h - peak - Math.abs(Math.sin(x * 0.01) * peak) - (x % 48 === 0 ? 10 : 0);
      g.lineTo(x, y);
    }
    g.lineTo(width, h);
    g.closePath();
    g.fill(color);

    for (let x = 16; x < width; x += 40) {
      const y = h - peak * 0.5 - ((x * 7) % 17);
      g.rect(x, y, 8, 8);
      g.fill({ color, alpha: 0.7 });
    }
  }

  update(dtMs: number): void {
    this.timeMs += dtMs;
    this.effects.update(dtMs);

    if (!this.world) return;
    for (const layer of this.world.layers) {
      const node = this.layerNodes.get(layer.id);
      if (!node || layer.kind === 'characters' || layer.kind === 'effects') continue;
      const anim = layer.animation;
      if (anim?.type === 'drift') {
        const t = this.timeMs / 1000;
        node.x = (layer.x ?? 0) + Math.sin(t * 0.15) * (anim.driftX ?? 0);
        node.y = (layer.y ?? 0) + Math.cos(t * 0.12) * (anim.driftY ?? 0);
      }
    }
  }

  getBounds() {
    return this.world?.bounds ?? { minX: 40, maxX: 1040, groundY: 184 };
  }

  getWorldId(): string | null {
    return this.world?.id ?? null;
  }
}
