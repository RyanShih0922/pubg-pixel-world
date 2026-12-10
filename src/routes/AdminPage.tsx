import { useMemo, useState } from 'react';
import { WorldPreview } from '@/admin/components/WorldPreview';
import { SimulatorPanel } from '@/admin/components/SimulatorPanel';
import { SettingsPanel } from '@/admin/components/SettingsPanel';
import { ViewersPanel } from '@/admin/components/ViewersPanel';
import { GiftRulesPanel } from '@/admin/components/GiftRulesPanel';
import { useRuntime } from '@/admin/hooks/useRuntime';
import { listCharacters } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';

function unlockLabelForCharacter(
  characterId: string,
  rules: GiftUnlockRule[],
): string {
  const parts: string[] = [];
  for (const rule of rules) {
    if (!rule.enabled || rule.characterId !== characterId) continue;
    for (const c of rule.conditions) {
      if (c.type === 'sessionCoins') parts.push(`本場禮物 ≥ ${c.min} 點`);
      else if (c.type === 'lifetimeCoins') parts.push(`累計禮物 ≥ ${c.min} 點`);
      else if (c.type === 'giftName') parts.push(`禮物「${c.giftName}」`);
      else if (c.type === 'giftId') parts.push(`禮物 ID ${c.giftId}`);
      else if (c.type === 'manual') parts.push('僅手動指派');
      else parts.push(JSON.stringify(c));
    }
  }
  if (parts.length === 0) return '尚未設定解鎖條件';
  return parts.join(' · ');
}

type Section =
  | 'dashboard'
  | 'characters'
  | 'worlds'
  | 'giftRules'
  | 'viewers'
  | 'simulator'
  | 'settings';

const NAV: { id: Section; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'characters', label: 'Characters' },
  { id: 'worlds', label: 'Worlds' },
  { id: 'giftRules', label: 'Gift Rules' },
  { id: 'viewers', label: 'Viewers' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'settings', label: 'Settings' },
];

function tikStatusLabel(s: string): string {
  switch (s) {
    case 'connected':
      return '已連線';
    case 'connecting':
      return '連線中';
    case 'error':
      return '錯誤／重試';
    default:
      return '未連線';
  }
}

