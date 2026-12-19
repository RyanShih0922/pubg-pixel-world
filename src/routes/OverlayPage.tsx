import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { listCharacters } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';
import { OverlayCanvas } from '@/overlay/OverlayCanvas';
import { defaultCarGiftVehicleSetting } from '@/shared/config';
import type { AppSnapshot, CarGiftVehicleSetting, ClientMessage, SessionGiftItem } from '@/shared/types';
import { RuntimeSocket } from '@/shared/wsClient';
import { listVehicles } from '@/vehicles/registry';

const CHARACTERS = listCharacters();
const DISPLAY_ORDER = ['mummy_01', 'black_mummy_01', 'fire_mummy_01', 'ice_mummy_01', 'pharaoh_01', 'miravix_01', 'shark_01', 'ice_cube_01', 'duck_01'];
const PUBLIC_CHARACTERS = CHARACTERS.filter((c) => c.id !== 'purple_shark_01').sort(
  (a, b) => DISPLAY_ORDER.indexOf(a.id) - DISPLAY_ORDER.indexOf(b.id),
);
const VEHICLES = listVehicles();

const UI_THEME_KEY = 'overlayUiTheme';
type UiTheme = 'dark' | 'light';

type ThemeTokens = {
  pageBg: string;
  text: string;
  textStrong: string;
  textMuted: string;
  textSoft: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  controlBg: string;
  controlBorder: string;
  controlText: string;
  inputBg: string;
  chipBg: string;
  chipBorder: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabIdle: string;
  itemBg: string;
  itemBgOff: string;
  itemBorder: string;
  itemBorderOff: string;
  thumbBg: string;
  thumbBorder: string;
  switchOff: string;
  switchOffBorder: string;
  switchLabelOff: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
  ok: string;
  accent: string;
  dangerSoftBg: string;
  dangerSoftBorder: string;
  dangerSoftText: string;
};

const THEMES: Record<UiTheme, ThemeTokens> = {
  dark: {
    pageBg: '#0a0a0b',
    text: '#e4e4e7',
    textStrong: '#fafafa',
    textMuted: '#a1a1aa',
    textSoft: '#71717a',
    cardBg: '#111114',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    cardShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
    controlBg: '#18181b',
    controlBorder: 'rgba(255, 255, 255, 0.12)',
    controlText: '#f4f4f5',
    inputBg: '#09090b',
    chipBg: 'rgba(255, 255, 255, 0.04)',
    chipBorder: 'rgba(255, 255, 255, 0.08)',
    tabBarBg: '#121216',
    tabBarBorder: 'rgba(255, 255, 255, 0.09)',
    tabIdle: '#a1a1aa',
    itemBg: 'rgba(255, 255, 255, 0.035)',
    itemBgOff: 'rgba(255, 255, 255, 0.015)',
    itemBorder: 'rgba(255, 255, 255, 0.1)',
    itemBorderOff: 'rgba(255, 255, 255, 0.05)',
    thumbBg: 'rgba(0, 0, 0, 0.35)',
    thumbBorder: 'rgba(255, 255, 255, 0.07)',
    switchOff: '#27272a',
    switchOffBorder: '#3f3f46',
    switchLabelOff: '#71717a',
    warnBg: 'rgba(250, 204, 21, 0.1)',
    warnBorder: 'rgba(250, 204, 21, 0.25)',
    warnText: '#facc15',
    ok: '#4ade80',
    accent: '#60a5fa',
    dangerSoftBg: 'rgba(220, 38, 38, 0.14)',
    dangerSoftBorder: 'rgba(239, 68, 68, 0.35)',
    dangerSoftText: '#fca5a5',
  },
  light: {
    pageBg: '#f4f4f5',
    text: '#27272a',
    textStrong: '#18181b',
    textMuted: '#52525b',
    textSoft: '#71717a',
    cardBg: '#ffffff',
    cardBorder: 'rgba(24, 24, 27, 0.12)',
    cardShadow: '0 8px 24px rgba(24, 24, 27, 0.08)',
    controlBg: '#ffffff',
    controlBorder: 'rgba(24, 24, 27, 0.16)',
    controlText: '#18181b',
    inputBg: '#f4f4f5',
    chipBg: 'rgba(24, 24, 27, 0.04)',
    chipBorder: 'rgba(24, 24, 27, 0.1)',
    tabBarBg: '#ffffff',
    tabBarBorder: 'rgba(24, 24, 27, 0.12)',
    tabIdle: '#71717a',
    itemBg: 'rgba(24, 24, 27, 0.035)',
    itemBgOff: 'rgba(24, 24, 27, 0.02)',
    itemBorder: 'rgba(24, 24, 27, 0.12)',
    itemBorderOff: 'rgba(24, 24, 27, 0.07)',
    thumbBg: 'rgba(24, 24, 27, 0.06)',
    thumbBorder: 'rgba(24, 24, 27, 0.1)',
    switchOff: '#d4d4d8',
    switchOffBorder: '#a1a1aa',
    switchLabelOff: '#71717a',
    warnBg: 'rgba(234, 179, 8, 0.12)',
    warnBorder: 'rgba(202, 138, 4, 0.35)',
    warnText: '#a16207',
    ok: '#16a34a',
    accent: '#2563eb',
    dangerSoftBg: 'rgba(220, 38, 38, 0.08)',
    dangerSoftBorder: 'rgba(220, 38, 38, 0.28)',
    dangerSoftText: '#dc2626',
  },
};

