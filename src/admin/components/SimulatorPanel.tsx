import { useState } from 'react';
import type { ClientMessage } from '@/shared/types';

interface Props {
  send: (msg: ClientMessage) => void;
}

function newSimId(): string {
  return `sim_${Math.random().toString(36).slice(2, 8)}`;
}

/** 各角色測試：獨立觀眾，一次到位對應造型。 */
const ONE_EACH: {
  name: string;
  characterId?: string;
  kind: 'gift';
  coins: number;
}[] = [
  { name: 'Mummy', kind: 'gift', coins: 1 },
  { name: 'Black Mummy', kind: 'gift', coins: 20 },
  { name: 'Pharaoh', kind: 'gift', coins: 50 },
  { name: 'Yellow Bape', kind: 'gift', coins: 100, characterId: 'shark_01' },
  {
    name: 'Purple Bape',
    kind: 'gift',
    coins: 5000,
    characterId: 'purple_shark_01',
  },
];

export function SimulatorPanel({ send }: Props) {
  const [displayName, setDisplayName] = useState('PixelFan');
  const [lastViewerId, setLastViewerId] = useState<string | null>(null);

  const unlock = (coins: number, label: string) => {
    const viewerId = lastViewerId ?? newSimId();
    setLastViewerId(viewerId);
    send({
      type: 'simulate',
      action: {
        kind: 'gift',
        viewerId,
        displayName,
        giftName: label,
        coinValue: coins,
        quantity: 1,
      },
    });
  };

  const nameOr = (fallback: string) => {
    const n = displayName.trim();
    return n || fallback;
  };

  /** 強制指定造型（黃／紫 Bape 用來分開測）；名稱用輸入框。 */
  const spawnForced = (characterId: string, label: string, coins: number) => {
    const viewerId = newSimId();
    setLastViewerId(viewerId);
    send({
      type: 'simulate',
      action: {
        kind: 'gift',
        viewerId,
        displayName: nameOr(label),
        giftName: label,
        coinValue: coins,
        quantity: 1,
      },
    });
    send({
      type: 'assignCharacter',
      viewerId,
      characterId,
    });
  };

  const addOneEach = () => {
    const base = nameOr('Sim');
    for (const item of ONE_EACH) {
      const viewerId = newSimId();
      const label = `${base}·${item.name}`;
      send({
        type: 'simulate',
        action: {
          kind: 'gift',
          viewerId,
          displayName: label,
          giftName: item.name,
          coinValue: item.coins,
          quantity: 1,
        },
      });
      if (item.characterId) {
        send({
          type: 'assignCharacter',
          viewerId,
          characterId: item.characterId,
        });
      }
    }
    setLastViewerId(null);
  };

  return (
    <section className="space-y-5">
      <header>
        <h2 className="font-display text-2xl tracking-wide">Simulator</h2>
        <p className="mt-1 text-sm text-zinc-500">
          1 / 20 / 50 / 100 / 5000；黃／紫 Bape 可分開測；「各加一個」一次全出。
        </p>
      </header>

      <label className="block max-w-sm text-sm">
        <span className="text-zinc-500">顯示名稱</span>
        <input
          className="mt-1 w-full border border-charcoal-600 bg-charcoal-900 px-3 py-2 outline-none focus:border-cobalt-500"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="bg-cobalt-500 px-4 py-2 text-sm font-medium text-white hover:bg-cobalt-400"
          onClick={() => unlock(1, 'Mummy')}
        >
          Mummy
        </button>
        <button
          type="button"
          className="bg-zinc-600 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-500"
          onClick={() => unlock(20, 'Black Mummy')}
        >
          Black Mummy
        </button>
        <button
          type="button"
          className="bg-yellow-600 px-4 py-2 text-sm font-medium text-black hover:bg-yellow-500"
          onClick={() => unlock(50, 'Pharaoh')}
        >
          Pharaoh
        </button>
        <button
          type="button"
          className="bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600"
          onClick={() => spawnForced('shark_01', 'Yellow Bape', 100)}
        >
          Yellow Bape
        </button>
        <button
          type="button"
          className="bg-violet-700 px-4 py-2 text-sm font-medium text-white hover:bg-violet-600"
          onClick={() => spawnForced('purple_shark_01', 'Purple Bape', 5000)}
        >
          Purple Bape
        </button>
        <button
          type="button"
          className="bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600"
          onClick={addOneEach}
        >
          各加一個
        </button>
        <button
          type="button"
          className="border border-red-900/60 px-4 py-2 text-sm text-red-300 hover:border-red-500"
          onClick={() => {
            setLastViewerId(null);
            send({ type: 'simulate', action: { kind: 'clearSimulated' } });
          }}
        >
          清除模擬
        </button>
      </div>
    </section>
  );
}
