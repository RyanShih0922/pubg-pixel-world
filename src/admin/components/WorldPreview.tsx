import { useEffect, useRef } from 'react';
import { WorldRenderer } from '@/engine/WorldRenderer';
import type { AppSnapshot } from '@/shared/types';

interface Props {
  snapshot: AppSnapshot;
  className?: string;
}

export function WorldPreview({ snapshot, className }: Props) {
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
        width: snapshot.settings.width,
        height: snapshot.settings.height,
        transparent: false,
        backgroundAlpha: 1,
      });
      if (cancelled) {
        renderer.destroy();
        return;
      }
      readyRef.current = true;
      renderer.updateSettings({ ...snapshot.settings, transparentBackground: false });
      renderer.setNameplateConfig(snapshot.nameplate);
      renderer.setWorld(snapshot.currentWorldId);
      renderer.setPaused(snapshot.paused);
      renderer.setPoseOverride(snapshot.poseOverride ?? null);
      renderer.reconcileCharacters(snapshot.activeCharacters);
    })();

    return () => {
      cancelled = true;
      readyRef.current = false;
      renderer.destroy();
      rendererRef.current = null;
    };
    // mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !readyRef.current) return;
    renderer.updateSettings({ ...snapshot.settings, transparentBackground: false });
    renderer.setNameplateConfig(snapshot.nameplate);
    renderer.setWorld(snapshot.currentWorldId);
    renderer.setPaused(snapshot.paused);
    renderer.setPoseOverride(snapshot.poseOverride ?? null);
    renderer.reconcileCharacters(snapshot.activeCharacters);
  }, [snapshot]);

  const scale = Math.min(1, 960 / snapshot.settings.width);

  return (
    <div className={className}>
      <div
        className="overflow-hidden bg-charcoal-950"
        style={{
          width: snapshot.settings.width * scale,
          height: snapshot.settings.height * scale,
        }}
      >
        <div
          ref={mountRef}
          style={{
            width: snapshot.settings.width,
            height: snapshot.settings.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        />
      </div>
    </div>
  );
}
