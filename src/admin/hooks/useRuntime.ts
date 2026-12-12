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
  poseOverride: null,
  lastAirdrop: null,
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
