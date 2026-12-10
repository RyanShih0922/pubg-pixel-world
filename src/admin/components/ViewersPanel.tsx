import { useMemo, useState } from 'react';
import { listCharacters } from '@/characters/registry';
import type { ClientMessage } from '@/shared/types';
import type { AppSnapshot } from '@/shared/types';

interface Props {
  snapshot: AppSnapshot;
  send: (msg: ClientMessage) => void;
}

export function ViewersPanel({ snapshot, send }: Props) {
  const [q, setQ] = useState('');
  const [atUser, setAtUser] = useState('');
  const [atChar, setAtChar] = useState('pharaoh_01');
  const characters = useMemo(
    () => listCharacters().filter((c) => c.id !== 'purple_shark_01'),
    [],
  );

  const filtered = snapshot.viewers.filter((v) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return (
      v.displayName.toLowerCase().includes(s) ||
      v.viewerId.toLowerCase().includes(s) ||
      (v.username?.toLowerCase().includes(s) ?? false)
    );
  });

  const overrides = snapshot.usernameOverrides ?? [];

  return (
    <section className="space-y-5">
      <header>
        <h2 className="font-display text-2xl tracking-wide">Viewers</h2>
        <p className="mt-1 text-sm text-zinc-500">
          可用 TikTok <span className="text-zinc-300">@使用者名稱</span> 固定角色（跨場次）。也可在下方列表指定。
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-2 border border-charcoal-700 bg-charcoal-900/40 p-4">
        <label className="block text-sm">
          <span className="text-zinc-500">@使用者名稱</span>
          <input
            className="mt-1 block w-48 border border-charcoal-600 bg-charcoal-900 px-3 py-2 outline-none focus:border-cobalt-500"
            placeholder="@someone"
            value={atUser}
            onChange={(e) => setAtUser(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="text-zinc-500">角色</span>
          <select
            className="mt-1 block border border-charcoal-600 bg-charcoal-900 px-2 py-2"
            value={atChar}
            onChange={(e) => setAtChar(e.target.value)}
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="bg-cobalt-500 px-4 py-2 text-sm text-white hover:bg-cobalt-400"
          onClick={() => {
            if (!atUser.trim()) return;
            send({
              type: 'assignByUsername',
              username: atUser,
              characterId: atChar,
            });
            setAtUser('');
          }}
        >
          依 @ 指定
        </button>
      </div>

      {overrides.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">@ 固定名單</p>
          <ul className="space-y-1 text-sm">
            {overrides.map((o) => {
              const label =
                characters.find((c) => c.id === o.characterId)?.displayName ?? o.characterId;
              return (
                <li
                  key={o.username}
                  className="flex items-center justify-between gap-3 border border-charcoal-800 px-3 py-2"
                >
                  <span>
                    <span className="text-zinc-100">@{o.username}</span>
                    <span className="ml-2 text-zinc-500">→ {label}</span>
                  </span>
                  <button
                    type="button"
                    className="text-xs text-red-300 hover:text-red-200"
                    onClick={() =>
                      send({
                        type: 'assignByUsername',
                        username: o.username,
                        characterId: null,
                      })
                    }
                  >
                    取消
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <input
        className="w-full max-w-md border border-charcoal-600 bg-charcoal-900 px-3 py-2 text-sm outline-none focus:border-cobalt-500"
        placeholder="搜尋名稱 / @帳號 / ID"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="overflow-x-auto border border-charcoal-700">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-charcoal-900 text-[11px] uppercase tracking-[0.16em] text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-medium">觀眾</th>
              <th className="px-3 py-2 font-medium">幣值</th>
              <th className="px-3 py-2 font-medium">解鎖</th>
              <th className="px-3 py-2 font-medium">指定角色</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((v) => (
              <tr key={v.viewerId} className="border-t border-charcoal-800">
                <td className="px-3 py-3">
                  <p className="text-zinc-100">{v.displayName}</p>
                  {v.username && (
                    <p className="text-xs text-cobalt-300">@{v.username}</p>
                  )}
                  <p className="font-mono text-[11px] text-zinc-500">{v.viewerId}</p>
                  {v.simulated && (
                    <span className="mt-1 inline-block text-[10px] uppercase tracking-wider text-amber-400">
                      simulated
                    </span>
                  )}
                  {v.active && (
                    <span className="mt-1 ml-2 inline-block text-[10px] uppercase tracking-wider text-cobalt-400">
                      active
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 text-zinc-400">
                  <div>場次 {v.sessionCoins}</div>
                  <div>累計 {v.lifetimeCoins}</div>
                </td>
                <td className="px-3 py-3 text-zinc-400">
                  {v.unlockedCharacters.length
                    ? v.unlockedCharacters.join(', ')
                    : '—'}
                </td>
                <td className="px-3 py-3">
                  <select
                    className="border border-charcoal-600 bg-charcoal-900 px-2 py-1.5 text-sm"
                    value={v.manualOverride ?? v.selectedCharacter ?? ''}
                    onChange={(e) =>
                      send({
                        type: 'assignCharacter',
                        viewerId: v.viewerId,
                        characterId: e.target.value || null,
                      })
                    }
                  >
                    <option value="">（無／自動）</option>
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-zinc-500">
                  尚無觀眾資料 — 用上方 @ 指定，或等觀眾進場
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