export function AdminPage() {
  const { snapshot, connected, send } = useRuntime();
  const [section, setSection] = useState<Section>('dashboard');
  const [copied, setCopied] = useState(false);

  const characters = useMemo(() => listCharacters(), []);

  const copyOverlay = async () => {
    await navigator.clipboard.writeText(snapshot.overlayUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="min-h-full bg-charcoal-950 text-zinc-100">
      <div className="mx-auto flex min-h-full max-w-7xl gap-10 px-6 py-10 lg:px-10">
        <aside className="w-44 shrink-0 pt-2">
          <p className="font-display text-3xl leading-none tracking-wide">Pixel</p>
          <p className="mt-1 text-[11px] uppercase tracking-[0.28em] text-cobalt-400">World</p>
          <nav className="mt-12 space-y-1">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`block w-full py-2 text-left text-sm transition ${
                  section === item.id
                    ? 'translate-x-1 text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <p className="mt-16 text-[11px] text-zinc-600">Phase 3 · TikFinity</p>
        </aside>

        <main className="admin-scroll min-w-0 flex-1 overflow-auto pb-16">
          {section === 'dashboard' && (
            <section className="space-y-8">
              <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-4xl tracking-wide">Dashboard</h1>
                  <p className="mt-2 max-w-lg text-sm text-zinc-500">
                    即時預覽像素世界。角色僅由禮物解鎖，自主行為，無聊天操控。
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="border border-charcoal-600 px-4 py-2 text-sm hover:border-cobalt-500"
                    onClick={() => send({ type: 'pause', paused: !snapshot.paused })}
                  >
                    {snapshot.paused ? '繼續' : '暫停'}
                  </button>
                  <button
                    type="button"
                    className="border border-charcoal-600 px-4 py-2 text-sm hover:border-cobalt-500"
                    onClick={() => send({ type: 'clearActive' })}
                  >
                    清空場景
                  </button>
                </div>
              </header>

              <WorldPreview snapshot={snapshot} className="border border-charcoal-700" />

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs uppercase tracking-[0.2em] text-zinc-500">
                  姿勢測試
                </span>
                {(
                  [
                    ['IDLE', 'Stand'],
                    ['WALK', 'Walk'],
                    ['SIT', 'Sit'],
                    ['EMOTE', 'Emote'],
                  ] as const
                ).map(([pose, label]) => (
                  <button
                    key={pose}
                    type="button"
                    className={`px-3 py-1.5 text-sm border ${
                      snapshot.poseOverride === pose
                        ? 'border-cobalt-500 text-white'
                        : 'border-charcoal-600 text-zinc-400 hover:border-cobalt-500'
                    }`}
                    onClick={() => send({ type: 'setPoseOverride', pose })}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`px-3 py-1.5 text-sm border ${
                    snapshot.poseOverride == null
                      ? 'border-cobalt-500 text-white'
                      : 'border-charcoal-600 text-zinc-400 hover:border-cobalt-500'
                  }`}
                  onClick={() => send({ type: 'setPoseOverride', pose: null })}
                >
                  Auto
                </button>
                <span className="text-xs text-zinc-600">
                  強制場上全部角色（Emote 僅有動作的角色會播）
                </span>
              </div>

              {snapshot.settings.tikfinityEndpoint.includes(':21214') && (
                <div className="border border-amber-600/60 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
                  目前連的是 <span className="font-mono">Mock 21214</span>，真直播進場不會進來。
                  請到 Settings 改成 <span className="font-mono">真直播 21213</span> 並套用。
                </div>
              )}

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="作用中角色" value={String(snapshot.activeCharacters.length)} />
                <Stat label="已解鎖觀眾" value={String(snapshot.unlockedViewerCount)} />
                <Stat
                  label="執行時連線"
                  value={connected ? '已連線' : '重連中'}
                  accent={connected}
                />
                <Stat
                  label="TikFinity"
                  value={
                    snapshot.settings.tikfinityEndpoint.includes(':21214')
                      ? `Mock · ${tikStatusLabel(snapshot.tikfinityStatus)}`
                      : tikStatusLabel(snapshot.tikfinityStatus)
                  }
                  accent={
                    snapshot.tikfinityStatus === 'connected' &&
                    snapshot.settings.tikfinityEndpoint.includes(':21213')
                  }
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
                <div className="border border-charcoal-700 bg-charcoal-900/40 p-5">
                  <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Overlay URL</p>
                  <p className="mt-3 break-all font-mono text-sm text-zinc-300">
                    {snapshot.overlayUrl}
                  </p>
                  <button
                    type="button"
                    className="mt-4 bg-cobalt-500 px-4 py-2 text-sm text-white hover:bg-cobalt-400"
                    onClick={copyOverlay}
                  >
                    {copied ? '已複製' : '複製 URL'}
                  </button>
                  <p className="mt-4 text-xs text-zinc-500">
                    免開播測試：Simulator，或 Mock 面板{' '}
                    <span className="font-mono text-zinc-400">http://127.0.0.1:21214/</span>
                    （Settings 端點改為 <span className="font-mono">ws://127.0.0.1:21214/</span>）
                  </p>
                </div>
                <div className="border border-charcoal-700 bg-charcoal-900/40 p-5">
                  <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">目前世界</p>
                  <p className="mt-3 font-display text-2xl">
                    {snapshot.availableWorlds.find((w) => w.id === snapshot.currentWorldId)?.name ??
                      snapshot.currentWorldId}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {snapshot.availableWorlds.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        className={`px-3 py-1.5 text-sm border ${
                          w.id === snapshot.currentWorldId
                            ? 'border-cobalt-500 text-white'
                            : 'border-charcoal-600 text-zinc-400 hover:border-cobalt-500'
                        }`}
                        onClick={() => send({ type: 'setWorld', worldId: w.id })}
                      >
                        {w.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border border-charcoal-700 bg-charcoal-900/40 p-5">
                <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">
                  Raw event inspector
                </p>
                <ul className="mt-3 max-h-48 space-y-2 overflow-auto font-mono text-[11px] text-zinc-400">
                  {(snapshot.rawEvents ?? []).slice(0, 20).map((e) => (
                    <li key={e.id}>
                      <span className="text-zinc-600">
                        {new Date(e.at).toLocaleTimeString()} [{e.direction}]
                      </span>{' '}
                      {e.summary}
                    </li>
                  ))}
                  {(snapshot.rawEvents ?? []).length === 0 && (
                    <li className="text-zinc-600">尚無事件</li>
                  )}
                </ul>
              </div>
            </section>
          )}

          {section === 'characters' && (
            <section className="space-y-6">
              <header>
                <h1 className="font-display text-4xl tracking-wide">Characters</h1>
                <p className="mt-2 text-sm text-zinc-500">
                  各角色解鎖條件（本場禮物點數）。規則可在 Gift Rules 調整。
                </p>
              </header>
              <div className="grid gap-4 sm:grid-cols-2">
                {characters.map((c) => (
                  <article
                    key={c.id}
                    className="border border-charcoal-700 bg-charcoal-900/50 p-5"
                  >
                    <div className="flex items-start gap-4">
                      {c.thumbnail ? (
                        <img
                          src={`${c.thumbnail}?v=${c.id}`}
                          alt={c.displayName}
                          width={96}
                          height={96}
                          className="image-pixelated bg-black/40"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      ) : null}
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-cobalt-400">{c.id}</p>
                        <h3 className="mt-2 font-display text-2xl">{c.displayName}</h3>
                        <p className="mt-3 text-sm text-amber-200/90">
                          解鎖：{unlockLabelForCharacter(c.id, snapshot.giftRules ?? [])}
                        </p>
                        <ul className="mt-4 space-y-1 text-sm text-zinc-400">
                          <li>
                            縮放 {c.scale}x · 精靈 {c.spriteWidth}×{c.spriteHeight}
                          </li>
                          <li>
                            Idle {c.animations.idle.frames}f @ {c.animations.idle.fps}fps
                          </li>
                          <li>
                            Walk {c.animations.walk.frames}f @ {c.animations.walk.fps}fps
                          </li>
                          <li>
                            Sit {c.animations.sit.frames}f @ {c.animations.sit.fps}fps
                          </li>
                        </ul>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {section === 'worlds' && (
            <section className="space-y-6">
              <header>
                <h1 className="font-display text-4xl tracking-wide">Worlds</h1>
                <p className="mt-2 text-sm text-zinc-500">
                  模組化場景。切換無需重啟。圖層編輯器於 Phase 2。
                </p>
              </header>
              <div className="grid gap-4 sm:grid-cols-2">
                {snapshot.availableWorlds.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => send({ type: 'setWorld', worldId: w.id })}
                    className={`border p-5 text-left transition ${
                      w.id === snapshot.currentWorldId
                        ? 'border-cobalt-500 bg-charcoal-900'
                        : 'border-charcoal-700 bg-charcoal-900/40 hover:border-charcoal-600'
                    }`}
                  >
                    <p className="font-display text-2xl">{w.name}</p>
                    {w.id === snapshot.currentWorldId && (
                      <p className="mt-3 text-xs uppercase tracking-[0.18em] text-cobalt-400">
                        Active
                      </p>
                    )}
                  </button>
                ))}
              </div>
              <WorldPreview snapshot={snapshot} className="border border-charcoal-700" />
            </section>
          )}

          {section === 'giftRules' && (
            <GiftRulesPanel rules={snapshot.giftRules ?? []} send={send} />
          )}

          {section === 'viewers' && <ViewersPanel snapshot={snapshot} send={send} />}

          {section === 'simulator' && <SimulatorPanel send={send} />}

          {section === 'settings' && (
            <SettingsPanel settings={snapshot.settings} send={send} />
          )}
        </main>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="border border-charcoal-700 bg-charcoal-900/40 p-4">
      <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">{label}</p>
      <p className={`mt-2 text-xl ${accent ? 'text-cobalt-400' : 'text-zinc-100'}`}>{value}</p>
    </div>
  );
}