function readUiTheme(): UiTheme {
  try {
    const raw = localStorage.getItem(UI_THEME_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function getRulePoints(rules: GiftUnlockRule[], characterId: string): number {
  const rule = rules.find((r) => r.characterId === characterId);
  const cond = rule?.conditions.find((c) => c.type === 'sessionCoins');
  return cond && cond.type === 'sessionCoins' ? cond.min : 67;
}

function sessionPeople(gifts: SessionGiftItem[]) {
  const grouped = new Map<
    string,
    { viewerId: string; name: string; simulated: boolean; total: number; gifts: SessionGiftItem[] }
  >();
  for (const gift of gifts) {
    const key = gift.viewerId || gift.name;
    let person = grouped.get(key);
    if (!person) {
      person = { viewerId: key, name: gift.name, simulated: gift.simulated, total: 0, gifts: [] };
      grouped.set(key, person);
    }
    person.gifts.push(gift);
    if (gift.coins != null) person.total += gift.coins;
    if (!gift.simulated) person.simulated = false;
  }
  for (const person of grouped.values()) person.gifts.sort((a, b) => b.at - a.at);
  return [...grouped.values()].sort(
    (a, b) => b.total - a.total || b.gifts[0].at - a.gifts[0].at,
  );
}

function getRuleEnabled(rules: GiftUnlockRule[], characterId: string): boolean {
  const rule = rules.find((r) => r.characterId === characterId);
  return rule ? rule.enabled : false;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  theme,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  theme: ThemeTokens;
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
        color: checked ? theme.ok : theme.switchLabelOff,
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
          background: checked ? '#16a34a' : theme.switchOff,
          border: `1px solid ${checked ? '#22c55e' : theme.switchOffBorder}`,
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
  const [activeTab, setActiveTab] = useState<
    'unlock' | 'session' | 'gifts' | 'whitelist' | 'manual'
  >('session');
  const [carMinDrafts, setCarMinDrafts] = useState<Record<string, string>>({});
  const [airdropDraft, setAirdropDraft] = useState<string | null>(null);
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => readUiTheme());
  const [username, setUsername] = useState('');
  const [characterId, setCharacterId] = useState(PUBLIC_CHARACTERS[0]?.id ?? 'mummy_01');
  const [manualName, setManualName] = useState('');
  const [manualCharId, setManualCharId] = useState(PUBLIC_CHARACTERS[0]?.id ?? 'mummy_01');
  const [manualAlwaysActive, setManualAlwaysActive] = useState(true);
  const [draftPoints, setDraftPoints] = useState<Record<string, string>>({});
  const [draftEnabled, setDraftEnabled] = useState<Record<string, boolean>>({});
  const [savedToast, setSavedToast] = useState(false);
  const [giftView, setGiftView] = useState<'time' | 'person'>('time');
  const [openGifter, setOpenGifter] = useState<string | null>(null);
  const socketRef = useRef<RuntimeSocket | null>(null);

  const t = THEMES[uiTheme];

  async function downloadDebugLog() {
    const response = await fetch('/api/debug-log');
    if (!response.ok) return;
    const data = await response.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '');
    link.href = url;
    link.download = `pixel-world-debug-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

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

  useEffect(() => {
    try {
      localStorage.setItem(UI_THEME_KEY, uiTheme);
    } catch {
      /* ignore */
    }
    document.documentElement.style.colorScheme = uiTheme === 'dark' ? 'dark' : 'light';
    document.documentElement.style.setProperty('--overlay-page-bg', THEMES[uiTheme].pageBg);
  }, [uiTheme]);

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

  const send = (msg: ClientMessage) => {
    socketRef.current?.send(msg);
  };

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
    background: t.cardBg,
    border: `1px solid ${t.cardBorder}`,
    borderRadius: 14,
    boxShadow: t.cardShadow,
  };

  const fieldLabelStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    fontSize: 11,
    fontWeight: 600,
    color: t.textMuted,
    letterSpacing: '0.02em',
  };

  const controlStyle: React.CSSProperties = {
    padding: '7px 10px',
    fontSize: 13,
    color: t.controlText,
    background: t.controlBg,
    border: `1px solid ${t.controlBorder}`,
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
    <div
      style={{
        margin: 0,
        padding: 0,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'transparent',
      }}
    >
      {/* OBS 擷取帶：整列保持透明，不套用主題底色 */}
      <div
        style={{
          margin: 0,
          padding: 0,
          width: '100%',
          height,
          flexShrink: 0,
          overflow: 'hidden',
          background: 'transparent',
        }}
      >
        <div
          style={{
            margin: '0 auto',
            width,
            height,
            overflow: 'hidden',
            background: 'transparent',
          }}
        >
          <OverlayCanvas snapshot={snapshot} />
        </div>
      </div>

      {/* 下方控制區：整頁寬度套用深色／一般底色 */}
      <div
        style={{
          flex: 1,
          width: '100%',
          boxSizing: 'border-box',
          background: t.pageBg,
          color: t.text,
          paddingTop: 14,
          paddingBottom: 28,
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          fontSize: 13,
        }}
      >
        <div
          style={{
            width,
            maxWidth: '100%',
            boxSizing: 'border-box',
            margin: '0 auto',
            paddingLeft: 12,
            paddingRight: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div
            className="gift-motion-panel live-bar"
            style={
              {
                '--ader-ink': uiTheme === 'dark' ? '#f4f4f4' : '#111111',
                '--ader-mute': uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f',
                '--ader-line': uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)',
                '--ader-paper': uiTheme === 'dark' ? '#0b0b0b' : '#ffffff',
              } as CSSProperties
            }
          >
            <div className="gift-motion-head">
              <div>
                <div className="gift-motion-kicker live-kicker">LIVE</div>
                <div className="gift-motion-title">直播控制</div>
              </div>
              <div className="live-bar-tools">
                <button
                  type="button"
                  className="live-download"
                  onClick={() => {
                    void downloadDebugLog();
                  }}
                >
                  下載除錯紀錄
                </button>
                <button
                  type="button"
                  className="live-theme"
                  aria-label={uiTheme === 'dark' ? '切換為一般介面' : '切換為深色介面'}
                  title={uiTheme === 'dark' ? '一般介面' : '深色介面'}
                  onClick={() => setUiTheme(uiTheme === 'dark' ? 'light' : 'dark')}
                >
                  {uiTheme === 'dark' ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="12" r="4" fill="currentColor" />
                      <path
                        d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M21 14.3A8.5 8.5 0 0 1 9.7 3 7 7 0 1 0 21 14.3Z"
                        fill="currentColor"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>
            <div className="live-bar-row">
              <div className="live-bar-start">
                <button
                  type="button"
                  className={`live-start${isLive ? ' is-live' : ''}`}
                  onClick={() => send({ type: 'setStreamActive', active: !isLive })}
                >
                  {isLive ? '停止直播' : '開始直播'}
                </button>
                <span className="live-hint">開播前請先按「開始直播」</span>
              </div>
              <div className="live-status">
                <span>狀態</span>
                <strong style={{ color: statusDotColor }}>{statusText}</strong>
              </div>
            </div>
          </div>

          {snapshot && (() => {
            const ink = uiTheme === 'dark' ? '#f4f4f4' : '#111111';
            const mute = uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f';
            const line = uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            const paper = uiTheme === 'dark' ? '#0b0b0b' : '#ffffff';
            const statueOn = snapshot.victoryStatueActive ?? false;
            return (
            <div
              className="gift-motion-panel stage-settings"
              style={
                {
                  '--ader-ink': ink,
                  '--ader-mute': mute,
                  '--ader-line': line,
                  '--ader-paper': paper,
                } as CSSProperties
              }
            >
              <div className="gift-motion-head">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      marginTop: 5,
                      background: '#2f5bff',
                      transform: 'rotate(12deg) translateY(1px)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div className="gift-motion-kicker">STAGE</div>
                    <div className="gift-motion-title">畫面設定</div>
                  </div>
                </div>
                <button
                  type="button"
                  className={`stage-statue${statueOn ? ' is-on' : ''}`}
                  aria-pressed={statueOn}
                  onClick={() => send({ type: 'setVictoryStatue', active: !statueOn })}
                >
                  {statueOn ? '勝利雕像 開' : '召喚勝利雕像'}
                </button>
              </div>
              <div className="gift-motion-row stage-settings-row">
                <label className="gift-motion-field">
                  <span>上限人數</span>
                  <select
                    value={snapshot.settings.maxActiveCharacters}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        settings: { maxActiveCharacters: Number(e.target.value) },
                      })
                    }
                  >
                    {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((n) => (
                      <option key={n} value={n}>
                        {n} 人
                      </option>
                    ))}
                  </select>
                </label>
                <label className="gift-motion-field">
                  <span>角色大小</span>
                  <select
                    value={Number(snapshot.settings.characterScale.toFixed(1))}
                    onChange={(e) =>
                      send({
                        type: 'updateSettings',
                        settings: { characterScale: Number(e.target.value) },
                      })
                    }
                  >
                    {[0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.5].map((s) => (
                      <option key={s} value={s}>
                        {s.toFixed(1)}x
                      </option>
                    ))}
                  </select>
                </label>
                {snapshot.availableWorlds.length > 0 && (
                  <label className="gift-motion-field">
                    <span>背景主題</span>
                    <select
                      value={snapshot.currentWorldId}
                      onChange={(e) => send({ type: 'setWorld', worldId: e.target.value })}
                    >
                      {snapshot.availableWorlds.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="gift-motion-field">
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
                  >
                    <option value="AUTO">自動</option>
                    <option value="WALK">走路</option>
                    <option value="IDLE">站立</option>
                    <option value="SIT">坐下</option>
                  </select>
                </label>
              </div>
            </div>
            );
          })()}

          <div
            role="tablist"
            className="overlay-ader-tabs"
            style={
              {
                '--ader-ink': uiTheme === 'dark' ? '#f4f4f4' : '#111111',
                '--ader-mute': uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f',
                '--ader-line': uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)',
                '--ader-paper': uiTheme === 'dark' ? '#0b0b0b' : '#ffffff',
              } as CSSProperties
            }
          >
            {(
              [
                { id: 'session', label: '本場送禮' },
                { id: 'unlock', label: '角色解鎖點數' },
                { id: 'gifts', label: '送禮動畫' },
                { id: 'whitelist', label: '@ 固定名單' },
                { id: 'manual', label: '手動角色' },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="overlay-ader-tab"
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'session' && (() => {
            const ink = uiTheme === 'dark' ? '#f4f4f4' : '#111111';
            const mute = uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f';
            const line = uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            const paper = uiTheme === 'dark' ? '#0b0b0b' : '#ffffff';
            const blue = '#2f5bff';
            const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
            const clock = (at: number) =>
              new Date(at).toLocaleTimeString('en-GB', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false,
              });
            return (
            <div
              style={{
                boxSizing: 'border-box',
                padding: '22px 22px 8px',
                background: paper,
                border: `1px solid ${line}`,
                borderRadius: 0,
                color: ink,
                fontFamily: '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 16,
                  marginBottom: 18,
                  paddingBottom: 14,
                  borderBottom: `1px solid ${ink}`,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      marginTop: 5,
                      background: blue,
                      transform: 'rotate(12deg) translateY(1px)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        letterSpacing: '0.18em',
                        color: mute,
                        fontFamily: mono,
                      }}
                    >
                      SESSION
                    </div>
                    <div style={{ marginTop: 4, fontSize: 18, fontWeight: 500, letterSpacing: '0.04em' }}>
                      本場送禮
                    </div>
                  </div>
                </div>
                <div role="tablist" aria-label="送禮排序" style={{ display: 'flex', gap: 22 }}>
                  {(
                    [
                      ['time', '依時間'],
                      ['person', '依觀眾'],
                    ] as const
                  ).map(([id, label]) => {
                    const selected = giftView === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setGiftView(id)}
                        style={{
                          padding: '0 0 6px',
                          fontSize: 13,
                          fontWeight: 500,
                          letterSpacing: '0.08em',
                          color: selected ? ink : mute,
                          background: 'transparent',
                          border: 'none',
                          borderBottom: selected ? `2px solid ${blue}` : '2px solid transparent',
                          borderRadius: 0,
                          cursor: 'pointer',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {(snapshot?.sessionGifts ?? []).length === 0 ? (
                <p
                  style={{
                    margin: '8px 0 16px',
                    color: mute,
                    fontSize: 12,
                    letterSpacing: '0.12em',
                    fontFamily: mono,
                  }}
                >
                  這一場還沒有送禮
                </p>
              ) : giftView === 'time' ? (
                <div className="session-gift-scroll" style={{ display: 'flex', flexDirection: 'column', maxHeight: 380, overflow: 'auto' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '72px minmax(0, 1.1fr) minmax(0, 1fr) 48px',
                      gap: 12,
                      padding: '0 0 8px',
                      color: mute,
                      fontFamily: mono,
                      fontSize: 10,
                      letterSpacing: '0.14em',
                    }}
                  >
                    <span>TIME</span>
                    <span>NAME</span>
                    <span>GIFT</span>
                    <span style={{ textAlign: 'right' }}>PTS</span>
                  </div>
                  {(snapshot?.sessionGifts ?? []).map((gift) => (
                    <div
                      key={gift.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '72px minmax(0, 1.1fr) minmax(0, 1fr) 48px',
                        alignItems: 'baseline',
                        gap: 12,
                        padding: '13px 0',
                        borderBottom: `1px solid ${line}`,
                      }}
                    >
                      <span style={{ color: mute, fontFamily: mono, fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                        {clock(gift.at)}
                      </span>
                      <span
                        style={{
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: 14,
                        }}
                      >
                        {gift.name}
                        {gift.simulated ? '  /  測試' : ''}
                      </span>
                      <span
                        style={{
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: mute,
                          fontSize: 13,
                        }}
                      >
                        {gift.gift}
                        {gift.quantity > 1 ? `  ×${gift.quantity}` : ''}
                      </span>
                      <span
                        style={{
                          textAlign: 'right',
                          fontFamily: mono,
                          fontSize: 14,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {gift.coins == null ? '—' : gift.coins}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="session-gift-scroll" style={{ display: 'flex', flexDirection: 'column', maxHeight: 380, overflow: 'auto' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '72px minmax(0, 1.1fr) minmax(0, 1fr) 48px',
                      gap: 12,
                      padding: '0 0 8px',
                      color: mute,
                      fontFamily: mono,
                      fontSize: 10,
                      letterSpacing: '0.14em',
                    }}
                  >
                    <span>TIME</span>
                    <span>NAME</span>
                    <span>GIFT</span>
                    <span style={{ textAlign: 'right' }}>PTS</span>
                  </div>
                  {sessionPeople(snapshot?.sessionGifts ?? []).map((person) => {
                    const open = openGifter === person.viewerId;
                    return (
                      <div key={person.viewerId}>
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setOpenGifter(open ? null : person.viewerId)}
                          style={{
                            width: '100%',
                            display: 'grid',
                            gridTemplateColumns: '72px minmax(0, 1.1fr) minmax(0, 1fr) 48px',
                            alignItems: 'baseline',
                            gap: 12,
                            padding: '13px 0',
                            background: 'transparent',
                            color: ink,
                            border: 'none',
                            borderBottom: `1px solid ${line}`,
                            cursor: 'pointer',
                            font: 'inherit',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ color: mute, fontFamily: mono, fontSize: 12 }}>
                            {open ? '−' : '+'}
                          </span>
                          <span
                            style={{
                              minWidth: 0,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontSize: 14,
                            }}
                          >
                            {person.name}
                            {person.simulated ? '  /  測試' : ''}
                          </span>
                          <span style={{ color: mute, fontSize: 13 }}>×{person.gifts.length}</span>
                          <span
                            style={{
                              textAlign: 'right',
                              fontFamily: mono,
                              fontSize: 14,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {person.total}
                          </span>
                        </button>
                        {open && (
                          <div
                            style={{
                              margin: '0 0 8px 28px',
                              padding: '2px 0 2px 14px',
                              borderLeft: `1px solid ${blue}`,
                            }}
                          >
                            {person.gifts.map((gift) => (
                              <div
                                key={gift.id}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '72px minmax(0, 1fr) 48px',
                                  alignItems: 'baseline',
                                  gap: 12,
                                  padding: '7px 0',
                                }}
                              >
                                <span
                                  style={{
                                    color: mute,
                                    fontFamily: mono,
                                    fontSize: 11,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {clock(gift.at)}
                                </span>
                                <span
                                  style={{
                                    minWidth: 0,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    color: mute,
                                    fontSize: 12,
                                  }}
                                >
                                  {gift.gift}
                                  {gift.quantity > 1 ? `  ×${gift.quantity}` : ''}
                                </span>
                                <span
                                  style={{
                                    textAlign: 'right',
                                    color: mute,
                                    fontFamily: mono,
                                    fontSize: 12,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {gift.coins == null ? '—' : gift.coins}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          {activeTab === 'gifts' && snapshot && (() => {
            const ink = uiTheme === 'dark' ? '#f4f4f4' : '#111111';
            const mute = uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f';
            const line = uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            const paper = uiTheme === 'dark' ? '#0b0b0b' : '#ffffff';
            const blue = '#2f5bff';
            const textSwitch = (
              label: string,
              checked: boolean,
              onChange: (next: boolean) => void,
              disabled = false,
            ) => (
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={`${label}：${checked ? '開' : '關'}`}
                disabled={disabled}
                className="gift-motion-switch"
                onClick={() => onChange(!checked)}
              >
                <span>{label}</span>
                <strong>{checked ? '開' : '關'}</strong>
              </button>
            );
            const animSwitch = (checked: boolean, onChange: (next: boolean) => void) => (
              <span className="gift-motion-anim">
                <span>動畫</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={`動畫：${checked ? '開' : '關'}`}
                  className="unlock-switch"
                  onClick={() => onChange(!checked)}
                >
                  {checked ? '開' : '關'}
                </button>
              </span>
            );
            return (
            <div
              className="gift-motion-panel"
              style={
                {
                  '--ader-ink': ink,
                  '--ader-mute': mute,
                  '--ader-line': line,
                  '--ader-paper': paper,
                } as CSSProperties
              }
            >
              <div className="gift-motion-head">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      marginTop: 5,
                      background: blue,
                      transform: 'rotate(12deg) translateY(1px)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div className="gift-motion-kicker">MOTION</div>
                    <div className="gift-motion-title">送禮動畫</div>
                  </div>
                </div>
              </div>

              <section className="gift-motion-section">
                <div className="gift-motion-section-head">
                  <div>
                    <div className="gift-motion-kicker">AIRDROP</div>
                    <div className="gift-motion-name">空投</div>
                  </div>
                  <button
                    type="button"
                    className="gift-motion-test"
                    disabled={!snapshot.settings.airdropEnabled}
                    onClick={() => send({ type: 'testAirdrop', viewerName: 'Test Drop' })}
                  >
                    測試
                  </button>
                </div>
                <div className={`gift-motion-row${snapshot.settings.airdropEnabled ? '' : ' is-off'}`}>
                  <span className="gift-motion-keep">
                    {animSwitch(snapshot.settings.airdropEnabled, (next) =>
                      send({ type: 'updateSettings', settings: { airdropEnabled: next } }),
                    )}
                  </span>
                  <label className="gift-motion-field">
                    <span>最低幣數</span>
                    <input
                      type="number"
                      min={1}
                      max={99999}
                      step={1}
                      disabled={!snapshot.settings.airdropEnabled}
                      value={airdropDraft ?? String(snapshot.settings.airdropMinCoins)}
                      onChange={(e) => setAirdropDraft(e.target.value)}
                      onBlur={() => {
                        const raw = airdropDraft ?? String(snapshot.settings.airdropMinCoins);
                        const num = Math.min(99999, Math.max(1, Math.floor(Number(raw) || 10)));
                        send({ type: 'updateSettings', settings: { airdropMinCoins: num } });
                        setAirdropDraft(null);
                      }}
                    />
                  </label>
                  {textSwitch(
                    '音效',
                    snapshot.settings.airdropSoundEnabled !== false,
                    (next) => send({ type: 'updateSettings', settings: { airdropSoundEnabled: next } }),
                    !snapshot.settings.airdropEnabled,
                  )}
                </div>
              </section>

              {VEHICLES.map((v) => {
                const cfg: CarGiftVehicleSetting =
                  snapshot.settings.carGiftVehicles?.find((c) => c.id === v.id) ??
                  defaultCarGiftVehicleSetting(v.id);
                const off = cfg.enabled === false;
                const patchVehicle = (partial: Partial<CarGiftVehicleSetting>) => {
                  const vehicles = VEHICLES.map((item) => {
                    const cur =
                      snapshot.settings.carGiftVehicles?.find((c) => c.id === item.id) ??
                      defaultCarGiftVehicleSetting(item.id);
                    return item.id === v.id ? { ...cur, ...partial, id: v.id } : cur;
                  });
                  send({ type: 'updateSettings', settings: { carGiftVehicles: vehicles } });
                };
                return (
                  <section key={v.id} className="gift-motion-section">
                    <div className="gift-motion-section-head">
                      <div>
                        <div className="gift-motion-kicker">
                          {v.id === 'gold_private_jet' ? 'JET' : 'CAR'}
                        </div>
                        <div className="gift-motion-name">{v.displayName}</div>
                      </div>
                      <button
                        type="button"
                        className="gift-motion-test"
                        disabled={off}
                        onClick={() =>
                          send({
                            type: 'testCarGift',
                            viewerName: 'Test Driver',
                            vehicleId: v.id,
                          })
                        }
                      >
                        測試
                      </button>
                    </div>
                    <div className={`gift-motion-row${off ? ' is-off' : ''}`}>
                      <span className="gift-motion-keep">
                        {animSwitch(!off, (next) => patchVehicle({ enabled: next }))}
                      </span>
                      <label className="gift-motion-field">
                        <span>最低幣數</span>
                        <input
                          type="number"
                          min={1}
                          max={99999}
                          step={1}
                          disabled={off}
                          value={carMinDrafts[v.id] ?? String(cfg.minCoins ?? 100)}
                          onChange={(e) =>
                            setCarMinDrafts((prev) => ({ ...prev, [v.id]: e.target.value }))
                          }
                          onBlur={() => {
                            const raw = carMinDrafts[v.id] ?? String(cfg.minCoins ?? 100);
                            const num = Math.min(
                              99999,
                              Math.max(1, Math.floor(Number(raw) || 100)),
                            );
                            patchVehicle({ minCoins: num });
                            setCarMinDrafts((prev) => {
                              const next = { ...prev };
                              delete next[v.id];
                              return next;
                            });
                          }}
                        />
                      </label>
                      <label className="gift-motion-field">
                        <span>動畫時長</span>
                        <select
                          disabled={off}
                          value={cfg.durationMs ?? 5000}
                          onChange={(e) => patchVehicle({ durationMs: Number(e.target.value) })}
                        >
                          {[3500, 5000, 6500, 8000].map((ms) => (
                            <option key={ms} value={ms}>
                              {(ms / 1000).toFixed(1)} 秒
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="gift-motion-field">
                        <span>最大縮放</span>
                        <select
                          disabled={off}
                          value={Number((cfg.maxScale ?? 1).toFixed(1))}
                          onChange={(e) => patchVehicle({ maxScale: Number(e.target.value) })}
                        >
                          {[0.7, 0.85, 1.0, 1.15, 1.3, 1.5].map((s) => (
                            <option key={s} value={s}>
                              {s.toFixed(2)}x
                            </option>
                          ))}
                        </select>
                      </label>
                      {textSwitch(
                        '音效',
                        cfg.soundEnabled !== false,
                        (next) => patchVehicle({ soundEnabled: next }),
                        off,
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
            );
          })()}

          {activeTab === 'unlock' && (() => {
            const ink = uiTheme === 'dark' ? '#f4f4f4' : '#111111';
            const mute = uiTheme === 'dark' ? '#8d8d8d' : '#6f6f6f';
            const line = uiTheme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            const paper = uiTheme === 'dark' ? '#0b0b0b' : '#ffffff';
            const blue = '#2f5bff';
            return (
            <form
              onSubmit={saveUnlockPoints}
              className="gift-motion-panel"
              style={
                {
                  '--ader-ink': ink,
                  '--ader-mute': mute,
                  '--ader-line': line,
                  '--ader-paper': paper,
                } as CSSProperties
              }
            >
              <div className="gift-motion-head">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      marginTop: 5,
                      background: blue,
                      transform: 'rotate(12deg) translateY(1px)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div className="gift-motion-kicker">UNLOCK</div>
                    <div className="gift-motion-title">角色解鎖點數</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  {savedToast && <span className="unlock-saved">已儲存</span>}
                  <button type="submit" className="unlock-save">
                    儲存點數
                  </button>
                </div>
              </div>
              <p className="unlock-note">
                單場直播送禮累計達標自動換裝。多隻角色點數相同時，達標會隨機抽一隻。
              </p>
              <div>
                {PUBLIC_CHARACTERS.map((c) => {
                  const currentVal = draftPoints[c.id] ?? String(getRulePoints(rules, c.id));
                  const isEnabled = draftEnabled[c.id] ?? getRuleEnabled(rules, c.id);
                  return (
                    <div key={c.id} className={`unlock-row${isEnabled ? '' : ' is-off'}`}>
                      <img src={c.thumbnail} alt="" />
                      <div className="unlock-name">{c.displayName}</div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`${c.displayName}：${isEnabled ? '開' : '關'}`}
                        className="unlock-switch"
                        onClick={() =>
                          setDraftEnabled((prev) => ({ ...prev, [c.id]: !isEnabled }))
                        }
                      >
                        {isEnabled ? '開' : '關'}
                      </button>
                      {isEnabled ? (
                        <label className="gift-motion-field">
                          <span>點數</span>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={currentVal}
                            onChange={(e) =>
                              setDraftPoints((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                          />
                        </label>
                      ) : (
                        <div className="unlock-off">已停用</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </form>
            );
          })()}

          {activeTab === 'whitelist' && (
            <div style={cardStyle}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.textStrong }}>@ 固定名單</div>
                <div style={{ fontSize: 11, color: t.textSoft, marginTop: 2 }}>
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
                    background: t.inputBg,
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
                        background: t.chipBg,
                        border: `1px solid ${t.itemBorder}`,
                        borderRadius: 999,
                        fontSize: 12,
                      }}
                    >
                      <span style={{ color: t.controlText, fontWeight: 500 }}>@{item.username}</span>
                      <span style={{ color: t.accent }}>→ {charName(item.characterId)}</span>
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
                          color: t.textMuted,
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

          {activeTab === 'manual' && (
            <div style={cardStyle}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.textStrong }}>手動新增角色</div>
                <div style={{ fontSize: 11, color: t.textSoft, marginTop: 2 }}>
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
                    background: t.inputBg,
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
                  theme={t}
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
                          background: t.chipBg,
                          border: `1px solid ${t.chipBorder}`,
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
                                background: t.thumbBg,
                                borderRadius: 7,
                                padding: 2,
                              }}
                            />
                          )}
                          <div>
                            <div style={{ fontWeight: 700, color: t.textStrong, fontSize: 13 }}>
                              {item.displayName}
                            </div>
                            <div style={{ fontSize: 11, color: t.textMuted }}>
                              {charName(item.characterId)}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <ToggleSwitch
                            checked={item.alwaysActive}
                            theme={t}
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
                              color: t.dangerSoftText,
                              background: t.dangerSoftBg,
                              border: `1px solid ${t.dangerSoftBorder}`,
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
    </div>
  );
}
