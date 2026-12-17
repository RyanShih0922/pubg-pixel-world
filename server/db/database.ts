import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'pixel_world.db');

export type DbViewer = {
  viewer_id: string;
  username: string | null;
  display_name: string;
  profile_image_url: string | null;
  first_seen: number;
  last_seen: number;
  session_coins: number;
  lifetime_coins: number;
  selected_character: string | null;
  manual_override: string | null;
  simulated: number;
};

const SCHEMA = `
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS viewers (
      viewer_id TEXT PRIMARY KEY,
      username TEXT,
      display_name TEXT NOT NULL,
      profile_image_url TEXT,
      first_seen INTEGER NOT NULL,
      last_seen INTEGER NOT NULL,
      session_coins REAL NOT NULL DEFAULT 0,
      lifetime_coins REAL NOT NULL DEFAULT 0,
      selected_character TEXT,
      manual_override TEXT,
      simulated INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS unlocks (
      viewer_id TEXT NOT NULL,
      character_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY (viewer_id, character_id)
    );
    CREATE TABLE IF NOT EXISTS gift_transactions (
      id TEXT PRIMARY KEY,
      viewer_id TEXT NOT NULL,
      gift_id TEXT,
      gift_name TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      coin_value REAL,
      streak_id TEXT,
      simulated INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS username_overrides (
      username TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
`;

let db: DatabaseSync | null = null;

export function initSchema(database: DatabaseSync): void {
  database.exec(SCHEMA);
}

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  initSchema(db);
  return db;
}

/** TikTok 使用者名稱正規化：去掉 @、小寫、去空白。 */
export function normalizeTikTokUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function setUsernameOverride(username: string, characterId: string): string {
  const key = normalizeTikTokUsername(username);
  if (!key) throw new Error('empty username');
  getDb()
    .prepare(
      `INSERT INTO username_overrides (username, character_id, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET
         character_id = excluded.character_id,
         updated_at = excluded.updated_at`,
    )
    .run(key, characterId, Date.now());
  return key;
}

export function clearUsernameOverride(username: string): string {
  const key = normalizeTikTokUsername(username);
  getDb().prepare('DELETE FROM username_overrides WHERE username = ?').run(key);
  return key;
}

export function getUsernameOverride(username: string): string | null {
  const key = normalizeTikTokUsername(username);
  if (!key) return null;
  const row = getDb()
    .prepare('SELECT character_id FROM username_overrides WHERE username = ?')
    .get(key) as { character_id: string } | undefined;
  return row?.character_id ?? null;
}

export function listUsernameOverrides(): { username: string; characterId: string }[] {
  const rows = getDb()
    .prepare(
      `SELECT username, character_id FROM username_overrides
       ORDER BY updated_at DESC`,
    )
    .all() as { username: string; character_id: string }[];
  return rows.map((r) => ({ username: r.username, characterId: r.character_id }));
}

