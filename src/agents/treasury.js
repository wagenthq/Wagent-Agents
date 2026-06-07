import { config } from '../config.js';
import { appendLog, appendProposal } from '../db.js';

async function fetchDexScreener() {
  const pairRef = config.dexScreenerPairRef || config.pairAddress;
  if (!pairRef) {
    return { pair: null, status: 'pending-pair' };
  }
  const url = `https://api.dexscreener.com/latest/dex/pairs/base/${pairRef}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DexScreener request failed: ${res.status}`);
  return res.json();
}

const [, , requestedAmount = '0', ...reasonParts] = process.argv;
const reason = reasonParts.join(' ') || 'treasury observation';

try {
  const data = await fetchDexScreener();
  const pair = data.pair || {};
  const proposal = await appendProposal({
    agent: 'TREASURY-01',
    action: 'BUYBACK_PROPOSAL',
    amount: String(requestedAmount),
    wallet: config.pairAddress || config.dexScreenerPairRef || null,
    txHash: null,
    reason,
    market: {
      priceUsd: pair.priceUsd || null,
      liquidityUsd: pair.liquidity?.usd || null,
      volume24h: pair.volume?.h24 || null,
      priceChange24h: pair.priceChange?.h24 || null
    },
    manualApprovalRequired: true
  });
  await appendLog({
    agent: 'TREASURY-01',
    action: 'BUYBACK_PROPOSAL',
    amount: String(requestedAmount),
    wallet: config.pairAddress || config.dexScreenerPairRef || null,
    txHash: null,
    reason: 'proposal created; no swap executed',
    status: 'proposal'
  });
  console.log(JSON.stringify(proposal, null, 2));
} catch (error) {
  await appendLog({
    agent: 'TREASURY-01',
    action: 'BUYBACK_PROPOSAL',
    amount: String(requestedAmount),
    wallet: config.pairAddress || config.dexScreenerPairRef || null,
    txHash: null,
    reason,
    status: 'failure',
    error: error.message
  });
  console.error(error.message);
  process.exit(1);
}
