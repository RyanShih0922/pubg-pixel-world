import { useEffect, useState } from 'react';
import { listCharacters } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';
import type { ClientMessage } from '@/shared/types';

interface Props {
  rules: GiftUnlockRule[];
  send: (msg: ClientMessage) => void;
}

export function GiftRulesPanel({ rules, send }: Props) {
  const [draft, setDraft] = useState(rules);
  const characters = listCharacters();

  useEffect(() => setDraft(rules), [rules]);

  const update = (id: string, patch: Partial<GiftUnlockRule>) => {
    setDraft((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <section className="space-y-5">
      <header>
        <h2 className="font-display text-2xl tracking-wide">Gift Rules</h2>
        <p className="mt-1 text-sm text-zinc-500">
          進場自動解鎖 Mummy；以下為禮物點數規則。優先級數字越大越先匹配。
        </p>
      </header>

      <div className="space-y-3">
        {draft.map((rule) => (
          <article
            key={rule.id}
            className="grid gap-3 border border-charcoal-700 bg-charcoal-900/40 p-4 sm:grid-cols-[1fr_auto]"
          >
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(e) => update(rule.id, { enabled: e.target.checked })}
                />
                <span className="font-medium">{rule.name}</span>
              </label>
              <p className="font-mono text-[11px] text-zinc-500">{rule.id}</p>
              <div className="flex flex-wrap gap-3 text-sm">
                <label>
                  角色{' '}
                  <select
                    className="ml-1 border border-charcoal-600 bg-charcoal-900 px-2 py-1"
                    value={rule.characterId}
                    onChange={(e) => update(rule.id, { characterId: e.target.value })}
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  優先級{' '}
                  <input
                    type="number"
                    className="ml-1 w-20 border border-charcoal-600 bg-charcoal-900 px-2 py-1"
                    value={rule.priority}
                    onChange={(e) => update(rule.id, { priority: Number(e.target.value) })}
                  />
                </label>
              </div>
              <p className="text-xs text-zinc-500">
                條件：{rule.conditions.map((c) => JSON.stringify(c)).join(' AND ')}
              </p>
            </div>
          </article>
        ))}
      </div>

      <button
        type="button"
        className="bg-cobalt-500 px-4 py-2 text-sm text-white hover:bg-cobalt-400"
        onClick={() => send({ type: 'setGiftRules', rules: draft })}
      >
        儲存規則
      </button>
    </section>
  );
}