export function getMeta(key: string): string | null {
  const row = getDb()
    .prepare('SELECT value FROM app_meta WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setMeta(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}

export function upsertViewer(input: {
  viewerId: string;
  username?: string;
  displayName: string;
  profileImageUrl?: string;
  simulated?: boolean;
  sessionCoins?: number;
  lifetimeCoins?: number;
  selectedCharacter?: string | null;
  manualOverride?: string | null;
}): void {
  const now = Date.now();
  const existing = getDb()
    .prepare('SELECT viewer_id, first_seen FROM viewers WHERE viewer_id = ?')
    .get(input.viewerId) as { viewer_id: string; first_seen: number } | undefined;

  if (!existing) {
    getDb()
      .prepare(
        `INSERT INTO viewers (
          viewer_id, username, display_name, profile_image_url,
          first_seen, last_seen, session_coins, lifetime_coins,
          selected_character, manual_override, simulated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.viewerId,
        input.username ?? null,
        input.displayName,
        input.profileImageUrl ?? null,
        now,
        now,
        input.sessionCoins ?? 0,
        input.lifetimeCoins ?? 0,
        input.selectedCharacter ?? null,
        input.manualOverride ?? null,
        input.simulated ? 1 : 0,
      );
    return;
  }

  getDb()
    .prepare(
      `UPDATE viewers SET
        username = COALESCE(?, username),
        display_name = ?,
        profile_image_url = COALESCE(?, profile_image_url),
        last_seen = ?,
        session_coins = COALESCE(?, session_coins),
        lifetime_coins = COALESCE(?, lifetime_coins),
        selected_character = COALESCE(?, selected_character),
        manual_override = COALESCE(?, manual_override)
      WHERE viewer_id = ?`,
    )
    .run(
      input.username ?? null,
      input.displayName,
      input.profileImageUrl ?? null,
      now,
      input.sessionCoins ?? null,
      input.lifetimeCoins ?? null,
      input.selectedCharacter ?? null,
      input.manualOverride ?? null,
      input.viewerId,
    );
}

export function getViewer(viewerId: string): DbViewer | undefined {
  return getDb()
    .prepare('SELECT * FROM viewers WHERE viewer_id = ?')
    .get(viewerId) as DbViewer | undefined;
}

export function listViewers(limit = 100): DbViewer[] {
  return getDb()
    .prepare(
      `SELECT * FROM viewers
       WHERE simulated = 0 OR simulated = 1
       ORDER BY last_seen DESC LIMIT ?`,
    )
    .all(limit) as DbViewer[];
}

export function listUnlocks(viewerId: string): string[] {
  const rows = getDb()
    .prepare('SELECT character_id FROM unlocks WHERE viewer_id = ?')
    .all(viewerId) as { character_id: string }[];
  return rows.map((r) => r.character_id);
}

export function addUnlock(viewerId: string, characterId: string): void {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO unlocks (viewer_id, character_id, unlocked_at)
       VALUES (?, ?, ?)`,
    )
    .run(viewerId, characterId, Date.now());
}

export function insertGiftTx(input: {
  id: string;
  viewerId: string;
  giftId?: string;
  giftName?: string;
  quantity: number;
  coinValue?: number;
  streakId?: string;
  simulated?: boolean;
}): void {
  getDb()
    .prepare(
      `INSERT INTO gift_transactions (
        id, viewer_id, gift_id, gift_name, quantity, coin_value, streak_id, simulated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.id,
      input.viewerId,
      input.giftId ?? null,
      input.giftName ?? null,
      input.quantity,
      input.coinValue ?? null,
      input.streakId ?? null,
      input.simulated ? 1 : 0,
      Date.now(),
    );
}

export function listGiftHistory(viewerId: string, limit = 50) {
  return getDb()
    .prepare(
      `SELECT * FROM gift_transactions WHERE viewer_id = ?
       ORDER BY created_at DESC LIMIT ?`,
    )
    .all(viewerId, limit);
}

export function listGiftsSince(since: number, limit = 800) {
  return getDb()
    .prepare(
      `SELECT g.created_at, g.gift_name, g.quantity, g.coin_value, g.simulated,
              g.viewer_id, v.display_name, v.username
       FROM gift_transactions g
       LEFT JOIN viewers v ON v.viewer_id = g.viewer_id
       WHERE g.created_at >= ?
       ORDER BY g.created_at DESC
       LIMIT ?`,
    )
    .all(since, limit) as {
    created_at: number;
    gift_name: string | null;
    quantity: number;
    coin_value: number | null;
    simulated: number;
    viewer_id: string;
    display_name: string | null;
    username: string | null;
  }[];
}

export function resetSessionCoins(): void {
  getDb().prepare('UPDATE viewers SET session_coins = 0').run();
}

/**
 * 新的一場直播：一般觀眾清掉本場點數與禮物解鎖。
 * 程式寫死的 VIP、@ 固定名單、以及已指定的手動角色保留該角色。累計點數保留。
 */
export function applyRegularLiveReset(
  hardcodedUsernames: ReadonlySet<string>,
  highestCharacterId: string,
  database: DatabaseSync = getDb(),
): void {
  const overrides = new Map(
    (
      database
        .prepare('SELECT username, character_id FROM username_overrides')
        .all() as { username: string; character_id: string }[]
    ).map((row) => [normalizeTikTokUsername(row.username), row.character_id]),
  );
  const rows = database
    .prepare('SELECT viewer_id, username, manual_override FROM viewers')
    .all() as {
    viewer_id: string;
    username: string | null;
    manual_override: string | null;
  }[];

  const deleteUnlocks = database.prepare('DELETE FROM unlocks WHERE viewer_id = ?');
  const insertUnlock = database.prepare(
    `INSERT OR IGNORE INTO unlocks (viewer_id, character_id, unlocked_at) VALUES (?, ?, ?)`,
  );
  const keepViewer = database.prepare(
    `UPDATE viewers
     SET session_coins = 0, selected_character = ?, manual_override = ?
     WHERE viewer_id = ?`,
  );
  const resetViewer = database.prepare(
    `UPDATE viewers SET session_coins = 0, selected_character = NULL WHERE viewer_id = ?`,
  );

  database.exec('BEGIN');
  try {
    const now = Date.now();
    for (const row of rows) {
      const key = row.username ? normalizeTikTokUsername(row.username) : '';
      const kept =
        (key && hardcodedUsernames.has(key) ? highestCharacterId : null) ??
        (key ? overrides.get(key) ?? null : null) ??
        row.manual_override;
      deleteUnlocks.run(row.viewer_id);
      if (kept) {
        insertUnlock.run(row.viewer_id, kept, now);
        keepViewer.run(kept, kept, row.viewer_id);
      } else {
        resetViewer.run(row.viewer_id);
      }
    }
    database.exec('COMMIT');
  } catch (err) {
    try {
      database.exec('ROLLBACK');
    } catch {
      // 交易尚未開始時略過
    }
    throw err;
  }
}

export function deleteSimulatedUsernameOverrides(): void {
  getDb()
    .prepare("DELETE FROM username_overrides WHERE username LIKE 'sim_%'")
    .run();
}

export function deleteSimulatedViewers(): void {
  const sims = getDb()
    .prepare('SELECT viewer_id FROM viewers WHERE simulated = 1')
    .all() as { viewer_id: string }[];
  const delUnlock = getDb().prepare('DELETE FROM unlocks WHERE viewer_id = ?');
  const delGift = getDb().prepare('DELETE FROM gift_transactions WHERE viewer_id = ?');
  const delViewer = getDb().prepare('DELETE FROM viewers WHERE viewer_id = ?');
  for (const s of sims) {
    delUnlock.run(s.viewer_id);
    delGift.run(s.viewer_id);
    delViewer.run(s.viewer_id);
  }
  deleteSimulatedUsernameOverrides();
}
