export type GiftRuleMatch =
  | { type: 'giftId'; giftId: string }
  | { type: 'giftName'; giftName: string; caseInsensitive?: boolean }
  | { type: 'quantity'; min: number }
  | { type: 'singleCoinValue'; min: number }
  | { type: 'sessionCoins'; min: number }
  | { type: 'lifetimeCoins'; min: number }
  | { type: 'manual' };

export interface GiftUnlockRule {
  id: string;
  name: string;
  characterId: string;
  priority: number;
  enabled: boolean;
  /** All conditions must pass (AND). */
  conditions: GiftRuleMatch[];
}

export interface GiftEventInput {
  eventId: string;
  viewerId: string;
  username?: string;
  displayName?: string;
  giftId?: string;
  giftName?: string;
  quantity: number;
  coinValue?: number;
  streakId?: string;
  streakEnd?: boolean;
  timestamp: number;
}
