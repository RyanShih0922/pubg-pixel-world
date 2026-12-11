import { randomUUID } from 'node:crypto';
import type { GiftEventInput } from '../../src/gifts/types.ts';

export type ParsedTikEvent =
  | {
      kind: 'gift';
      gift: GiftEventInput;
      raw: unknown;
    }
  | {
      kind: 'activity';
      viewerId: string;
      username?: string;
      displayName?: string;
      source: 'chat' | 'member' | 'like' | 'other';
      raw: unknown;
    }
  | {
      kind: 'config' | 'unknown';
      raw: unknown;
    };

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function str(...vals: unknown[]): string | undefined {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return undefined;
}

function num(...vals: unknown[]): number | undefined {
  for (const v of vals) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return undefined;
}

function bool(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (v === 1 || v === '1' || v === 'true') return true;
  if (v === 0 || v === '0' || v === 'false') return false;
  return undefined;
}

/** 解析 TikFinity Events API 常見 envelope：`{ event, data }` 或其他變體。 */
export function parseTikFinityMessage(rawText: string): ParsedTikEvent[] {
  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    return [{ kind: 'unknown', raw: rawText }];
  }

  const items: unknown[] = Array.isArray(json) ? json : [json];
  const out: ParsedTikEvent[] = [];

  for (const item of items) {
    const root = asRecord(item);
    if (!root) {
      out.push({ kind: 'unknown', raw: item });
      continue;
    }

    const data = asRecord(root.data) ?? asRecord(root.payload) ?? root;
    const eventType = (
      str(root.event, root.eventType, root.event_type, root.type, data.event, data.type) ??
      'unknown'
    ).toLowerCase();

    if (eventType === 'config' || eventType === 'connected') {
      out.push({ kind: 'config', raw: item });
      continue;
    }

    const user =
      asRecord(data.user) ?? asRecord(data.sender) ?? asRecord(root.user) ?? null;
    const giftObj = asRecord(data.gift) ?? asRecord(data.extendedGiftInfo) ?? data;

    const viewerId =
      str(
        user?.userId,
        user?.user_id,
        user?.id,
        user?.uniqueId,
        data.userId,
        data.uniqueId,
      ) ?? 'anonymous';

    const username = str(user?.uniqueId, user?.username, data.uniqueId, data.username);
    const displayName = str(user?.nickname, user?.nickName, user?.displayName, data.nickname);

    if (eventType === 'gift') {
      const repeatCount = Math.max(1, num(data.repeatCount, data.repeat_count, data.count) ?? 1);
      const repeatEnd = bool(data.repeatEnd ?? data.repeat_end);
      const giftDetails = asRecord(data.giftDetails) ?? asRecord(data.extendedGiftInfo) ?? null;
      const giftType = num(
        data.giftType,
        data.gift_type,
        giftObj.giftType,
        giftObj.gift_type,
        giftDetails?.type,
        giftObj.type,
      );
      const diamond =
        num(
          giftObj.diamondCount,
          giftObj.diamond_count,
          giftDetails?.diamondCount,
          giftDetails?.diamond_count,
          giftObj.coins,
          giftObj.coinValue,
          data.diamondCount,
          data.diamond_count,
          data.coins,
        ) ?? undefined;

      // 只有 giftType === 1（或有明確 groupId/streakId 且未標記非連擊）才是連擊禮物；
      // 禮物庫／特效禮物（giftType !== 1）常只發一次且 repeatEnd=false，不可當成連擊中忽略
      const isStreakable =
        giftType === 1 ||
        (giftType == null && (data.groupId != null || data.group_id != null || data.streakId != null));
      const streakId = isStreakable
        ? str(data.groupId, data.group_id, data.streakId, data.msgId, data.msg_id)
        : undefined;
      const eventId =
        str(data.msgId, data.msg_id, data.eventId, root.id) ??
        `tf_${randomUUID().slice(0, 10)}`;

      // 連擊進行中：保留 streak 資訊但不計幣（由 runtime 依 streakEnd 處理）
      const isStreakTick = isStreakable && streakId != null && repeatEnd === false;

      out.push({
        kind: 'gift',
        gift: {
          eventId,
          viewerId,
          username,
          displayName: displayName ?? username ?? viewerId,
          giftId: str(giftObj.giftId, giftObj.gift_id, giftDetails?.id, data.giftId, data.gift_id),
          giftName: str(
            giftObj.giftName,
            giftObj.gift_name,
            giftDetails?.giftName,
            giftDetails?.name,
            data.giftName,
            data.gift_name,
          ),
          quantity: repeatCount,
          coinValue: diamond,
          streakId: streakId,
          streakEnd: isStreakTick ? false : repeatEnd === true || streakId == null,
          timestamp: num(data.timestamp, root.timestamp) ?? Date.now(),
        },
        raw: item,
      });
      continue;
    }

    // roomUser = 觀眾人數／榜單更新，不是單人進場
    if (eventType === 'roomuser' || eventType === 'room_user') {
      out.push({ kind: 'config', raw: item });
      continue;
    }

    if (
      eventType === 'chat' ||
      eventType === 'comment' ||
      eventType === 'member' ||
      eventType === 'join' ||
      eventType === 'like' ||
      eventType === 'share' ||
      eventType === 'follow'
    ) {
      out.push({
        kind: 'activity',
        viewerId,
        username,
        displayName: displayName ?? username,
        source:
          eventType === 'chat' || eventType === 'comment'
            ? 'chat'
            : eventType === 'member' || eventType === 'join'
              ? 'member'
              : eventType === 'like'
                ? 'like'
                : 'other',
        raw: item,
      });
      continue;
    }

    out.push({ kind: 'unknown', raw: item });
  }

  return out;
}

/** 產生符合 TikFinity 形狀的測試 payload（無需真直播）。 */
export function makeMockTikFinityGift(input: {
  uniqueId?: string;
  nickname?: string;
  giftId?: string;
  giftName?: string;
  diamondCount?: number;
  repeatCount?: number;
  repeatEnd?: boolean;
}): string {
  return JSON.stringify({
    event: 'gift',
    data: {
      user: {
        uniqueId: input.uniqueId ?? `fan_${Math.random().toString(36).slice(2, 7)}`,
        nickname: input.nickname ?? 'Mock Fan',
        userId: `uid_${Math.random().toString(36).slice(2, 9)}`,
      },
      giftId: input.giftId ?? 5655,
      giftName: input.giftName ?? 'Rose',
      diamondCount: input.diamondCount ?? 1,
      repeatCount: input.repeatCount ?? 1,
      repeatEnd: input.repeatEnd ?? true,
      msgId: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    },
  });
}

/** TikFinity 常見進場事件形狀（event: member）。 */
export function makeMockTikFinityJoin(input?: {
  uniqueId?: string;
  nickname?: string;
}): string {
  return JSON.stringify({
    event: 'member',
    data: {
      user: {
        uniqueId: input?.uniqueId ?? `fan_${Math.random().toString(36).slice(2, 7)}`,
        nickname: input?.nickname ?? 'Join Fan',
        userId: `uid_${Math.random().toString(36).slice(2, 9)}`,
      },
      msgId: `join_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    },
  });
}
