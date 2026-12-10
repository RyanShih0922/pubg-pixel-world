import { useEffect, useRef, useState } from 'react';
import { listCharacters } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';
import { OverlayCanvas } from '@/overlay/OverlayCanvas';
import type { AppSnapshot, ClientMessage } from '@/shared/types';
import { RuntimeSocket } from '@/shared/wsClient';

const CHARACTERS = listCharacters();
const DISPLAY_ORDER = ['mummy_01', 'black_mummy_01', 'pharaoh_01', 'shark_01'];
const PUBLIC_CHARACTERS = CHARACTERS.filter((c) => c.id !== 'purple_shark_01').sort(
  (a, b) => DISPLAY_ORDER.indexOf(a.id) - DISPLAY_ORDER.indexOf(b.id),
);

function getRulePoints(rules: GiftUnlockRule[], characterId: string): number {
  const rule = rules.find((r) => r.characterId === characterId);
  const cond = rule?.conditions.find((c) => c.type === 'sessionCoins');
  return cond && cond.type === 'sessionCoins' ? cond.min : 0;
}

function getRuleEnabled(rules: GiftUnlockRule[], characterId: string): boolean {
  const rule = rules.find((r) => r.characterId === characterId);
  return rule ? rule.enabled : true;
}

export function OverlayPage() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [username, setUsername] = useState('');
  const [characterId, setCharacterId] = useState(PUBLIC_CHARACTERS[0]?.id ?? 'mummy_01');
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
  const rules = snapshot?.giftRules ?? [];

  const addOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim().replace(/^@+/, '');
    if (!cleaned) return;
    send({ type: 'assignByUsername', username: cleaned, characterId });
    setUsername('');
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

  const panelStyle: React.CSSProperties = {
    marginTop: 12,
    width,
    boxSizing: 'border-box',
    padding: '12px 16px',
    background: 'rgba(18, 18, 20, 0.94)',
    border: '1px solid #3f3f46',
    borderRadius: 8,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#e4e4e7',
    fontSize: 13,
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

      {/* 0. 直播連線開關（按「開始直播」才連線／掃描 TikFinity） */}
      <div
        style={{
          ...panelStyle,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={() =>
              send({ type: 'setStreamActive', active: !(snapshot?.streamActive ?? false) })
            }
            style={{
              padding: '7px 16px',
              fontSize: 13,
              fontWeight: 700,
              color: '#ffffff',
              background: snapshot?.streamActive ? '#dc2626' : '#16a34a',
              border: `1px solid ${snapshot?.streamActive ? '#ef4444' : '#22c55e'}`,
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            {snapshot?.streamActive ? '⏹ 停止直播（斷開 TikFinity）' : '▶ 開始直播（連線 TikFinity）'}
          </button>
          <span style={{ fontSize: 12, color: '#a1a1aa' }}>
            狀態：
            <strong
              style={{
                color:
                  !snapshot?.streamActive
                    ? '#a1a1aa'
                    : snapshot.tikfinityStatus === 'connected'
                      ? '#4ade80'
                      : '#facc15',
              }}
            >
              {!snapshot?.streamActive
                ? '待機中（未掃描）'
                : snapshot.tikfinityStatus === 'connected'
                  ? '已連線 TikFinity'
                  : '掃描連線中…'}
            </strong>
          </span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#facc15' }}>
          ⚠ 開播前請先按「開始直播」
        </span>
      </div>

      {/* 1. 畫面設定（上限人數、角色大小、背景主題） */}
      {snapshot && (
        <div
          style={{
            ...panelStyle,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <strong>畫面設定</strong>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#a1a1aa' }}>
            <span>上限人數</span>
            <select
              value={snapshot.settings.maxActiveCharacters}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  settings: { maxActiveCharacters: Number(e.target.value) },
                })
              }
              style={{
                padding: '4px 8px',
                fontSize: 12,
                color: '#f4f4f5',
                background: '#18181b',
                border: '1px solid #3f3f46',
                borderRadius: 6,
              }}
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((n) => (
                <option key={n} value={n}>
                  {n} 人
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#a1a1aa' }}>
            <span>角色大小</span>
            <select
              value={Number(snapshot.settings.characterScale.toFixed(1))}
              onChange={(e) =>
                send({
                  type: 'updateSettings',
                  settings: { characterScale: Number(e.target.value) },
                })
              }
              style={{
                padding: '4px 8px',
                fontSize: 12,
                color: '#f4f4f5',
                background: '#18181b',
                border: '1px solid #3f3f46',
                borderRadius: 6,
              }}
            >
              {[0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.5].map((s) => (
                <option key={s} value={s}>
                  {s.toFixed(1)}x
                </option>
              ))}
            </select>
          </label>

          {snapshot.availableWorlds.length > 0 && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#a1a1aa' }}>
              <span>背景主題</span>
              <select
                value={snapshot.currentWorldId}
                onChange={(e) => send({ type: 'setWorld', worldId: e.target.value })}
                style={{
                  padding: '4px 8px',
                  fontSize: 12,
                  color: '#f4f4f5',
                  background: '#18181b',
                  border: '1px solid #3f3f46',
                  borderRadius: 6,
                }}
              >
                {snapshot.availableWorlds.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#a1a1aa' }}>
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
              style={{
                padding: '4px 8px',
                fontSize: 12,
                color: '#f4f4f5',
                background: '#18181b',
                border: '1px solid #3f3f46',
                borderRadius: 6,
              }}
            >
              <option value="AUTO">自動</option>
              <option value="WALK">走路</option>
              <option value="IDLE">站立</option>
              <option value="SIT">坐下</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() =>
              send({
                type: 'setVictoryStatue',
                active: !(snapshot.victoryStatueActive ?? false),
              })
            }
            style={{
              marginLeft: 'auto',
              padding: '6px 14px',
              fontSize: 13,
              fontWeight: 700,
              color: snapshot.victoryStatueActive ? '#ffffff' : '#18181b',
              background: snapshot.victoryStatueActive ? '#b45309' : '#facc15',
              border: `1px solid ${snapshot.victoryStatueActive ? '#f59e0b' : '#fde047'}`,
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            {snapshot.victoryStatueActive ? '🏆 勝利雕像：開（點此關閉）' : '🏆 召喚勝利雕像'}
          </button>
        </div>
      )}

      {/* 2. 角色一覽與解鎖點數設定（OBS 設 1080x194 時不會拍到） */}
      <form onSubmit={saveUnlockPoints} style={panelStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 10,
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <strong>角色解鎖點數設定（單場直播送禮累計達標自動換裝）</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {savedToast && (
              <span style={{ color: '#4ade80', fontSize: 12 }}>已儲存並套用 ✓</span>
            )}
            <button
              type="submit"
              style={{
                padding: '5px 14px',
                fontSize: 13,
                fontWeight: 600,
                color: '#ffffff',
                background: '#16a34a',
                border: '1px solid #22c55e',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              儲存點數
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${PUBLIC_CHARACTERS.length}, minmax(0, 1fr))`,
            gap: 10,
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
                  gap: 10,
                  padding: '8px 10px',
                  background: '#18181b',
                  border: `1px solid ${isEnabled ? '#3f3f46' : '#27272a'}`,
                  borderRadius: 8,
                  opacity: isEnabled ? 1 : 0.5,
                }}
              >
                <img
                  src={c.thumbnail}
                  alt={c.displayName}
                  style={{
                    width: 46,
                    height: 46,
                    objectFit: 'contain',
                    imageRendering: 'pixelated',
                    background: '#27272a',
                    borderRadius: 6,
                    padding: 2,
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
                      marginBottom: 4,
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {c.displayName}
                    </span>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: 11,
                        color: isEnabled ? '#4ade80' : '#a1a1aa',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={(e) =>
                          setDraftEnabled((prev) => ({ ...prev, [c.id]: e.target.checked }))
                        }
                        style={{ cursor: 'pointer', margin: 0 }}
                      />
                      <span>{isEnabled ? '啟用' : '停用'}</span>
                    </label>
                  </div>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      color: '#a1a1aa',
                    }}
                  >
                    <span>≥</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      disabled={!isEnabled}
                      value={currentVal}
                      onChange={(e) =>
                        setDraftPoints((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      style={{
                        width: 72,
                        padding: '3px 6px',
                        fontSize: 13,
                        color: '#f4f4f5',
                        background: '#09090b',
                        border: '1px solid #3f3f46',
                        borderRadius: 5,
                        outline: 'none',
                      }}
                    />
                    <span>點</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </form>

      {/* 1b. 空投設定（開關與送禮門檻幣數） */}
      {snapshot && (
        <form
          onSubmit={saveAirdrop}
          style={{ ...panelStyle, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}
        >
          <strong>空投設定</strong>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: snapshot.settings.airdropEnabled ? '#4ade80' : '#a1a1aa',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={snapshot.settings.airdropEnabled}
              onChange={(e) =>
                send({ type: 'updateSettings', settings: { airdropEnabled: e.target.checked } })
              }
              style={{ cursor: 'pointer', margin: 0 }}
            />
            <span>{snapshot.settings.airdropEnabled ? '啟用' : '停用'}</span>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#a1a1aa' }}>
            <span>單次送禮 ≥</span>
            <input
              type="number"
              min={1}
              max={9999}
              step={1}
              value={airdropDraft ?? String(snapshot.settings.airdropMinCoins)}
              onChange={(e) => setAirdropDraft(e.target.value)}
              style={{
                width: 72,
                padding: '4px 8px',
                fontSize: 12,
                color: '#f4f4f5',
                background: '#18181b',
                border: '1px solid #3f3f46',
                borderRadius: 6,
              }}
            />
            <span>幣時掉落空投</span>
          </label>

          <button
            type="submit"
            style={{
              padding: '5px 14px',
              fontSize: 13,
              fontWeight: 600,
              color: '#ffffff',
              background: '#16a34a',
              border: '1px solid #22c55e',
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            儲存
          </button>
          {airdropSaved && <span style={{ color: '#4ade80', fontSize: 12 }}>已儲存並套用 ✓</span>}
        </form>
      )}

      {/* 2. 實況主 @ 固定名單設定區 */}
      <div style={panelStyle}>
        <form
          onSubmit={addOverride}
          style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
        >
          <strong style={{ marginRight: 4 }}>@ 固定名單</strong>
          <input
            type="text"
            placeholder="輸入 TikTok @帳號（不含 @ 也可）"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            style={{
              width: 240,
              padding: '6px 10px',
              fontSize: 13,
              color: '#f4f4f5',
              background: '#18181b',
              border: '1px solid #3f3f46',
              borderRadius: 6,
              outline: 'none',
            }}
          />
          <select
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
            style={{
              padding: '6px 10px',
              fontSize: 13,
              color: '#f4f4f5',
              background: '#18181b',
              border: '1px solid #3f3f46',
              borderRadius: 6,
            }}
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
              padding: '6px 14px',
              fontSize: 13,
              fontWeight: 600,
              color: '#ffffff',
              background: '#2563eb',
              border: '1px solid #3b82f6',
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            新增固定
          </button>
        </form>

        {overrides.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {overrides.map((item) => (
              <span
                key={item.username}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  background: '#27272a',
                  border: '1px solid #3f3f46',
                  borderRadius: 999,
                  fontSize: 12,
                }}
              >
                <span>@{item.username}</span>
                <span style={{ color: '#93c5fd' }}>→ {charName(item.characterId)}</span>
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
                    fontSize: 13,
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
    </div>
  );
}
