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
  {
    id: 'unlock_ice_cube_points',
    name: 'Session gift points ≥ 67 → Ice Cube',
    characterId: 'ice_cube_01',
    priority: 50,
    enabled: false,
    conditions: [{ type: 'sessionCoins', min: 67 }],
  },
  {
    id: 'unlock_duck_points',
    name: 'Session gift points ≥ 67 → B-Duck',
    characterId: 'duck_01',
    priority: 40,
    enabled: false,
    conditions: [{ type: 'sessionCoins', min: 67 }],
  },
  {
    id: 'unlock_fire_mummy_points',
    name: 'Session gift points ≥ 67 → Fire Mummy',
    characterId: 'fire_mummy_01',
    priority: 30,
    enabled: false,
    conditions: [{ type: 'sessionCoins', min: 67 }],
  },
  {
    id: 'unlock_ice_mummy_points',
    name: 'Session gift points ≥ 67 → Ice Mummy',
    characterId: 'ice_mummy_01',
    priority: 20,
    enabled: false,
    conditions: [{ type: 'sessionCoins', min: 67 }],
  },
  {
    id: 'unlock_miravix_points',
    name: 'Session gift points ≥ 67 → Miravix X-Suit',
    characterId: 'miravix_01',
    priority: 15,
    enabled: false,
    conditions: [{ type: 'sessionCoins', min: 67 }],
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

/** 規則的 sessionCoins 門檻（沒有此條件則 null）。 */
function sessionMinOf(rule: GiftUnlockRule): number | null {
  const cond = rule.conditions.find((c) => c.type === 'sessionCoins');
  return cond && cond.type === 'sessionCoins' ? cond.min : null;
}

/**
 * 決定目前要穿的角色：
 * - 取「最高點數門檻」那一層的所有角色；同點數多隻時隨機抽一隻。
 * - 若目前穿的角色仍在最高門檻內，保留不變（避免每送一次禮就重抽）。
 */
export function pickEquippedCharacter(
  gift: GiftEventInput,
  totals: ViewerGiftTotals,
  rules: GiftUnlockRule[],
  currentCharacterId: string | null,
  random: () => number = Math.random,
): string | null {
  const matched = [...rules]
    .filter((r) => r.enabled && r.conditions.every((c) => matchCondition(c, gift, totals)))
    .sort((a, b) => b.priority - a.priority);
  if (matched.length === 0) return null;

  const tiered = matched
    .map((r) => ({ characterId: r.characterId, min: sessionMinOf(r) }))
    .filter((x): x is { characterId: string; min: number } => x.min != null);

  let pool: string[];
  if (tiered.length > 0) {
    const top = Math.max(...tiered.map((x) => x.min));
    pool = [...new Set(tiered.filter((x) => x.min === top).map((x) => x.characterId))];
  } else {
    pool = [matched[0].characterId];
  }

  if (currentCharacterId && pool.includes(currentCharacterId)) return currentCharacterId;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}
