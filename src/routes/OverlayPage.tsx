import { useEffect, useRef, useState } from 'react';
import { listCharacters } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';
import { OverlayCanvas } from '@/overlay/OverlayCanvas';
import type { AppSnapshot, ClientMessage } from '@/shared/types';
import { RuntimeSocket } from '@/shared/wsClient';

const CHARACTERS = listCharacters();
const DISPLAY_ORDER = ['mummy_01', 'black_mummy_01', 'fire_mummy_01', 'ice_mummy_01', 'pharaoh_01', 'miravix_01', 'shark_01', 'ice_cube_01', 'duck_01'];
const PUBLIC_CHARACTERS = CHARACTERS.filter((c) => c.id !== 'purple_shark_01').sort(
  (a, b) => DISPLAY_ORDER.indexOf(a.id) - DISPLAY_ORDER.indexOf(b.id),
);

function getRulePoints(rules: GiftUnlockRule[], characterId: string): number {
  const rule = rules.find((r) => r.characterId === characterId);
  const cond = rule?.conditions.find((c) => c.type === 'sessionCoins');
  return cond && cond.type === 'sessionCoins' ? cond.min : 67;
}

function getRuleEnabled(rules: GiftUnlockRule[], characterId: string): boolean {
  const rule = rules.find((r) => r.characterId === characterId);
  return rule ? rule.enabled : false;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: 0,
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        color: checked ? '#4ade80' : '#71717a',
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      <span
        style={{
          position: 'relative',
          width: 34,
          height: 20,
          borderRadius: 999,
          background: checked ? '#16a34a' : '#27272a',
          border: `1px solid ${checked ? '#22c55e' : '#3f3f46'}`,
          transition: 'background 0.15s ease, border-color 0.15s ease',
          display: 'inline-block',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: 2,
            left: checked ? 16 : 2,
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: '#ffffff',
            transition: 'left 0.15s ease',
          }}
        />
      </span>
      {label && <span>{label}</span>}
    </button>
  );
}

