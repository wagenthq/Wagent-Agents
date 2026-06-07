import { promises as fs } from 'fs';
import path from 'path';
import { appendLog, appendProposal } from './src/db.js';
import { config } from './src/config.js';
import { executeTransfer, provider } from './src/erc20.js';

const DEAD_ADDRESS = '0x000000000000000000000000000000000000dEaD';
const DATA_DIR = path.resolve('data');
const STATE_FILE = path.join(DATA_DIR, 'automation-state.json');

const rules = {
  tickMs: numberEnv('WORKER_TICK_MS', 60_000),
  treasuryProposalAmount: numberEnv('TREASURY_PROPOSAL_AMOUNT', 0),
  treasuryPriceDropPct: numberEnv('TREASURY_PRICE_DROP_PCT', -30, { allowNegative: true }),
  treasuryVolumeSpikePct: numberEnv('TREASURY_VOLUME_SPIKE_PCT', 200),
  treasuryCooldownHours: numberEnv('TREASURY_PROPOSAL_COOLDOWN_HOURS', 24),
  tipperFridayUtcHour: numberEnv('TIPPER_FRIDAY_UTC_HOUR', 0),
  tipperTopPosterAmount: numberEnv('TIPPER_TOP_POSTER_AMOUNT', 1000000),
  tipperAgentkitAmount: numberEnv('TIPPER_AGENTKIT_AMOUNT', 250000),
  tipperWagentAmount: numberEnv('TIPPER_BASIC_REWARD', numberEnv('TIPPER_WAGENT_AMOUNT', 100000)),
  tipperDeployerAmount: numberEnv('TIPPER_DEPLOYER_AMOUNT', 500000),
  burnerVolumeBucketUsd: numberEnv('BURNER_VOLUME_BUCKET_USD', 1_000_000),
  burnerAmount: numberEnv('BURNER_AMOUNT', 1_000_000),
  dropperAmount: numberEnv('DROPPER_DEPLOYER_AMOUNT', 500000),
  dropperEnableDeployerScan: boolEnv('DROPPER_ENABLE_DEPLOYER_SCAN', false),
  dropperMaxBlocksPerTick: numberEnv('DROPPER_MAX_BLOCKS_PER_TICK', 3),
  dropperDailyWelcomeLimit: numberEnv('DROPPER_DAILY_WELCOME_LIMIT', 200)
};

function numberEnv(name, fallback, options = {}) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || (!options.allowNegative && value < 0)) throw new Error(`Invalid ${name}`);
  return value;
}

function boolEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2));
}

async function getState() {
  return readJson(STATE_FILE, {
    processedEvents: [],
    processedDeployers: [],
    lastTreasuryProposalAt: null,
    lastVolume24h: null,
    lastBurnBucket: 0,
    lastScannedBlock: null,
    dropperWelcomeDay: null,
    dropperWelcomeCount: 0,
    lastFridayRun: null
  });
}

async function saveState(state) {
  state.processedEvents = [...new Set(state.processedEvents)].slice(-5000);
  state.processedDeployers = [...new Set(state.processedDeployers.map(a => a.toLowerCase()))].slice(-5000);
  await writeJson(STATE_FILE, state);
}

async function fetchMarket() {
  const pairRef = config.dexScreenerPairRef || config.pairAddress;
  if (!pairRef) {
    return {
      priceUsd: 0,
      liquidityUsd: 0,
      volume24h: 0,
      priceChange24h: 0,
      url: config.dexScreenerUrl || null,
      status: 'pending-pair'
    };
  }
  const url = `https://api.dexscreener.com/latest/dex/pairs/base/${pairRef}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DexScreener returned ${res.status}`);
  const data = await res.json();
  const pair = data.pair || {};
  return {
    priceUsd: Number(pair.priceUsd || 0),
    liquidityUsd: Number(pair.liquidity?.usd || 0),
    volume24h: Number(pair.volume?.h24 || 0),
    priceChange24h: Number(pair.priceChange?.h24 || 0),
    url: pair.url || config.dexScreenerUrl || `https://dexscreener.com/base/${pairRef}`
  };
}

