import { Container, Text } from 'pixi.js';
import type { NameplateConfig } from '@/shared/types';

function applyStyle(text: Text, config: NameplateConfig): void {
  text.style.fontFamily = config.fontFamily;
  text.style.fontSize = config.fontSize;
  text.style.fontWeight = '800';
  text.style.fill = config.fill;
  text.style.stroke = { color: config.stroke, width: config.strokeThickness };
  text.style.align = 'center';
  // 直播壓縮後細字會糊：陰影幫忙跟背景分離
  text.style.dropShadow = {
    color: '#000000',
    alpha: 0.85,
    blur: 2,
    distance: 2,
    angle: Math.PI / 4,
  };
}

export class Nameplate extends Container {
  private readonly labelText: Text;
  private config: NameplateConfig;

  constructor(config: NameplateConfig) {
    super();
    this.config = config;
    this.labelText = new Text({
      text: '',
      style: {
        fontFamily: config.fontFamily,
        fontSize: config.fontSize,
        fontWeight: '800',
        fill: config.fill,
        stroke: { color: config.stroke, width: config.strokeThickness },
        align: 'center',
        dropShadow: {
          color: '#000000',
          alpha: 0.85,
          blur: 2,
          distance: 2,
          angle: Math.PI / 4,
        },
      },
    });
    // 腳邊：文字底對齊停點，往上長（不會掉出畫面底部）
    this.labelText.anchor.set(0.5, 1);
    this.addChild(this.labelText);
    this.visible = config.visible;
  }

  setConfig(config: NameplateConfig): void {
    this.config = config;
    applyStyle(this.labelText, config);
    this.visible = config.visible;
  }

  get offsetY(): number {
    return this.config.offsetY;
  }

  setText(name: string, customLabel?: string): void {
    const raw = customLabel?.trim() ? `${name} · ${customLabel}` : name;
    const truncated =
      raw.length > this.config.maxChars ? `${raw.slice(0, this.config.maxChars - 1)}…` : raw;
    this.labelText.text = truncated;
  }
}
