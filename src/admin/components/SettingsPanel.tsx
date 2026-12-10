import { useEffect, useState } from 'react';
import type { ClientMessage, OverlaySettings } from '@/shared/types';

interface Props {
  settings: OverlaySettings;
  send: (msg: ClientMessage) => void;
}

export function SettingsPanel({ settings, send }: Props) {
  const [draft, setDraft] = useState(settings);

  useEffect(() => setDraft(settings), [settings]);

  const apply = () => send({ type: 'updateSettings', settings: draft });

  return (
    <section className="space-y-5">
      <header>
        <h2 className="font-display text-2xl tracking-wide">Settings</h2>
        <p className="mt-1 text-sm text-zinc-500">疊加層尺寸、FPS 與角色行為參數。</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(
          [
            ['width', '寬度'],
            ['height', '高度'],
            ['targetFps', '目標 FPS'],
            ['maxActiveCharacters', 'Top N 顯示（本場點數）'],
            ['characterScale', '角色縮放'],
            ['walkSpeed', '行走速度'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block text-sm">
            <span className="text-zinc-500">{label}</span>
            <input
              type="number"
              className="mt-1 w-full border border-charcoal-600 bg-charcoal-900 px-3 py-2 outline-none focus:border-cobalt-500"
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>

      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={draft.transparentBackground}
          onChange={(e) => setDraft({ ...draft, transparentBackground: e.target.checked })}
        />
        透明背景（疊加層）
      </label>

      <div className="max-w-xl space-y-2">
        <span className="block text-sm text-zinc-500">TikFinity 端點</span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`px-3 py-1.5 text-sm border ${
              draft.tikfinityEndpoint.includes(':21213')
                ? 'border-emerald-500 text-emerald-300'
                : 'border-charcoal-600 text-zinc-400 hover:border-cobalt-500'
            }`}
            onClick={() =>
              setDraft({ ...draft, tikfinityEndpoint: 'ws://127.0.0.1:21213/' })
            }
          >
            真直播 21213
          </button>
          <button
            type="button"
            className={`px-3 py-1.5 text-sm border ${
              draft.tikfinityEndpoint.includes(':21214')
                ? 'border-amber-500 text-amber-300'
                : 'border-charcoal-600 text-zinc-400 hover:border-cobalt-500'
            }`}
            onClick={() =>
              setDraft({ ...draft, tikfinityEndpoint: 'ws://127.0.0.1:21214/' })
            }
          >
            Mock 21214
          </button>
        </div>
        <input
          className="w-full border border-charcoal-600 bg-charcoal-900 px-3 py-2 font-mono text-sm outline-none focus:border-cobalt-500"
          value={draft.tikfinityEndpoint}
          onChange={(e) => setDraft({ ...draft, tikfinityEndpoint: e.target.value })}
        />
        <span className="block text-xs text-zinc-500">
          真直播必須選 21213，並開啟 TikFinity Desktop。選 21214 只會收到 MockFan。
        </span>
      </div>

      <label className="block text-sm max-w-xs">
        <span className="text-zinc-500">閒置坐下（毫秒）</span>
        <input
          type="number"
          className="mt-1 w-full border border-charcoal-600 bg-charcoal-900 px-3 py-2 outline-none focus:border-cobalt-500"
          value={draft.sitAfterMs}
          onChange={(e) => setDraft({ ...draft, sitAfterMs: Number(e.target.value) })}
        />
        <span className="mt-1 block text-xs text-zinc-500">
          超過此時間無活動 → 坐下（預設 5 分鐘）。平常只會站／走／emote。
        </span>
      </label>

      <label className="block text-sm max-w-xs">
        <span className="text-zinc-500">閒置離場（毫秒）</span>
        <input
          type="number"
          className="mt-1 w-full border border-charcoal-600 bg-charcoal-900 px-3 py-2 outline-none focus:border-cobalt-500"
          value={draft.inactivityMs}
          onChange={(e) => setDraft({ ...draft, inactivityMs: Number(e.target.value) })}
        />
        <span className="mt-1 block text-xs text-zinc-500">
          超過此時間無禮物／聊天／加入活動 → 角色離場（預設 10 分鐘）
        </span>
      </label>

      <button
        type="button"
        className="bg-cobalt-500 px-4 py-2 text-sm font-medium text-white hover:bg-cobalt-400"
        onClick={apply}
      >
        套用設定
      </button>
    </section>
  );
}
