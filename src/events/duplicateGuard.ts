/** 防止禮物連擊／重複推送造成重複計數。 */
export class DuplicateEventGuard {
  private seen = new Map<string, number>();
  private readonly ttlMs: number;

  constructor(ttlMs = 60_000) {
    this.ttlMs = ttlMs;
  }

  /** @returns true 若為新事件（應處理），false 若為重複。 */
  accept(key: string, now = Date.now()): boolean {
    this.prune(now);
    if (this.seen.has(key)) return false;
    this.seen.set(key, now);
    return true;
  }

  private prune(now: number): void {
    for (const [key, ts] of this.seen) {
      if (now - ts > this.ttlMs) this.seen.delete(key);
    }
  }

  clear(): void {
    this.seen.clear();
  }
}
