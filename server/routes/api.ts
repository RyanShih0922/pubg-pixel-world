import { Router } from 'express';
import type { GiftUnlockRule } from '../../src/gifts/types.ts';
import type { OverlaySettings, SimulateAction } from '../../src/shared/types.ts';
import { tikfinityAdapter } from '../adapters/tikfinityAdapter.ts';
import { runtimeStore } from '../state/runtimeStore.ts';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, tikfinity: runtimeStore.tikfinityStatus });
});

apiRouter.get('/snapshot', (_req, res) => {
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/pause', (req, res) => {
  runtimeStore.setPaused(Boolean(req.body?.paused));
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/clear', (_req, res) => {
  runtimeStore.clearActive();
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/world', (req, res) => {
  runtimeStore.setWorld(String(req.body?.worldId ?? ''));
  res.json(runtimeStore.snapshot());
});

apiRouter.patch('/settings', (req, res) => {
  const settings = (req.body?.settings ?? {}) as Partial<OverlaySettings>;
  runtimeStore.updateSettings(settings);
  if (settings.tikfinityEndpoint) {
    tikfinityAdapter.setEndpoint(settings.tikfinityEndpoint);
  }
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/simulate', (req, res) => {
  const action = req.body as SimulateAction;
  if (!action?.kind) {
    res.status(400).json({ error: 'Missing simulate action kind' });
    return;
  }
  runtimeStore.simulate(action);
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/tikfinity/ingest', (req, res) => {
  const raw = typeof req.body?.raw === 'string' ? req.body.raw : JSON.stringify(req.body);
  runtimeStore.ingestTikFinityRaw(raw);
  res.json(runtimeStore.snapshot());
});

apiRouter.put('/gift-rules', (req, res) => {
  const rules = req.body?.rules as GiftUnlockRule[];
  if (!Array.isArray(rules)) {
    res.status(400).json({ error: 'rules array required' });
    return;
  }
  runtimeStore.setGiftRules(rules);
  res.json(runtimeStore.snapshot());
});

apiRouter.post('/viewers/assign', (req, res) => {
  const viewerId = String(req.body?.viewerId ?? '');
  const characterId =
    req.body?.characterId == null ? null : String(req.body.characterId);
  if (!viewerId) {
    res.status(400).json({ error: 'viewerId required' });
    return;
  }
  runtimeStore.assignCharacter(viewerId, characterId);
  res.json(runtimeStore.snapshot());
});

apiRouter.get('/debug-log', (_req, res) => {
  res.json(runtimeStore.debugReport());
});

apiRouter.get('/viewers/:id/gifts', (req, res) => {
  res.json({ items: runtimeStore.getViewerGiftHistory(req.params.id) });
});
