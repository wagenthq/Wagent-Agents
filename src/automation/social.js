import { executeTransfer } from '../erc20.js';
import { appendLog, readLogs } from '../db.js';
import { createHash } from 'crypto';

const ADDRESS_RE = /0x[a-fA-F0-9]{40}/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function extractWalletFromText(text = '') {
  const match = String(text).match(ADDRESS_RE);
  return match ? match[0] : null;
}

export function farcasterWallet(cast = {}) {
  const author = cast.author || cast.user || {};
  const verified = author.verified_addresses || author.verifiedAddresses || {};
  const ethAddresses = verified.eth_addresses || verified.ethAddresses || author.verifications || [];
  return ethAddresses[0] || extractWalletFromText(cast.text);
}

function normalizeWallet(wallet) {
  return String(wallet || '').toLowerCase();
}

function socialAccountKey(source, account) {
  if (!account) return null;
  return `${String(source || 'social').toLowerCase()}:${String(account).toLowerCase()}`;
}

export function contentHash(text = '') {
  const normalized = String(text).toLowerCase().replace(ADDRESS_RE, '').replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(normalized).digest('hex');
}

function csvSet(name) {
  return new Set(String(process.env[name] || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
}

function numberEnv(name, fallback) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function hasAnyWord(text, words) {
  return words.some(word => new RegExp(`(^|[^a-z0-9_])${word}([^a-z0-9_]|$)`, 'i').test(text));
}

function sentenceCount(text) {
  return String(text).split(/[.!?\n]+/).map(part => part.trim()).filter(Boolean).length;
}

function engagementScore(raw = {}) {
  const metrics = raw?.data?.public_metrics || raw?.public_metrics || raw?.metrics || {};
  return (
    numberFrom(metrics.like_count) +
    numberFrom(metrics.reply_count) * 2 +
    numberFrom(metrics.retweet_count) * 3 +
    numberFrom(metrics.quote_count) * 3
  );
}

function numberFrom(value) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isTipperWhitelisted({ source, sourceAccount, wallet }) {
  const walletKey = normalizeWallet(wallet);
  const accountKey = socialAccountKey(source, sourceAccount);
  const accountRaw = String(sourceAccount || '').toLowerCase();
  const walletWhitelist = csvSet('TIPPER_WALLET_WHITELIST');
  const accountWhitelist = csvSet('TIPPER_SOCIAL_WHITELIST');

  return (
    walletWhitelist.has(walletKey) ||
    (accountKey && accountWhitelist.has(accountKey)) ||
    (accountRaw && accountWhitelist.has(accountRaw))
  );
}

export function classifyText(text = '', context = {}) {
  const body = String(text || '');
  const normalized = body.toLowerCase();
  const hasWagent = /(^|[^a-z0-9_])\$?wagent([^a-z0-9_]|$)/i.test(normalized);
  if (!hasWagent) return null;

  const rewards = {
    basic: numberEnv('TIPPER_BASIC_REWARD', numberEnv('TIPPER_WAGENT_AMOUNT', 100000)),
    good: numberEnv('TIPPER_GOOD_REWARD', 250000),
    strong: numberEnv('TIPPER_STRONG_REWARD', 500000),
    thread: numberEnv('TIPPER_THREAD_REWARD', 1000000),
    builderMin: numberEnv('TIPPER_BUILDER_MIN_REWARD', 2500000),
    builderMax: numberEnv('TIPPER_BUILDER_MAX_REWARD', 5000000),
    viralMin: numberEnv('TIPPER_VIRAL_MIN_REWARD', 10000000),
    viralMax: numberEnv('TIPPER_VIRAL_MAX_REWARD', 25000000)
  };

  const score = engagementScore(context.raw);
  const whitelisted = isTipperWhitelisted(context);
  const words = normalized.split(/\s+/).filter(Boolean).length;
  const isThread = /(^|[^a-z0-9_])(thread|1\/|🧵)([^a-z0-9_]|$)/i.test(body) || (words >= 45 && sentenceCount(body) >= 3);
  const isBuilder = hasAnyWord(normalized, [
    'builder', 'build', 'deployed', 'deploy', 'developer', 'integration',
    'protocol', 'tool', 'agentkit', 'base', 'contract', 'launch'
  ]);
  const isGood = words >= 12 || hasAnyWord(normalized, [
    'meme', 'comment', 'alpha', 'bullish', 'based', 'community',
    'agent', 'ai', 'robot', 'chart', 'dex', 'holder'
  ]);
  const isStrong = words >= 28 || score >= numberEnv('TIPPER_STRONG_ENGAGEMENT_SCORE', 20) || hasAnyWord(normalized, [
    'analysis', 'guide', 'tutorial', 'ecosystem', 'breakdown',
    'strategy', 'video', 'thread'
  ]);

  let tier = 'basic';
  let amount = rewards.basic;
  let reason = 'basic valid post';

  if (isGood) {
    tier = 'good';
    amount = rewards.good;
    reason = 'good post / meme / real comment';
  }

  if (isStrong) {
    tier = 'strong';
    amount = rewards.strong;
    reason = 'strong post';
  }

  if (isThread) {
    tier = 'thread';
    amount = rewards.thread;
    reason = 'quality thread';
  }

  if (whitelisted && isBuilder) {
    tier = 'builder';
    amount = score >= numberEnv('TIPPER_BUILDER_MAX_ENGAGEMENT_SCORE', 75) ? rewards.builderMax : rewards.builderMin;
    reason = 'builder / KOL whitelist reward';
  }

  if (
    whitelisted &&
    ['1', 'true', 'yes', 'on'].includes(String(process.env.TIPPER_ENABLE_VIRAL_AUTO || '').toLowerCase()) &&
    score >= numberEnv('TIPPER_VIRAL_ENGAGEMENT_SCORE', 250)
  ) {
    tier = 'viral';
    amount = score >= numberEnv('TIPPER_VIRAL_MAX_ENGAGEMENT_SCORE', 1000) ? rewards.viralMax : rewards.viralMin;
    reason = 'viral bonus';
  }

  const dailyWalletMax = numberEnv('TIPPER_MAX_WALLET_REWARD_DAILY', 500000);
  const capped = !whitelisted && amount > dailyWalletMax;
  if (capped) {
    amount = dailyWalletMax;
    reason = `${reason}; capped by non-whitelisted daily wallet max`;
  }

  return {
    type: 'wagent',
    tier,
    amount: String(amount),
    score,
    capped,
    reason
  };
}

export function hasRepeatedContent(logs, hash, since) {
  return logs.some(log =>
    log.raw?.contentHash === hash &&
    new Date(log.timestamp).getTime() >= since
  );
}

async function checkTipperAbuseLimits({ source, wallet, sourceAccount, amount, text }) {
  const walletKey = normalizeWallet(wallet);
  const accountKey = socialAccountKey(source, sourceAccount);
  const maxWalletDailyClaims = Number(process.env.TIPPER_MAX_CLAIMS_PER_WALLET_DAILY || 3);
  const maxAccountDailyClaims = Number(process.env.TIPPER_MAX_CLAIMS_PER_SOCIAL_DAILY || process.env.TIPPER_MAX_DAILY_CLAIMS_PER_ACCOUNT || 3);
  const maxWalletDailyReward = Number(process.env.TIPPER_MAX_WALLET_REWARD_DAILY || 500000);
  const walletWhitelist = csvSet('TIPPER_WALLET_WHITELIST');
  const accountWhitelist = csvSet('TIPPER_SOCIAL_WHITELIST');
  const walletBlacklist = csvSet('TIPPER_WALLET_BLACKLIST');
  const accountBlacklist = csvSet('TIPPER_SOCIAL_BLACKLIST');
  const accountRaw = String(sourceAccount || '').toLowerCase();
  const hash = contentHash(text);
  const logs = (await readLogs({ confirmedOnly: false, limit: 5000 })).filter(log =>
    log.agent === 'TIPPER-02' &&
    log.status !== 'failure' &&
    log.action !== 'X_STREAM_FAILURE'
  );
  const since = Date.now() - DAY_MS;

  if (walletBlacklist.has(walletKey)) return { blocked: true, reason: `wallet is blacklisted: ${wallet}` };
  if ((accountKey && accountBlacklist.has(accountKey)) || (accountRaw && accountBlacklist.has(accountRaw))) {
    return { blocked: true, reason: `social account is blacklisted: ${accountKey || accountRaw}` };
  }

  const dailyWalletLogs = logs.filter(log =>
    normalizeWallet(log.wallet) === walletKey &&
    new Date(log.timestamp).getTime() >= since
  );
  const dailyWalletAmount = dailyWalletLogs.reduce((sum, log) => sum + Number(log.amount || 0), 0);
  const whitelisted = walletWhitelist.has(walletKey) || (accountKey && accountWhitelist.has(accountKey)) || (accountRaw && accountWhitelist.has(accountRaw));

  if (!whitelisted && dailyWalletLogs.length >= maxWalletDailyClaims) {
    return {
      blocked: true,
      reason: `${wallet} reached ${maxWalletDailyClaims} TIPPER-02 claims in 24h`
    };
  }

  if (!whitelisted && dailyWalletAmount + Number(amount) > maxWalletDailyReward) {
    return {
      blocked: true,
      reason: `${wallet} would exceed ${maxWalletDailyReward} WAGENT daily wallet reward cap`
    };
  }

  if (!whitelisted && accountKey && maxAccountDailyClaims > 0) {
    const accountClaims = logs.filter(log =>
      log.sourceAccount === accountKey &&
      new Date(log.timestamp).getTime() >= since
    ).length;

    if (accountClaims >= maxAccountDailyClaims) {
      return {
        blocked: true,
        reason: `${accountKey} reached ${maxAccountDailyClaims} TIPPER-02 rewards in 24h`
      };
    }
  }

  const repeatedContent = hasRepeatedContent(logs, hash, since);

  if (!whitelisted && repeatedContent) {
    return {
      blocked: true,
      reason: 'same-text spam rejected'
    };
  }

  return { blocked: false, contentHash: hash };
}

export async function processSocialMention({ source, eventId, text, wallet, raw, sourceAccount }) {
  const classification = classifyText(text, { source, sourceAccount, wallet, raw });
  if (!classification) return { ignored: true, reason: 'no keyword match' };
  if (!wallet) return { ignored: true, reason: 'no wallet resolved' };
  const accountKey = socialAccountKey(source, sourceAccount);

  const limitCheck = await checkTipperAbuseLimits({
    source,
    wallet,
    sourceAccount,
    amount: classification.amount,
    text
  });

  if (limitCheck.blocked) {
    await appendLog({
      agent: 'TIPPER-02',
      action: 'SOCIAL_TIP_BLOCKED',
      amount: classification.amount,
      wallet,
      txHash: null,
      reason: limitCheck.reason,
      status: 'ignored',
      sourceAccount: accountKey,
      raw: {
        source,
        eventId,
        contentHash: limitCheck.contentHash,
        rewardTier: classification.tier,
        score: classification.score,
        capped: classification.capped
      }
    });
    return { ignored: true, reason: limitCheck.reason };
  }

  try {
    return await executeTransfer({
      agent: 'TIPPER-02',
      to: wallet,
      amount: classification.amount,
      reason: `${source} ${classification.type} ${classification.tier} reward ${eventId}: ${classification.reason}`,
      sourceAccount: accountKey,
      raw: {
        source,
        eventId,
        contentHash: limitCheck.contentHash,
        rewardTier: classification.tier,
        score: classification.score,
        capped: classification.capped
      }
    });
  } catch (error) {
    await appendLog({
      agent: 'TIPPER-02',
      action: 'SOCIAL_TIP_FAILURE',
      amount: classification.amount,
      wallet,
      txHash: null,
      reason: `${source} ${classification.type} ${classification.tier} reward ${eventId}: ${classification.reason}`,
      status: 'failure',
      sourceAccount: accountKey,
      error: error.message,
      raw
    });
    throw error;
  }
}

export function verifyWebhookSecret(req) {
  const expected = process.env.SOCIAL_WEBHOOK_SECRET;
  if (!expected) return true;
  return req.get('x-wagent-webhook-secret') === expected || req.query.secret === expected;
}