export function OverlayPage() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<'unlock' | 'airdrop' | 'whitelist' | 'manual'>('unlock');
  const [username, setUsername] = useState('');
  const [characterId, setCharacterId] = useState(PUBLIC_CHARACTERS[0]?.id ?? 'mummy_01');
  const [manualName, setManualName] = useState('');
  const [manualCharId, setManualCharId] = useState(PUBLIC_CHARACTERS[0]?.id ?? 'mummy_01');
  const [manualAlwaysActive, setManualAlwaysActive] = useState(true);
  const [draftPoints, setDraftPoints] = useState<Record<string, string>>({});
  const [draftEnabled, setDraftEnabled] = useState<Record<string, boolean>>({});
  const [savedToast, setSavedToast] = useState(false);
  // 空投門檻草稿（null = 沿用伺服器目前值）
  const [airdropDraft, setAirdropDraft] = useState<string | null>(null);
  const [airdropSaved, setAirdropSaved] = useState(false);
  const socketRef = useRef<RuntimeSocket | null>(null);

  useEffect(() => {
    document.body.classList.add('overlay-mode');
    document.documentElement.style.background = 'transparent';
    document.title = 'Pixel World Overlay';

    const socket = new RuntimeSocket(setSnapshot);
    socketRef.current = socket;
    socket.connect();

    return () => {
      socket.dispose();
      socketRef.current = null;
      document.body.classList.remove('overlay-mode');
    };
  }, []);

  // 當伺服器規則更新且使用者未正在編輯時同步草稿
  useEffect(() => {
    if (!snapshot) return;
    setDraftPoints((prev) => {
      const next = { ...prev };
      for (const c of PUBLIC_CHARACTERS) {
        if (next[c.id] === undefined) {
          next[c.id] = String(getRulePoints(snapshot.giftRules, c.id));
        }
      }
      return next;
    });
    setDraftEnabled((prev) => {
      const next = { ...prev };
      for (const c of PUBLIC_CHARACTERS) {
        if (next[c.id] === undefined) {
          next[c.id] = getRuleEnabled(snapshot.giftRules, c.id);
        }
      }
      return next;
    });
  }, [snapshot]);

  const send = (msg: ClientMessage) => socketRef.current?.send(msg);

  const width = snapshot?.settings.width ?? 1080;
  const height = snapshot?.settings.height ?? 194;
  const overrides = snapshot?.usernameOverrides ?? [];
  const manualCharacters = snapshot?.manualCharacters ?? [];
  const rules = snapshot?.giftRules ?? [];

  const addOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim().replace(/^@+/, '');
    if (!cleaned) return;
    send({ type: 'assignByUsername', username: cleaned, characterId });
    setUsername('');
  };

  const addManualChar = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualName.trim();
    if (!cleaned) return;
    send({
      type: 'addManualCharacter',
      displayName: cleaned,
      characterId: manualCharId,
      alwaysActive: manualAlwaysActive,
    });
    setManualName('');
  };

  const saveUnlockPoints = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot) return;
    const updated: GiftUnlockRule[] = snapshot.giftRules.map((rule) => {
      const raw = draftPoints[rule.characterId];
      const enabled = draftEnabled[rule.characterId] ?? rule.enabled;
      if (raw === undefined) return { ...rule, enabled };
      const num = Math.max(1, Math.floor(Number(raw) || 1));
      return {
        ...rule,
        enabled,
        name: `Session gift points ≥ ${num} → ${charName(rule.characterId)}`,
        conditions: rule.conditions.map((c) =>
          c.type === 'sessionCoins' ? { ...c, min: num } : c,
        ),
      };
    });
    // 依點數高到低重設 priority，確保高門檻角色永遠優先
    const sorted = [...updated].sort((a, b) => {
      const pa = a.conditions.find((c) => c.type === 'sessionCoins');
      const pb = b.conditions.find((c) => c.type === 'sessionCoins');
      const va = pa && pa.type === 'sessionCoins' ? pa.min : 0;
      const vb = pb && pb.type === 'sessionCoins' ? pb.min : 0;
      return vb - va;
    });
    const withPriority = sorted.map((r, idx) => ({
      ...r,
      priority: (sorted.length - idx) * 100,
    }));
    send({ type: 'setGiftRules', rules: withPriority });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const saveAirdrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot) return;
    const raw = airdropDraft ?? String(snapshot.settings.airdropMinCoins);
    const num = Math.min(9999, Math.max(1, Math.floor(Number(raw) || 1)));
    send({ type: 'updateSettings', settings: { airdropMinCoins: num } });
    setAirdropDraft(null);
    setAirdropSaved(true);
    window.setTimeout(() => setAirdropSaved(false), 1800);
  };

  const charName = (id: string) =>
    CHARACTERS.find((c) => c.id === id)?.displayName ?? id;

  const isLive = snapshot?.streamActive ?? false;
  const isConnected = isLive && snapshot?.tikfinityStatus === 'connected';
  const statusDotColor = !isLive ? '#71717a' : isConnected ? '#4ade80' : '#facc15';
  const statusText = !isLive
    ? '待機中（未掃描）'
    : isConnected
      ? '已連線 TikFinity'
      : '掃描連線中…';

  const cardStyle: React.CSSProperties = {
    boxSizing: 'border-box',
    padding: '16px 20px',
    background: 'rgba(15, 16, 20, 0.94)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
  };

  const fieldLabelStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    fontSize: 11,
    fontWeight: 600,
    color: '#a1a1aa',
    letterSpacing: '0.02em',
  };

  const controlStyle: React.CSSProperties = {
    padding: '7px 10px',
    fontSize: 13,
    color: '#f4f4f5',
    background: '#18181b',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: 8,
    outline: 'none',
  };

  const primaryBtnStyle: React.CSSProperties = {
    padding: '7px 14px',
    fontSize: 13,
    fontWeight: 600,
    color: '#ffffff',
    background: '#16a34a',
    border: '1px solid #22c55e',
    borderRadius: 8,
    cursor: 'pointer',
  };

  return (
    <div style={{ margin: 0, padding: 0, background: 'transparent' }}>
      {/* OBS 擷取區域：嚴格維持 width x height (預設 1080x194) */}
      <div
        style={{
          margin: 0,
          padding: 0,
          width,
          height,
          overflow: 'hidden',
          background: 'transparent',
        }}
      >
        <OverlayCanvas snapshot={snapshot} />
      </div>

      {/* 主播控制區（OBS 設 1080x194 時不會拍到） */}
      <div
        style={{
          width,
          boxSizing: 'border-box',
          marginTop: 14,
          paddingBottom: 28,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          color: '#e4e4e7',
          fontSize: 13,
        }}
      >
        {/* 1. 直播連線卡片 */}
        <div
          style={{
            ...cardStyle,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => send({ type: 'setStreamActive', active: !isLive })}
              style={{
                padding: '9px 18px',
                fontSize: 13,
                fontWeight: 700,
                color: '#ffffff',
                background: isLive ? '#dc2626' : '#16a34a',
                border: `1px solid ${isLive ? '#ef4444' : '#22c55e'}`,
                borderRadius: 9,
                cursor: 'pointer',
                boxShadow: isLive
                  ? '0 0 0 3px rgba(220, 38, 38, 0.18)'
                  : '0 0 0 3px rgba(22, 163, 74, 0.18)',
              }}
            >
              {isLive ? '⏹ 停止直播（斷開 TikFinity）' : '▶ 開始直播（連線 TikFinity）'}
            </button>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: 999,
                fontSize: 12,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: statusDotColor,
                  boxShadow: isLive ? `0 0 8px ${statusDotColor}` : 'none',
                }}
              />
              <span style={{ color: '#a1a1aa' }}>狀態</span>
              <strong style={{ color: statusDotColor }}>{statusText}</strong>
            </div>
          </div>

          <span
            style={{
              padding: '5px 11px',
              borderRadius: 999,
              background: 'rgba(250, 204, 21, 0.1)',
              border: '1px solid rgba(250, 204, 21, 0.25)',
              fontSize: 12,
              fontWeight: 600,
              color: '#facc15',
            }}
          >
            ⚠ 開播前請先按「開始直播」
          </span>
        </div>

        {/* 2. 畫面設定與勝利雕像卡片（常駐顯示） */}
        {snapshot && (
          <div style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ alignSelf: 'center', marginRight: 6 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#fafafa' }}>畫面設定</div>
                  <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>即時套用到直播畫面</div>
                </div>

                <label style={fieldLabelStyle}>
                  <span>上限人數</span>
                  <select
                    value={snapshot.settings.maxActiveCharacters}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        settings: { maxActiveCharacters: Number(e.target.value) },
                      })
                    }
                    style={{ ...controlStyle, minWidth: 92 }}
                  >
                    {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((n) => (
                      <option key={n} value={n}>
                        {n} 人
                      </option>
                    ))}
                  </select>
                </label>

                <label style={fieldLabelStyle}>
                  <span>角色大小</span>
                  <select
                    value={Number(snapshot.settings.characterScale.toFixed(1))}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        settings: { characterScale: Number(e.target.value) },
                      })
                    }
                    style={{ ...controlStyle, minWidth: 92 }}
                  >
                    {[0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.5].map((s) => (
                      <option key={s} value={s}>
                        {s.toFixed(1)}x
                      </option>
                    ))}
                  </select>
                </label>

                {snapshot.availableWorlds.length > 0 && (
                  <label style={fieldLabelStyle}>
                    <span>背景主題</span>
                    <select
                      value={snapshot.currentWorldId}
                      onChange={(e) => send({ type: 'setWorld', worldId: e.target.value })}
                      style={{ ...controlStyle, minWidth: 132 }}
                    >
                      {snapshot.availableWorlds.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label style={fieldLabelStyle}>
                  <span>角色姿勢</span>
                  <select
                    value={snapshot.poseOverride ?? 'AUTO'}
                    onChange={(e) => {
                      const v = e.target.value;
                      send({
                        type: 'setPoseOverride',
                        pose: v === 'AUTO' ? null : (v as 'WALK' | 'IDLE' | 'SIT'),
                      });
                    }}
                    style={{ ...controlStyle, minWidth: 96 }}
                  >
                    <option value="AUTO">自動</option>
                    <option value="WALK">走路</option>
                    <option value="IDLE">站立</option>
                    <option value="SIT">坐下</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  send({
                    type: 'setVictoryStatue',
                    active: !(snapshot.victoryStatueActive ?? false),
                  })
                }
                style={{
                  padding: '9px 16px',
                  fontSize: 13,
                  fontWeight: 700,
                  color: snapshot.victoryStatueActive ? '#ffffff' : '#18181b',
                  background: snapshot.victoryStatueActive ? '#b45309' : '#facc15',
                  border: `1px solid ${snapshot.victoryStatueActive ? '#f59e0b' : '#fde047'}`,
                  borderRadius: 9,
                  cursor: 'pointer',
                  boxShadow: snapshot.victoryStatueActive
                    ? '0 0 0 3px rgba(245, 158, 11, 0.22)'
                    : 'none',
                }}
              >
                {snapshot.victoryStatueActive ? '🏆 勝利雕像：開（點此關閉）' : '🏆 召喚勝利雕像'}
              </button>
            </div>
          </div>
        )}

        {/* 標籤頁切換列 */}
        <div
          role="tablist"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: 5,
            background: 'rgba(18, 18, 22, 0.94)',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            borderRadius: 12,
            alignSelf: 'flex-start',
          }}
        >
          {(
            [
              { id: 'unlock', label: '角色解鎖點數' },
              { id: 'airdrop', label: '空投設定' },
              {
                id: 'whitelist',
                label:
                  overrides.length > 0 ? `@ 固定名單 (${overrides.length})` : '@ 固定名單',
              },
              {
                id: 'manual',
                label:
                  manualCharacters.length > 0
                    ? `手動角色 (${manualCharacters.length})`
                    : '手動角色',
              },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: selected ? 700 : 500,
                  color: selected ? '#ffffff' : '#a1a1aa',
                  background: selected ? '#2563eb' : 'transparent',
                  border: selected
                    ? '1px solid #3b82f6'
                    : '1px solid transparent',
                  borderRadius: 9,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab: 空投設定 */}
        {activeTab === 'airdrop' && snapshot && (
          <form onSubmit={saveAirdrop} style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#fafafa' }}>空投設定</div>
                <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                  單次或連擊送禮達標掉落空投
                </div>
              </div>
              <ToggleSwitch
                checked={snapshot.settings.airdropEnabled}
                label={snapshot.settings.airdropEnabled ? '已啟用' : '已停用'}
                onChange={(next) =>
                  send({ type: 'updateSettings', settings: { airdropEnabled: next } })
                }
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                opacity: snapshot.settings.airdropEnabled ? 1 : 0.55,
              }}
            >
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  color: '#a1a1aa',
                }}
              >
                <span>單次送禮 ≥</span>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  step={1}
                  disabled={!snapshot.settings.airdropEnabled}
                  value={airdropDraft ?? String(snapshot.settings.airdropMinCoins)}
                  onChange={(e) => setAirdropDraft(e.target.value)}
                  style={{
                    ...controlStyle,
                    width: 78,
                    padding: '6px 8px',
                    background: '#09090b',
                  }}
                />
                <span>幣</span>
              </label>

              <button type="submit" style={primaryBtnStyle}>
                儲存
              </button>
              {airdropSaved && (
                <span style={{ color: '#4ade80', fontSize: 12, fontWeight: 600 }}>
                  已套用 ✓
                </span>
              )}
            </div>
          </form>
        )}

        {/* Tab 2: 角色解鎖點數設定 */}
        {activeTab === 'unlock' && (
          <form onSubmit={saveUnlockPoints} style={cardStyle}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#fafafa' }}>角色解鎖點數設定</div>
              <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                單場直播送禮累計達標自動換裝；若多隻角色設成相同點數，達標時會隨機抽一隻
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {savedToast && (
                <span style={{ color: '#4ade80', fontSize: 12, fontWeight: 600 }}>
                  已儲存並套用 ✓
                </span>
              )}
              <button type="submit" style={primaryBtnStyle}>
                儲存點數
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            {PUBLIC_CHARACTERS.map((c) => {
              const currentVal = draftPoints[c.id] ?? String(getRulePoints(rules, c.id));
              const isEnabled = draftEnabled[c.id] ?? getRuleEnabled(rules, c.id);
              return (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px',
                    background: isEnabled
                      ? 'rgba(255, 255, 255, 0.035)'
                      : 'rgba(255, 255, 255, 0.015)',
                    border: `1px solid ${
                      isEnabled ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.05)'
                    }`,
                    borderRadius: 11,
                    opacity: isEnabled ? 1 : 0.55,
                    transition: 'opacity 0.15s ease',
                  }}
                >
                  <img
                    src={c.thumbnail}
                    alt={c.displayName}
                    style={{
                      width: 50,
                      height: 50,
                      objectFit: 'contain',
                      imageRendering: 'pixelated',
                      background: 'rgba(0, 0, 0, 0.35)',
                      border: '1px solid rgba(255, 255, 255, 0.07)',
                      borderRadius: 9,
                      padding: 3,
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        marginBottom: 8,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: 13,
                          color: '#fafafa',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {c.displayName}
                      </span>
                      <ToggleSwitch
                        checked={isEnabled}
                        onChange={(next) =>
                          setDraftEnabled((prev) => ({ ...prev, [c.id]: next }))
                        }
                      />
                    </div>
                    {isEnabled ? (
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          color: '#a1a1aa',
                        }}
                      >
                        <span>≥</span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={currentVal}
                          onChange={(e) =>
                            setDraftPoints((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          style={{
                            ...controlStyle,
                            width: 74,
                            padding: '4px 8px',
                            background: '#09090b',
                          }}
                        />
                        <span>點</span>
                      </label>
                    ) : (
                      <div style={{ fontSize: 12, color: '#71717a', padding: '5px 0' }}>
                        已停用（不靠點數解鎖）
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </form>
        )}

        {/* Tab 3: @ 固定名單 */}
        {activeTab === 'whitelist' && (
          <div style={cardStyle}>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#fafafa' }}>@ 固定名單</div>
              <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                指定觀眾固定使用特定角色
              </div>
            </div>

            <form
              onSubmit={addOverride}
              style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
            >
              <input
                type="text"
                placeholder="輸入 TikTok @帳號（不含 @ 也可）"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{
                  ...controlStyle,
                  flex: '1 1 180px',
                  minWidth: 160,
                  background: '#09090b',
                }}
              />
              <select
                value={characterId}
                onChange={(e) => setCharacterId(e.target.value)}
                style={controlStyle}
              >
                {PUBLIC_CHARACTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                style={{
                  padding: '7px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#ffffff',
                  background: '#2563eb',
                  border: '1px solid #3b82f6',
                  borderRadius: 8,
                  cursor: 'pointer',
                }}
              >
                新增固定
              </button>
            </form>

            {overrides.length > 0 && (
              <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {overrides.map((item) => (
                  <span
                    key={item.username}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 11px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: 999,
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: '#f4f4f5', fontWeight: 500 }}>@{item.username}</span>
                    <span style={{ color: '#60a5fa' }}>→ {charName(item.characterId)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        send({
                          type: 'assignByUsername',
                          username: item.username,
                          characterId: null,
                        })
                      }
                      style={{
                        marginLeft: 2,
                        padding: '0 4px',
                        background: 'transparent',
                        border: 'none',
                        color: '#a1a1aa',
                        cursor: 'pointer',
                        fontSize: 14,
                        lineHeight: 1,
                      }}
                      title="移除"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: 手動新增角色（主播常駐模式） */}
        {activeTab === 'manual' && (
          <div style={cardStyle}>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#fafafa' }}>手動新增角色</div>
              <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                手動加入角色到畫面；開啟「主播常駐」後不會因閒置坐下或離場
              </div>
            </div>

            <form
              onSubmit={addManualChar}
              style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
            >
              <input
                type="text"
                placeholder="輸入角色名稱（例如：主播）"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                style={{
                  ...controlStyle,
                  flex: '1 1 180px',
                  minWidth: 160,
                  background: '#09090b',
                }}
              />
              <select
                value={manualCharId}
                onChange={(e) => setManualCharId(e.target.value)}
                style={controlStyle}
              >
                {PUBLIC_CHARACTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
              </select>
              <ToggleSwitch
                checked={manualAlwaysActive}
                label="主播常駐（不閒置、不離場）"
                onChange={setManualAlwaysActive}
              />
              <button
                type="submit"
                style={{
                  padding: '7px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#ffffff',
                  background: '#2563eb',
                  border: '1px solid #3b82f6',
                  borderRadius: 8,
                  cursor: 'pointer',
                }}
              >
                新增角色
              </button>
            </form>

            {manualCharacters.length > 0 && (
              <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {manualCharacters.map((item) => {
                  const def = PUBLIC_CHARACTERS.find((c) => c.id === item.characterId);
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '8px 12px',
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid rgba(255, 255, 255, 0.09)',
                        borderRadius: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {def && (
                          <img
                            src={def.thumbnail}
                            alt={def.displayName}
                            style={{
                              width: 34,
                              height: 34,
                              objectFit: 'contain',
                              imageRendering: 'pixelated',
                              background: 'rgba(0, 0, 0, 0.35)',
                              borderRadius: 7,
                              padding: 2,
                            }}
                          />
                        )}
                        <div>
                          <div style={{ fontWeight: 700, color: '#fafafa', fontSize: 13 }}>
                            {item.displayName}
                          </div>
                          <div style={{ fontSize: 11, color: '#9ca3af' }}>
                            {charName(item.characterId)}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <ToggleSwitch
                          checked={item.alwaysActive}
                          label={item.alwaysActive ? '主播常駐：開' : '主播常駐：關'}
                          onChange={(next) =>
                            send({
                              type: 'toggleManualCharacterAlwaysActive',
                              id: item.id,
                              alwaysActive: next,
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() => send({ type: 'removeManualCharacter', id: item.id })}
                          style={{
                            padding: '5px 10px',
                            fontSize: 12,
                            color: '#fca5a5',
                            background: 'rgba(220, 38, 38, 0.14)',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            borderRadius: 7,
                            cursor: 'pointer',
                          }}
                        >
                          移除
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
