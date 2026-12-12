import { useEffect, useRef } from 'react';
import { WorldRenderer } from '@/engine/WorldRenderer';
import type { AppSnapshot } from '@/shared/types';

interface Props {
  snapshot: AppSnapshot | null;
}

export function OverlayCanvas({ snapshot }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);
  const readyRef = useRef(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new WorldRenderer();
    rendererRef.current = renderer;
    let cancelled = false;

    (async () => {
      await renderer.init({
        mount,
        width: snapshot?.settings.width ?? 1080,
        height: snapshot?.settings.height ?? 194,
        transparent: snapshot?.settings.transparentBackground ?? true,
      });
      if (cancelled) {
        renderer.destroy();
        return;
      }
      readyRef.current = true;
      if (snapshot) {
        renderer.updateSettings(snapshot.settings);
        renderer.setNameplateConfig(snapshot.nameplate);
        renderer.setWorld(snapshot.currentWorldId);
        renderer.setPaused(snapshot.paused);
        renderer.setPoseOverride(snapshot.poseOverride ?? null);
        renderer.setGiftRules(snapshot.giftRules);
        renderer.reconcileCharacters(snapshot.activeCharacters);
        renderer.handleAirdropEvent(snapshot.lastAirdrop ?? null);
        renderer.handleCarGiftEvent(snapshot.lastCarGift ?? null);
        renderer.setVictoryStatueActive(snapshot.victoryStatueActive ?? false);
      }
    })();

    return () => {
      cancelled = true;
      readyRef.current = false;
      renderer.destroy();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !snapshot || !readyRef.current) return;
    renderer.updateSettings(snapshot.settings);
    renderer.setNameplateConfig(snapshot.nameplate);
    renderer.setWorld(snapshot.currentWorldId);
    renderer.setPaused(snapshot.paused);
    renderer.setPoseOverride(snapshot.poseOverride ?? null);
    renderer.setGiftRules(snapshot.giftRules);
    renderer.reconcileCharacters(snapshot.activeCharacters);
    renderer.handleAirdropEvent(snapshot.lastAirdrop ?? null);
    renderer.handleCarGiftEvent(snapshot.lastCarGift ?? null);
    renderer.setVictoryStatueActive(snapshot.victoryStatueActive ?? false);
  }, [snapshot]);

  return (
    <div
      ref={mountRef}
      style={{
        width: snapshot?.settings.width ?? 1080,
        height: snapshot?.settings.height ?? 194,
        overflow: 'hidden',
        background: 'transparent',
      }}
    />
  );
}
