import type { CharacterState } from '@/shared/types';

export interface FsmConfig {
  idleMinMs: number;
  idleMaxMs: number;
  /** Probability of emote when leaving idle (only if character has emote). */
  emoteChance: number;
  /** 非 emote 時改去走路的機率；其餘繼續站著（站 > 走）。 */
  walkChance: number;
  /** 開始走路後持續移動的時長（可換目標，不是只走一步）。 */
  walkMinMs: number;
  walkMaxMs: number;
}

const DEFAULT_FSM: FsmConfig = {
  idleMinMs: 400,
  idleMaxMs: 1400,
  emoteChance: 0.12,
  walkChance: 0.72,
  walkMinMs: 2800,
  walkMaxMs: 7000,
};

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class CharacterFSM {
  state: CharacterState = 'IDLE';
  private timerMs = 0;
  private readonly config: FsmConfig;
  private readonly hasEmote: boolean;
  /** 閒置模式：只坐下，不自動走／emote。 */
  private inactiveSit = false;
  /** Dashboard 測試強制姿勢；優先於閒置／自動。 */
  private poseOverride: CharacterState | null = null;
  /** 連續站著次數；太多次就出去走一段，避免全場呆站。 */
  private standStreak = 0;
  /** 這一段走路還剩多少時間（到點可換目標，時限內持續走）。 */
  private walkRemainingMs = 0;
  targetX: number | null = null;
  facing: 1 | -1 = 1;

  constructor(options: { hasEmote?: boolean; config?: Partial<FsmConfig> } = {}) {
    this.config = { ...DEFAULT_FSM, ...options.config };
    this.hasEmote = Boolean(options.hasEmote);
    this.resetIdleTimer();
  }

  private resetIdleTimer(): void {
    this.timerMs = randBetween(this.config.idleMinMs, this.config.idleMaxMs);
  }

  private beginWalkPeriod(): void {
    if (this.walkRemainingMs <= 0) {
      this.walkRemainingMs = randBetween(
        this.config.walkMinMs,
        this.config.walkMaxMs,
      );
    }
  }

  /**
   * 選走路目標：避開擁擠點；偏好走遠一點，好讓「走一段時間」而不是挪一步。
   */
  pickWalkTarget(
    minX: number,
    maxX: number,
    currentX: number,
    avoidXs: number[] = [],
    minSep = 120,
  ): void {
    this.beginWalkPeriod();
    const span = Math.max(1, maxX - minX);
    const minDist = Math.min(160, span * 0.22);
    const maxDist = Math.min(420, Math.max(minDist + 40, span * 0.55));
    let best: number | null = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 24; attempt++) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      let next =
        currentX + dir * randBetween(minDist, maxDist);
      next = Math.min(maxX, Math.max(minX, next));
      // 貼邊就改走另一側
      if (Math.abs(next - currentX) < minDist * 0.7) {
        next = currentX - dir * randBetween(minDist, maxDist);
        next = Math.min(maxX, Math.max(minX, next));
      }

      let score = Math.abs(next - currentX);
      let blocked = false;
      for (const ox of avoidXs) {
        const d = Math.abs(next - ox);
        if (d < minSep) {
          blocked = true;
          score -= (minSep - d) * 4;
        } else {
          score += Math.min(50, d * 0.12);
        }
      }
      if (!blocked && score > bestScore) {
        bestScore = score;
        best = next;
      } else if (best == null || score > bestScore) {
        bestScore = score;
        best = next;
      }
    }

    this.targetX = best ?? minX + Math.random() * span;
    this.facing = this.targetX >= currentX ? 1 : -1;
    this.state = 'WALK';
  }

  /** Dashboard 測試：強制站／走／坐／emote；null 恢復自動。 */
  setPoseOverride(pose: CharacterState | null): void {
    this.poseOverride = pose;
    if (!pose) {
      this.state = 'IDLE';
      this.targetX = null;
      this.resetIdleTimer();
      return;
    }
    if (pose === 'WALK') {
      this.targetX = null;
      this.state = 'WALK';
      return;
    }
    this.targetX = null;
    this.state = pose;
    this.timerMs = 0;
  }

  /** 閒置 → 坐下；恢復活動 → 站起來繼續自動行為。 */
  setInactiveSit(on: boolean): void {
    if (this.poseOverride) return;
    if (on === this.inactiveSit) {
      if (on && this.state !== 'SIT') {
        this.targetX = null;
        this.state = 'SIT';
      }
      return;
    }
    this.inactiveSit = on;
    if (on) {
      this.targetX = null;
      this.state = 'SIT';
      this.timerMs = 0;
      return;
    }
    if (this.state === 'SIT') {
      this.state = 'IDLE';
      this.resetIdleTimer();
    }
  }

  private pickNextFromIdle(
    currentX: number,
    bounds: { minX: number; maxX: number },
    avoidXs: number[],
  ): void {
    // 平常只有站／走／emote；坐下留給閒置。
    if (this.hasEmote && Math.random() < this.config.emoteChance) {
      this.standStreak = 0;
      this.state = 'EMOTE';
      this.timerMs = 0;
      return;
    }
    // 站一次後下次一定走，避免久站
    const mustWalk = this.standStreak >= 1;
    if (mustWalk || Math.random() < this.config.walkChance) {
      this.standStreak = 0;
      this.walkRemainingMs = 0; // 開新的一段走路時段
      this.pickWalkTarget(bounds.minX, bounds.maxX, currentX, avoidXs);
      return;
    }
    this.standStreak += 1;
    this.state = 'IDLE';
    this.resetIdleTimer();
  }

  update(
    dtMs: number,
    currentX: number,
    bounds: { minX: number; maxX: number },
    avoidXs: number[] = [],
  ): CharacterState {
    if (this.poseOverride) {
      if (this.poseOverride === 'WALK') {
        if (this.state !== 'WALK' || this.targetX == null) {
          this.pickWalkTarget(bounds.minX, bounds.maxX, currentX, avoidXs);
        }
        return this.state;
      }
      this.state = this.poseOverride;
      this.targetX = null;
      return this.state;
    }

    if (this.inactiveSit) {
      this.state = 'SIT';
      this.targetX = null;
      return this.state;
    }

    this.timerMs -= dtMs;

    if (this.state === 'IDLE') {
      if (this.timerMs <= 0) {
        this.pickNextFromIdle(currentX, bounds, avoidXs);
      }
    } else if (this.state === 'WALK') {
      this.walkRemainingMs -= dtMs;
      if (this.targetX == null) {
        if (this.walkRemainingMs > 0) {
          // 時段未結束：換下一個目標繼續走
          this.pickWalkTarget(bounds.minX, bounds.maxX, currentX, avoidXs);
        } else {
          this.walkRemainingMs = 0;
          this.state = 'IDLE';
          this.resetIdleTimer();
        }
      }
    } else if (this.state === 'SIT') {
      // 非閒置不應進 SIT；若殘留則站起
      this.state = 'IDLE';
      this.resetIdleTimer();
    } else if (this.state === 'EMOTE') {
      // 結束由 Actor 在動畫播完後呼叫 finishEmote()
    }

    return this.state;
  }

  finishEmote(): void {
    if (this.state !== 'EMOTE') return;
    if (this.poseOverride === 'EMOTE') {
      // 測試強制 emote：播完重來
      this.state = 'EMOTE';
      this.timerMs = 0;
      return;
    }
    if (this.inactiveSit) {
      this.state = 'SIT';
      return;
    }
    this.state = 'IDLE';
    this.resetIdleTimer();
  }

  arriveIfNeeded(currentX: number, threshold = 4): void {
    if (this.inactiveSit && !this.poseOverride) return;
    if (this.state !== 'WALK' || this.targetX == null) return;
    if (Math.abs(currentX - this.targetX) <= threshold) {
      this.targetX = null;
      // 測試強制走路／走路時段未完：下一幀再選目標繼續走
      if (this.poseOverride === 'WALK' || this.walkRemainingMs > 0) {
        return;
      }
      // 這一段走完：多半站著；少數 emote
      if (this.hasEmote && Math.random() < this.config.emoteChance) {
        this.state = 'EMOTE';
        this.timerMs = 0;
      } else {
        this.state = 'IDLE';
        this.resetIdleTimer();
      }
    }
  }

  /** 前方被擋：改走另一側或短暫停下，避免減速擠成一堆。 */
  blockedReroute(
    currentX: number,
    bounds: { minX: number; maxX: number },
    avoidXs: number[] = [],
  ): void {
    if (this.inactiveSit) return;
    if (this.state !== 'WALK') return;
    if (Math.random() < 0.4) {
      this.targetX = null;
      this.state = 'IDLE';
      this.resetIdleTimer();
      return;
    }
    this.pickWalkTarget(bounds.minX, bounds.maxX, currentX, avoidXs);
  }

  resolveAnimState(available: Partial<Record<CharacterState, boolean>>): CharacterState {
    if (available[this.state]) return this.state;
    return 'IDLE';
  }
}
