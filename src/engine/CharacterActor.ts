import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { AnimationDefinition, CharacterDefinition } from '@/characters/types';
import type { CharacterState, NameplateConfig } from '@/shared/types';
import { CharacterFSM } from './CharacterFSM';
import { Nameplate } from './Nameplate';
import type { CharacterTexturePack } from './placeholderSprites';

const PARACHUTE_FRAME_COUNT = 8;
const PARACHUTE_FRAME_MS = 125;
let parachuteFramesCache: Texture[] | null = null;
let parachuteLoading: Promise<Texture[]> | null = null;

async function loadParachuteFrames(): Promise<Texture[]> {
  if (parachuteFramesCache) return parachuteFramesCache;
  if (!parachuteLoading) {
    parachuteLoading = (async () => {
      const frames: Texture[] = [];
      for (let i = 0; i < PARACHUTE_FRAME_COUNT; i++) {
        const tex = await Assets.load<Texture>(
          `/assets/props/parachute/frame_${String(i).padStart(2, '0')}.png`,
        );
        if (tex.source) tex.source.scaleMode = 'nearest';
        frames.push(tex);
      }
      parachuteFramesCache = frames;
      return frames;
    })();
  }
  return parachuteLoading;
}

export interface ActorSpawnData {
  instanceId: string;
  viewerId: string;
  displayName: string;
  customLabel?: string;
  characterId: string;
  simulated: boolean;
  x?: number;
}

export class CharacterActor extends Container {
  readonly instanceId: string;
  readonly viewerId: string;
  readonly characterId: string;
  readonly simulated: boolean;
  displayName: string;
  customLabel?: string;

  private readonly def: CharacterDefinition;
  private readonly sprite: Sprite;
  private readonly textures: CharacterTexturePack;
  private readonly fsm: CharacterFSM;
  private readonly nameplate: Nameplate;
  private animTime = 0;
  private frame = 0;
  private holdRemainingMs = 0;
  private prevAnimState: string | null = null;
  private walkSpeed: number;
  private scaleMul: number;
  private lastSeenMs = Date.now();
  private sitAfterMs = 5 * 60_000;
  private neverInactive = false;
  private customDrawOrder: number | null = null;
  private layerTier: 'normal' | 'fixed' | 'manual' | 'streamer' | 'vip' = 'normal';
  private parachuteSprite: Sprite | null = null;
  private parachuteFrames: Texture[] = [];
  private parachuting = false;
  private parachuteElapsed = 0;
  private parachuteDuration = 2400;
  private parachuteStartY = -180;
  private parachuteBaseX = 0;
  private parachutePhase = 0;
  private parachuteAnimTime = 0;
  private parachuteFrame = 0;
  private victoryHoldSit = false;

  constructor(
    def: CharacterDefinition,
    data: ActorSpawnData,
    nameplateConfig: NameplateConfig,
    walkSpeed: number,
    scaleMul: number,
    textures: CharacterTexturePack,
  ) {
    super();
    this.def = def;
    this.instanceId = data.instanceId;
    this.viewerId = data.viewerId;
    this.characterId = data.characterId;
    this.simulated = data.simulated;
    this.displayName = data.displayName;
    this.customLabel = data.customLabel;
    this.walkSpeed = walkSpeed;
    this.scaleMul = scaleMul;

    this.textures = textures;
    this.zIndex = def.drawOrder ?? 0;
    this.sprite = new Sprite(this.textures.idle[0]);
    this.sprite.anchor.set(def.anchor.x, def.anchor.y);
    this.sprite.scale.set(def.scale * scaleMul);
    this.addChild(this.sprite);

    this.nameplate = new Nameplate(nameplateConfig);
    this.nameplate.setText(data.displayName, data.customLabel);
    this.syncNameplateY();
    this.addChild(this.nameplate);

    this.fsm = new CharacterFSM({
      hasEmote: (textures.emote?.length ?? 0) > 0 && Boolean(def.animations.emote),
    });
    this.x = data.x ?? 200;
  }

  get state() {
    return this.fsm.state;
  }

  /** 目前走路目標（若有），供其他角色錯開停點。 */
  get walkTargetX(): number | null {
    return this.fsm.targetX;
  }

  /** 坐下中（閒置或測試強制坐下）：不擋路，其他角色可直接走過、也不會推它。 */
  get isSitting(): boolean {
    return this.fsm.state === 'SIT';
  }