function cooldownPassed(lastIso, hours) {
  if (!lastIso) return true;
  return Date.now() - new Date(lastIso).getTime() >= hours * 60 * 60 * 1000;
}

async function runTreasury(state, market) {
  const volumeSpikePct = state.lastVolume24h && state.lastVolume24h > 0
    ? ((market.volume24h - state.lastVolume24h) / state.lastVolume24h) * 100
    : 0;

  const priceTrigger = market.priceChange24h <= rules.treasuryPriceDropPct;
  const volumeTrigger = volumeSpikePct >= rules.treasuryVolumeSpikePct;
  if (!priceTrigger && !volumeTrigger) return;
  if (!cooldownPassed(state.lastTreasuryProposalAt, rules.treasuryCooldownHours)) return;

  const reason = priceTrigger
    ? `price change ${market.priceChange24h.toFixed(2)}% <= ${rules.treasuryPriceDropPct}%`
    : `volume spike ${volumeSpikePct.toFixed(2)}% >= ${rules.treasuryVolumeSpikePct}%`;

  const proposal = await appendProposal({
    agent: 'TREASURY-01',
    action: 'BUYBACK_PROPOSAL',
    amount: String(rules.treasuryProposalAmount),
    wallet: config.pairAddress || config.dexScreenerPairRef || null,
    txHash: null,
    reason,
    market,
    manualApprovalRequired: true
  });

  await appendLog({
    agent: 'TREASURY-01',
    action: 'BUYBACK_PROPOSAL',
    amount: String(rules.treasuryProposalAmount),
    wallet: config.pairAddress || config.dexScreenerPairRef || null,
    txHash: null,
    reason: `automation proposal ${proposal.id}; no swap executed`,
    status: 'proposal'
  });

  state.lastTreasuryProposalAt = new Date().toISOString();
}

async function runBurner(state, market) {
  const bucket = Math.floor(market.volume24h / rules.burnerVolumeBucketUsd);
  if (bucket <= state.lastBurnBucket) return;

  await executeTransfer({
    agent: 'BURNER-03',
    to: DEAD_ADDRESS,
    amount: String(rules.burnerAmount),
    reason: `automated burn: volume bucket ${bucket} x ${rules.burnerVolumeBucketUsd} USD`
  });

  state.lastBurnBucket = bucket;
}

async function parseCsvQueue(file) {
  try {
    const text = await fs.readFile(file, 'utf8');
    return text
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'))
      .map(line => {
        const [id, wallet, type, amount, ...reasonParts] = line.split(',').map(part => part.trim());
        return { id, wallet, type: (type || '').toLowerCase(), amount, reason: reasonParts.join(', ') };
      });
  } catch {
    return [];
  }
}

async function runTipperQueues(state) {
  const events = await parseCsvQueue(path.join(DATA_DIR, 'tipper-events.csv'));
  for (const event of events) {
    if (!event.id || !event.wallet || state.processedEvents.includes(event.id)) continue;
    const amount = event.amount || amountForTipType(event.type);
    await executeTransfer({
      agent: 'TIPPER-02',
      to: event.wallet,
      amount,
      reason: event.reason || `automated ${event.type || 'tip'}`
    });
    state.processedEvents.push(event.id);
  }
}

function amountForTipType(type) {
  if (type === 'agentkit') return String(rules.tipperAgentkitAmount);
  if (type === 'wagent') return String(rules.tipperWagentAmount);
  if (type === 'new_base_deployer') return String(rules.tipperDeployerAmount);
  return String(rules.tipperWagentAmount);
}

