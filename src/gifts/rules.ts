import type { GiftEventInput, GiftUnlockRule } from './types';

/** 最低檔 Mummy 角色 id（禮物 ≥1 解鎖，不再靠進場）。 */
export const JOIN_UNLOCK_CHARACTER_ID = 'mummy_01';

/** 寫死 VIP 專屬最高檔角色（Purple Bape，不可靠送禮解鎖）。 */
export const HIGHEST_CHARACTER_ID = 'purple_shark_01';

/**
 * 寫死在程式的 @帳號：永遠穿最高檔（Purple Bape）。
 * 不依賴 data/ 資料庫，打包給朋友也會生效。key 為小寫、不含 @。
 */
export const HARDCODED_FORCE_HIGHEST_USERNAMES: ReadonlySet<string> = new Set([
  'ctshi17',
]);

/**
 * 解鎖規則：
 * - 本場禮物 ≥ 1 → Mummy
 * - 本場禮物 ≥ 20 → Black Mummy
 * - 本場禮物 ≥ 50 → Pharaoh X-Suit
 * - 本場禮物 ≥ 100 → Yellow Bape
 * （Purple Bape 僅限程式寫死 VIP 專屬，不開放送禮解鎖）
 */
export const DEFAULT_GIFT_RULES: GiftUnlockRule[] = [
  {
    id: 'unlock_yellow_bape_100_points',
    name: 'Session gift points ≥ 100 → Yellow Bape',
    characterId: 'shark_01',
    priority: 400,
    enabled: true,
    conditions: [{ type: 'sessionCoins', min: 100 }],
  },
  {
    id: 'unlock_pharaoh_50_points',
    name: 'Session gift points ≥ 50 → Pharaoh X-Suit',
    characterId: 'pharaoh_01',
    priority: 300,
    enabled: true,
    conditions: [{ type: 'sessionCoins', min: 50 }],
  },
  {
    id: 'unlock_black_mummy_20_points',
    name: 'Session gift points ≥ 20 → Black Mummy',
    characterId: 'black_mummy_01',
    priority: 200,
    enabled: true,
    conditions: [{ type: 'sessionCoins', min: 20 }],
  },
  {
    id: 'unlock_mummy_1_point',
    name: 'Session gift points ≥ 1 → Mummy',
    characterId: 'mummy_01',
    priority: 100,
    enabled: true,
    conditions: [{ type: 'sessionCoins', min: 1 }],
  },
];

export const GIFT_RULES_VERSION = 'points_v10_purple_vip_only';

export interface ViewerGiftTotals {
  sessionCoins: number;
  lifetimeCoins: number;
}

function matchCondition(
  condition: GiftUnlockRule['conditions'][number],
  gift: GiftEventInput,
  totals: ViewerGiftTotals,
): boolean {
  switch (condition.type) {
    case 'giftId':
      return gift.giftId === condition.giftId;
    case 'giftName': {
      if (!gift.giftName) return false;
      if (condition.caseInsensitive !== false) {
        return gift.giftName.toLowerCase() === condition.giftName.toLowerCase();
      }
      return gift.giftName === condition.giftName;
    }
    case 'quantity':
      return gift.quantity >= condition.min;
    case 'singleCoinValue':
      return typeof gift.coinValue === 'number' && gift.coinValue >= condition.min;
    case 'sessionCoins':
      return totals.sessionCoins >= condition.min;
    case 'lifetimeCoins':
      return totals.lifetimeCoins >= condition.min;
    case 'manual':
      return false;
    default:
      return false;
  }
}

/** 回傳所有符合的角色（高優先在前），用於一次解鎖多檔。 */
export function evaluateAllUnlocks(
  gift: GiftEventInput,
  totals: ViewerGiftTotals,
  rules: GiftUnlockRule[] = DEFAULT_GIFT_RULES,
): string[] {
  const sorted = [...rules]
    .filter((r) => r.enabled)
    .sort((a, b) => b.priority - a.priority);

  const out: string[] = [];
  for (const rule of sorted) {
    const ok = rule.conditions.every((c) => matchCondition(c, gift, totals));
    if (ok && !out.includes(rule.characterId)) out.push(rule.characterId);
  }
  return out;
}

/** 最高優先符合的角色（用於生成／換裝）。 */
export function evaluateUnlock(
  gift: GiftEventInput,
  totals: ViewerGiftTotals,
  rules: GiftUnlockRule[] = DEFAULT_GIFT_RULES,
): string | null {
  return evaluateAllUnlocks(gift, totals, rules)[0] ?? null;
}