  setNameplateConfig(config: NameplateConfig): void {
    this.nameplate.setConfig(config);
    this.nameplate.setText(this.displayName, this.customLabel);
    this.syncNameplateY();
  }

  setMotionParams(walkSpeed: number, scaleMul: number): void {
    this.walkSpeed = walkSpeed;
    this.scaleMul = scaleMul;
    this.sprite.scale.set(this.def.scale * scaleMul);
    this.syncNameplateY();
  }

  /** 閒置坐下／恢復活動自動站走 emote。 */
  setInactiveSit(on: boolean): void {
    this.fsm.setInactiveSit(on);
  }

  /** Dashboard 測試強制姿勢。 */
  setPoseOverride(pose: CharacterState | null): void {
    this.fsm.setPoseOverride(pose);
  }

  setVictoryHoldSit(hold: boolean): void {
    this.victoryHoldSit = hold;
    if (!hold) {
      this.parachuting = false;
      if (this.parachuteSprite) this.parachuteSprite.visible = false;
    }
  }

  async startParachuteDrop(targetX?: number, facing?: 1 | -1): Promise<void> {
    if (this.parachuteFrames.length === 0) {
      try {
        this.parachuteFrames = await loadParachuteFrames();
      } catch {
        return;
      }
    }
    if (this.destroyed || this.parachuteFrames.length === 0) return;

    if (!this.parachuteSprite) {
      const sp = new Sprite(this.parachuteFrames[0]);
      sp.anchor.set(0.5, 1);
      this.parachuteSprite = sp;
      this.addChildAt(sp, 0);
    }

    if (typeof targetX === 'number') {
      this.x = targetX;
    }
    if (facing) {
      this.fsm.facing = facing;
    }

    this.parachuting = true;
    this.parachuteElapsed = 0;
    this.parachuteDuration = 6500 + Math.random() * 1500;
    this.parachuteStartY = 55 + Math.random() * 25;
    this.parachuteBaseX = this.x;
    this.parachutePhase = Math.random() * Math.PI * 2;
    this.parachuteAnimTime = 0;
    this.parachuteFrame = 0;
    this.parachuteSprite.visible = true;
    this.parachuteSprite.texture = this.parachuteFrames[0];
  }

  private syncZIndex(): void {
    const baseOrder = this.customDrawOrder ?? this.def.drawOrder ?? 0;
    // 圖層順序：vip(me)=400 > streamer(主播常駐)=300 > manual(手動)=200 > fixed(@固定)=100+ > normal(一般)=1..89
    if (this.layerTier === 'vip' || this.def.id === 'purple_shark_01') {
      this.zIndex = 400;
    } else if (this.layerTier === 'streamer' || this.neverInactive) {
      this.zIndex = 300;
    } else if (this.layerTier === 'manual') {
      this.zIndex = 200;
    } else if (this.layerTier === 'fixed') {
      this.zIndex = 100 + Math.min(89, baseOrder) * 0.01;
    } else {
      this.zIndex = Math.min(89, baseOrder);
    }
  }

  setLayerTier(tier?: 'normal' | 'fixed' | 'manual' | 'streamer' | 'vip'): void {
    this.layerTier = tier ?? 'normal';
    this.syncZIndex();
  }

  setDrawOrder(order: number | null): void {
    this.customDrawOrder = order;
    this.syncZIndex();
  }

  /** 同步伺服器最後活動時間；每幀依 sitAfterMs 決定是否坐下。 */
  setActivityClock(lastSeenMs: number, sitAfterMs: number, neverInactive = false): void {
    this.lastSeenMs = lastSeenMs;
    this.sitAfterMs = Math.max(0, sitAfterMs);
    this.neverInactive = neverInactive;
    this.syncZIndex();
    this.refreshInactiveSit();
  }

  private refreshInactiveSit(): void {
    if (this.neverInactive) {
      this.fsm.setInactiveSit(false);
      return;
    }
    this.fsm.setInactiveSit(Date.now() - this.lastSeenMs >= this.sitAfterMs);
  }

  private syncNameplateY(): void {
    // Anchor is feet; name sits just under the feet.
    this.nameplate.y = this.nameplate.offsetY;
  }

  /** 站立間距（像素）；太近會推開或改走。 */
  private static readonly MIN_STAND_SEP = 110;
  private static readonly SEPARATION_SPEED = 36;