async function runFridayTopPosterTips(state) {
  const now = new Date();
  const key = now.toISOString().slice(0, 10);
  if (now.getUTCDay() !== 5 || now.getUTCHours() !== rules.tipperFridayUtcHour) return;
  if (state.lastFridayRun === key) return;

  const posters = await readJson(path.join(DATA_DIR, 'top-posters.json'), []);
  for (const item of posters.slice(0, 5)) {
    const wallet = typeof item === 'string' ? item : item.wallet;
    if (!wallet) continue;
    await executeTransfer({
      agent: 'TIPPER-02',
      to: wallet,
      amount: String(rules.tipperTopPosterAmount),
      reason: 'automated Friday top /base poster tip'
    });
  }

  state.lastFridayRun = key;
}

async function runDropperQueue(state) {
  const events = await parseCsvQueue(path.join(DATA_DIR, 'dropper-events.csv'));
  for (const event of events) {
    if (!event.id || !event.wallet || state.processedEvents.includes(event.id)) continue;
    await executeTransfer({
      agent: 'DROPPER-04',
      to: event.wallet,
      amount: event.amount || String(rules.dropperAmount),
      reason: event.reason || 'automated dropper queue'
    });
    state.processedEvents.push(event.id);
  }
}

async function runBaseDeployerScan(state) {
  if (!rules.dropperEnableDeployerScan) return;

  const today = new Date().toISOString().slice(0, 10);
  if (state.dropperWelcomeDay !== today) {
    state.dropperWelcomeDay = today;
    state.dropperWelcomeCount = 0;
  }

  if (state.dropperWelcomeCount >= rules.dropperDailyWelcomeLimit) return;

  const latest = await provider.getBlockNumber();
  const fromBlock = state.lastScannedBlock
    ? Math.min(state.lastScannedBlock + 1, latest)
    : latest;
  const toBlock = Math.min(latest, fromBlock + rules.dropperMaxBlocksPerTick - 1);

  for (let blockNumber = fromBlock; blockNumber <= toBlock; blockNumber++) {
    const block = await provider.getBlock(blockNumber, true);
    const txs = block?.prefetchedTransactions || [];
    for (const tx of txs) {
      if (state.dropperWelcomeCount >= rules.dropperDailyWelcomeLimit) return;
      if (tx.to !== null) continue;
      const from = tx.from.toLowerCase();
      if (state.processedDeployers.includes(from)) continue;

      await executeTransfer({
        agent: 'DROPPER-04',
        to: tx.from,
        amount: String(rules.dropperAmount),
        reason: `welcome gift for new Base contract deployer: block ${blockNumber}`
      });

      state.processedDeployers.push(from);
      state.dropperWelcomeCount += 1;
    }
    state.lastScannedBlock = blockNumber;
  }
}

async function tick() {
  const state = await getState();
  try {
    const market = await fetchMarket();
    await runTreasury(state, market);
    await runBurner(state, market);
    state.lastVolume24h = market.volume24h;
  } catch (error) {
    await appendLog({
      agent: 'WORKER',
      action: 'MARKET_AUTOMATION_FAILURE',
      amount: '0',
      wallet: config.pairAddress || config.dexScreenerPairRef || null,
      txHash: null,
      reason: 'market automation tick failed',
      status: 'failure',
      error: error.message
    });
  }

  for (const task of [runTipperQueues, runFridayTopPosterTips, runDropperQueue, runBaseDeployerScan]) {
    try {
      await task(state);
    } catch (error) {
      await appendLog({
        agent: 'WORKER',
        action: 'AUTOMATION_FAILURE',
        amount: '0',
        wallet: config.tokenAddress || null,
        txHash: null,
        reason: task.name,
        status: 'failure',
        error: error.message
      });
    }
  }

  await saveState(state);
}

console.log(`WAGENT automation worker online. dryRun=${config.dryRun} tickMs=${rules.tickMs}`);
await tick();
setInterval(() => tick().catch(error => console.error(error)), rules.tickMs);
