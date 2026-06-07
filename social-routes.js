import crypto from 'crypto';
import { appendLog } from './src/db.js';
import {
  farcasterWallet,
  processSocialMention,
  verifyWebhookSecret
} from './src/automation/social.js';

export function registerSocialRoutes(app) {
  app.post('/webhooks/neynar', async (req, res, next) => {
    try {
      if (!verifyWebhookSecret(req)) {
        res.status(401).json({ error: 'invalid webhook secret' });
        return;
      }

      const event = req.body || {};
      const cast = event.data || event.cast || event;
      const eventId = event.event_id || event.created_at || cast.hash || cast.id || crypto.randomUUID();
      const text = cast.text || '';
      const wallet = farcasterWallet(cast);
      const author = cast.author || cast.user || {};
      const sourceAccount = author.fid || author.username || author.custody_address || author.custodyAddress || null;

      const result = await processSocialMention({
        source: 'farcaster',
        eventId,
        text,
        wallet,
        sourceAccount,
        raw: event
      });

      res.json({ ok: true, result });
    } catch (error) {
      next(error);
    }
  });

  app.post('/webhooks/new-base-deployer', async (req, res, next) => {
    try {
      if (!verifyWebhookSecret(req)) {
        res.status(401).json({ error: 'invalid webhook secret' });
        return;
      }
      await appendLog({
        agent: 'DROPPER-04',
        action: 'DEPLOYER_WEBHOOK_RECEIVED',
        amount: '0',
        wallet: req.body?.wallet || req.body?.from || null,
        txHash: null,
        reason: 'new Base deployer webhook received',
        status: 'received'
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });
}
