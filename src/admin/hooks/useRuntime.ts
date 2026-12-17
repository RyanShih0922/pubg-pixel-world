import { useEffect, useMemo, useState } from 'react';
import type { AppSnapshot, ClientMessage } from '@/shared/types';
import { RuntimeSocket } from '@/shared/wsClient';

const EMPTY: AppSnapshot = {
  settings: {
    width: 1080,
    height: 194,
    transparentBackground: true,
    targetFps: 30,
    maxActiveCharacters: 6,
    characterScale: 1,
    walkSpeed: 42,
    sitAfterMs: 300_000,
    inactivityMs: 600_000,
    tikfinityEndpoint: 'ws://localhost:21213/',
    paused: false,
    airdropMinCoins: 10,
    airdropEnabled: true,
    airdropSoundEnabled: true,
    carGiftEnabled: true,
    carGiftMinCoins: 100,
    carGiftVehicleId: 'bentley_ice_blue',
    carGiftVehicles: [
      {
        id: 'bentley_ice_blue',
        enabled: true,
        minCoins: 100,
        durationMs: 5000,
        maxScale: 1,
        effectsEnabled: true,
        soundEnabled: true,
        screenShakeEnabled: true,
      },
      {
        id: 'gold_private_jet',
        enabled: true,
        minCoins: 500,
        durationMs: 8000,
        maxScale: 1,
        effectsEnabled: true,
        soundEnabled: true,
        screenShakeEnabled: true,
      },
    ],
    carGiftDurationMs: 5000,
    carGiftMaxScale: 1,
    carGiftEffectsEnabled: true,
    carGiftScreenShakeEnabled: true,
    carGiftSoundEnabled: true,
  },
  nameplate: {
    visible: true,
    fontFamily: 'Arial Black, Impact, Segoe UI Black, Arial, sans-serif',
    fontSize: 18,
    fill: '#ffffff',
    stroke: '#000000',
    strokeThickness: 6,
    offsetY: 16,
    maxChars: 14,
  },
  currentWorldId: 'desert_night',
  availableWorlds: [],
  activeCharacters: [],
  unlockedViewerCount: 0,
  tikfinityStatus: 'disconnected',
  overlayUrl: 'http://127.0.0.1:3000/overlay',
  paused: false,
  giftRules: [],
  viewers: [],
  usernameOverrides: [],
  manualCharacters: [],
  rawEvents: [],
  sessionGifts: [],
  poseOverride: null,
  lastAirdrop: null,
  lastCarGift: null,
  victoryStatueActive: false,
  streamActive: false,
};

export function useRuntime() {
  const [snapshot, setSnapshot] = useState<AppSnapshot>(EMPTY);
  const [connected, setConnected] = useState(false);

  const socket = useMemo(() => {
    return new RuntimeSocket((snap) => {
      setSnapshot(snap);
      setConnected(true);
    });
  }, []);

  useEffect(() => {
    socket.connect();
    return () => socket.dispose();
  }, [socket]);

  const send = (msg: ClientMessage) => socket.send(msg);

  return { snapshot, connected, send };
}
