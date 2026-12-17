import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { applyRegularLiveReset, initSchema } from './database.ts';

const HIGHEST = 'purple_shark_01';

function seed(database: DatabaseSync): void {
  const insertViewer = database.prepare(
    `INSERT INTO viewers (
      viewer_id, username, display_name, first_seen, last_seen,
      session_coins, lifetime_coins, selected_character, manual_override, simulated
    ) VALUES (?, ?, ?, 1, 1, ?, ?, ?, ?, 0)`,
  );
  const insertUnlock = database.prepare(
    `INSERT INTO unlocks (viewer_id, character_id, unlocked_at) VALUES (?, ?, 1)`,
  );
  insertViewer.run('regular', 'fan', 'Fan', 80, 200, 'pharaoh_01', null);
  insertUnlock.run('regular', 'mummy_01');
  insertUnlock.run('regular', 'pharaoh_01');

  insertViewer.run('vip', 'ctshi17', 'VIP', 90, 90, 'shark_01', null);
  insertUnlock.run('vip', 'shark_01');
  insertUnlock.run('vip', 'mummy_01');

  insertViewer.run('pinned', 'hostpal', 'Pal', 40, 40, 'mummy_01', null);
  insertUnlock.run('pinned', 'mummy_01');
  database
    .prepare(
      `INSERT INTO username_overrides (username, character_id, updated_at) VALUES ('hostpal', 'shark_01', 1)`,
    )
    .run();

  insertViewer.run('manual', 'named', 'Named', 15, 15, 'pharaoh_01', 'black_mummy_01');
  insertUnlock.run('manual', 'pharaoh_01');
  insertUnlock.run('manual', 'black_mummy_01');
}

function viewer(database: DatabaseSync, id: string) {
  return database
    .prepare(
      `SELECT session_coins, lifetime_coins, selected_character, manual_override
       FROM viewers WHERE viewer_id = ?`,
    )
    .get(id) as {
    session_coins: number;
    lifetime_coins: number;
    selected_character: string | null;
    manual_override: string | null;
  };
}

function unlocks(database: DatabaseSync, id: string): string[] {
  return (
    database.prepare('SELECT character_id FROM unlocks WHERE viewer_id = ?').all(id) as {
      character_id: string;
    }[]
  )
    .map((row) => row.character_id)
    .sort();
}

test('regular viewers lose this-live characters while vip and manual assignments stay', () => {
  const database = new DatabaseSync(':memory:');
  initSchema(database);
  seed(database);

  applyRegularLiveReset(new Set(['ctshi17']), HIGHEST, database);

  const regular = viewer(database, 'regular');
  assert.equal(regular.session_coins, 0);
  assert.equal(regular.lifetime_coins, 200);
  assert.equal(regular.selected_character, null);
  assert.equal(regular.manual_override, null);
  assert.deepEqual(unlocks(database, 'regular'), []);

  const vip = viewer(database, 'vip');
  assert.equal(vip.session_coins, 0);
  assert.equal(vip.lifetime_coins, 90);
  assert.equal(vip.selected_character, HIGHEST);
  assert.equal(vip.manual_override, HIGHEST);
  assert.deepEqual(unlocks(database, 'vip'), [HIGHEST]);

  const pinned = viewer(database, 'pinned');
  assert.equal(pinned.session_coins, 0);
  assert.equal(pinned.selected_character, 'shark_01');
  assert.equal(pinned.manual_override, 'shark_01');
  assert.deepEqual(unlocks(database, 'pinned'), ['shark_01']);

  const manual = viewer(database, 'manual');
  assert.equal(manual.session_coins, 0);
  assert.equal(manual.lifetime_coins, 15);
  assert.equal(manual.selected_character, 'black_mummy_01');
  assert.deepEqual(unlocks(database, 'manual'), ['black_mummy_01']);
});