  private keepStandingClear(
    dtMs: number,
    bounds: { minX: number; maxX: number },
    peers: CharacterActor[],
    avoidXs: number[],
  ): void {
    const minSep = CharacterActor.MIN_STAND_SEP;
    let nearest: CharacterActor | null = null;
    let nearestDist = Infinity;
    let force = 0;

    for (const o of peers) {
      const dx = this.x - o.x;
      const dist = Math.abs(dx);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = o;
      }
      if (dist >= minSep) continue;
      if (dist < 1) {
        force += this.instanceId > o.instanceId ? 1 : -1;
      } else {
        force += Math.sign(dx) * ((minSep - dist) / minSep);
      }
    }

    if (!nearest || nearestDist >= minSep) return;

    // 站著太近：走開找空位；坐下／交會則輕推分開
    if (this.fsm.state === 'IDLE' && nearestDist < minSep * 0.85) {
      this.fsm.pickWalkTarget(bounds.minX, bounds.maxX, this.x, avoidXs, minSep);
      return;
    }

    const push =
      force * CharacterActor.SEPARATION_SPEED * (dtMs / 1000);
    if (Math.abs(push) < 0.01) return;
    this.x = Math.min(bounds.maxX, Math.max(bounds.minX, this.x + push));
  }

  update(
    dtMs: number,
    bounds: { minX: number; maxX: number; groundY: number },
    others: CharacterActor[],
  ): void {
    // 坐下的角色不算障礙：不避開它的位置、也不推擠它
    const peers = others.filter((o) => o !== this && !o.isSitting);
    const avoidXs = peers.flatMap((o) => {
      const xs = [o.x];
      if (o.walkTargetX != null) xs.push(o.walkTargetX);
      return xs;
    });

    this.refreshInactiveSit();
    this.fsm.update(dtMs, this.x, bounds, avoidXs);

    // 站太近：站／emote 時被擠就走開；否則輕推分開（自己坐下時不動）
    if (!this.isSitting) {
      this.keepStandingClear(dtMs, bounds, peers, avoidXs);
    }

    if (this.parachuting) {
      this.parachuteElapsed += dtMs;
      const t = Math.min(1, this.parachuteElapsed / this.parachuteDuration);
      const groundY = bounds.groundY + this.def.groundOffset;
      // 緩慢飄落 + 左右輕微擺盪
      this.y = this.parachuteStartY + (groundY - this.parachuteStartY) * t;
      const sway = Math.sin(this.parachuteElapsed / 320 + this.parachutePhase) * 18 * (1 - t);
      this.x = Math.min(bounds.maxX, Math.max(bounds.minX, this.parachuteBaseX + sway));

      // 空中固定使用 sit 姿勢
      const baseScale = this.def.scale * this.scaleMul;
      const sitScale = baseScale * (this.def.sitScale ?? 1);
      this.sprite.scale.y = sitScale;
      this.sprite.scale.x = sitScale * this.fsm.facing;
      const sitFrames = this.textures.sit.length > 0 ? this.textures.sit : this.textures.idle;
      if (sitFrames.length > 0) {
        this.sprite.texture = sitFrames[0];
      }

      // 更新降落傘 8 幀動畫與位置
      if (this.parachuteSprite && this.parachuteFrames.length > 0) {
        this.parachuteAnimTime += dtMs;
        while (this.parachuteAnimTime >= PARACHUTE_FRAME_MS) {
          this.parachuteAnimTime -= PARACHUTE_FRAME_MS;
          this.parachuteFrame = (this.parachuteFrame + 1) % this.parachuteFrames.length;
        }
        this.parachuteSprite.texture = this.parachuteFrames[this.parachuteFrame];
        const targetChuteH = 88 * this.scaleMul;
        const naturalH = this.parachuteFrames[0].height || 232;
        this.parachuteSprite.scale.set(targetChuteH / naturalH);
        this.parachuteSprite.y = -46 * baseScale;
      }

      if (t >= 1) {
        this.parachuting = false;
        this.y = groundY;
        if (this.parachuteSprite) this.parachuteSprite.visible = false;
      }
      return;
    }

    if (this.victoryHoldSit) {
      this.y = bounds.groundY + this.def.groundOffset;
      this.sprite.y = this.def.sitOffsetY ?? 0;
      const baseScale = this.def.scale * this.scaleMul;
      const sitScale = baseScale * (this.def.sitScale ?? 1);
      this.sprite.scale.y = sitScale;
      this.sprite.scale.x = sitScale * this.fsm.facing;
      const sitFrames = this.textures.sit.length > 0 ? this.textures.sit : this.textures.idle;
      if (sitFrames.length > 0) {
        this.animTime += dtMs;
        const fps = this.def.animations.sit.fps || 3;
        const frameDuration = 1000 / fps;
        if (this.animTime >= frameDuration) {
          this.animTime -= frameDuration;
          this.frame = (this.frame + 1) % sitFrames.length;
        }
        this.sprite.texture = sitFrames[this.frame % sitFrames.length];
      }
      return;
    }

    const emoteY =
      this.fsm.state === 'EMOTE' ? (this.def.emoteOffsetY ?? 0) : 0;
    this.y = bounds.groundY + this.def.groundOffset + emoteY;
    this.sprite.y = this.fsm.state === 'SIT' ? (this.def.sitOffsetY ?? 0) : 0;

    // 可穿身，但停點會錯開（見 FSM avoidXs）
    if (this.fsm.state === 'WALK' && this.fsm.targetX != null) {
      const dir = Math.sign(this.fsm.targetX - this.x) || this.fsm.facing;
      this.fsm.facing = dir >= 0 ? 1 : -1;
      const dx = dir * this.walkSpeed * (dtMs / 1000);
      this.x += dx;
      this.x = Math.min(bounds.maxX, Math.max(bounds.minX, this.x));
      this.fsm.arriveIfNeeded(this.x);
    }

    const animState = this.fsm.resolveAnimState({
      IDLE: this.textures.idle.length > 0,
      WALK: this.textures.walk.length > 0,
      SIT: this.textures.sit.length > 0,
      EMOTE: this.textures.emote.length > 0,
    });

    const animKey =
      animState === 'WALK'
        ? 'walk'
        : animState === 'SIT'
          ? 'sit'
          : animState === 'EMOTE'
            ? 'emote'
            : 'idle';

    const frames = this.textures[animKey];
    const animDef: AnimationDefinition =
      animKey === 'emote'
        ? (this.def.animations.emote ?? { frames: frames.length, fps: 8, loop: false })
        : this.def.animations[animKey];
    const fps = animDef.fps;

    const baseScale = this.def.scale * this.scaleMul;
    if (animState === 'EMOTE') {
      // 正面 emote 放大，且不左右翻轉
      const emoteScale = baseScale * (this.def.emoteScale ?? 1);
      this.sprite.scale.set(emoteScale, emoteScale);
    } else if (animState === 'SIT') {
      const sitScale = baseScale * (this.def.sitScale ?? 1);
      this.sprite.scale.y = sitScale;
      this.sprite.scale.x = sitScale * this.fsm.facing;
    } else {
      this.sprite.scale.y = baseScale;
      this.sprite.scale.x = baseScale * this.fsm.facing;
    }

    // 必須用「實際播放的動畫」判斷切換，不能拿 FSM state 比（否則會每幀重播站姿第 0 幀）
    if (animKey !== this.prevAnimState) {
      this.prevAnimState = animKey;
      this.animTime = 0;
      this.frame = 0;
      this.holdRemainingMs = -1;
    }

    const onLastFrame = !animDef.loop && this.frame >= frames.length - 1;

    if (animState === 'EMOTE' && onLastFrame) {
      // holdRemainingMs: -1 = 尚未開始停留；>=0 = 剩餘停留時間
      if (this.holdRemainingMs < 0) {
        this.holdRemainingMs = animDef.holdMs ?? 0;
      } else {
        this.holdRemainingMs -= dtMs;
      }
      this.sprite.texture = frames[frames.length - 1] ?? frames[0];
      if (this.holdRemainingMs <= 0) {
        this.holdRemainingMs = -1;
        this.fsm.finishEmote();
        if (this.fsm.state === 'EMOTE') {
          this.frame = 0;
          this.animTime = 0;
        }
      }
      return;
    }

    this.animTime += dtMs;
    const frameDuration = 1000 / Math.max(fps, 0.1);
    while (this.animTime >= frameDuration) {
      this.animTime -= frameDuration;
      if (animDef.loop) {
        this.frame = (this.frame + 1) % frames.length;
      } else if (this.frame < frames.length - 1) {
        this.frame += 1;
      }
    }
    this.sprite.texture = frames[this.frame] ?? frames[0];
  }
}
