import dotenv from 'dotenv';
dotenv.config();
import { appendLog } from './src/db.js';
import { extractWalletFromText, processSocialMention } from './src/automation/social.js';

const enabled = ['1', 'true', 'yes', 'on'].includes(String(process.env.X_ENABLE_STREAM || '').toLowerCase());
const bearer = process.env.X_BEARER_TOKEN || '';
const rules = process.env.X_STREAM_RULES || '"$WAGENT" OR WAGENT';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function isRateLimited(error) {
  const msg = String(error?.message || error);
  return msg.includes('429') || msg.includes('TooManyRequests') || msg.includes('Too Many Requests') || msg.includes('TooManyConnections') || msg.includes('maximum allowed connection limit');
}

async function xFetch(path, options = {}) {
  const res = await fetch(`https://api.x.com/2${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) throw new Error(`X API ${path} returned ${res.status}: ${await res.text()}`);
  return res;
}

async function syncRules() {
  const current = await (await xFetch('/tweets/search/stream/rules')).json();
  const existing = current.data || [];
  const sameOnly = existing.length === 1 && existing[0].value === rules;
  if (sameOnly) return;
  const ids = existing.map(rule => rule.id);
  if (ids.length) {
    await xFetch('/tweets/search/stream/rules', {
      method: 'POST',
      body: JSON.stringify({ delete: { ids } })
    });
  }
  await xFetch('/tweets/search/stream/rules', {
    method: 'POST',
    body: JSON.stringify({ add: [{ value: rules, tag: 'wagent-social-trigger' }] })
  });
}

async function connectStream() {
  const res = await xFetch('/tweets/search/stream?tweet.fields=author_id,created_at');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) throw new Error('X stream ended');
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const payload = JSON.parse(trimmed);
      const tweet = payload.data;
      if (!tweet?.text) continue;

      const wallet = extractWalletFromText(tweet.text);
      const result = await processSocialMention({
        source: 'x',
        eventId: tweet.id,
        text: tweet.text,
        wallet,
        sourceAccount: tweet.author_id,
        raw: payload
      });

      if (result.ignored) {
        await appendLog({
          agent: 'TIPPER-02',
          action: 'X_EVENT_IGNORED',
          amount: '0',
          wallet,
          txHash: null,
          reason: result.reason,
          status: 'ignored'
        });
      }
    }
  }
}

async function main() {
  if (!enabled) {
    console.log('X listener idle. Set X_ENABLE_STREAM=true and X_BEARER_TOKEN to enable.');
    setInterval(() => {}, 60 * 60 * 1000);
    return;
  }
  if (!bearer) {
    console.log('X listener idle. Missing X_BEARER_TOKEN; no X API calls will be made.');
    await appendLog({
      agent: 'TIPPER-02',
      action: 'X_STREAM_DISABLED',
      amount: '0',
      wallet: null,
      txHash: null,
      reason: 'Missing X_BEARER_TOKEN',
      status: 'ignored'
    });
    setInterval(() => {}, 60 * 60 * 1000);
    return;
  }

  while (true) {
    try {
      await syncRules();
      console.log(`X filtered stream connected with rules: ${rules}`);
      await connectStream();
    } catch (error) {
      const waitMs = isRateLimited(error) ? 15 * 60 * 1000 : 30 * 1000;
      console.error(`${error.message}; reconnecting in ${Math.round(waitMs / 1000)}s`);
      await appendLog({
        agent: 'TIPPER-02',
        action: 'X_STREAM_FAILURE',
        amount: '0',
        wallet: null,
        txHash: null,
        reason: `X stream reconnecting in ${Math.round(waitMs / 1000)}s`,
        status: 'failure',
        error: error.message
      });
      await sleep(waitMs);
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
