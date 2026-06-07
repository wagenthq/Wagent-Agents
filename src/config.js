import dotenv from 'dotenv';
import {
  AGENT_ALLOCATION_MODEL,
  WAGENT_AGENT_ALLOCATION,
  WAGENT_CHAIN_ID,
  boolEnv,
  getTokenConfig,
  numberEnv,
  optionalAddress
} from './token-config.js';

dotenv.config();

const token = getTokenConfig();
const chainId = numberEnv('CHAIN_ID', WAGENT_CHAIN_ID);
const globalDryRun = boolEnv('AGENTS_GLOBAL_DRY_RUN', boolEnv('DRY_RUN', true));
const globalPaused = boolEnv('AGENTS_GLOBAL_PAUSED', false);

function envValue(...names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  return '';
}

function cleanDexScreenerUrl(raw) {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'dexscreener.com') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

const dexScreenerPairRef = envValue('DEXSCREENER_PAIR_ID', 'DEXSCREENER_PAIR_ADDRESS');
const pairAddress = optionalAddress(process.env.WAGENT_PAIR_ADDRESS || '', 'pair address');
const marketPairRef = dexScreenerPairRef || pairAddress;
const dexScreenerUrl = cleanDexScreenerUrl(envValue('NEXT_PUBLIC_DEXSCREENER_URL', 'DEXSCREENER_URL'))
  || (marketPairRef ? `https://dexscreener.com/base/${marketPairRef}` : '');

function agentPolicy(agent, options) {
  return {
    allocation: AGENT_ALLOCATION_MODEL[agent].allocation,
    allocationLabel: AGENT_ALLOCATION_MODEL[agent].allocationLabel,
    privateKey: envValue(...options.privateKeyNames),
    maxTxAmount: numberEnv(options.maxTxName, options.maxTxFallback),
    maxDailySpend: numberEnv(options.maxDailyName, options.maxDailyFallback),
    dryRun: boolEnv(options.dryRunName, globalDryRun),
    paused: boolEnv(options.pausedName, false)
  };
}

export const config = {
  port: numberEnv('PORT', 3000),
  rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
  token,
  tokenAddress: token.tokenAddress,
  pairAddress,
  dexScreenerPairRef: marketPairRef,
  dexScreenerUrl,
  chainId,
  dryRun: globalDryRun,
  globalDryRun,
  globalPaused,
  requireTokenCa: boolEnv('AGENTS_REQUIRE_TOKEN_CA', true),
  totalSupply: token.totalSupply,
  totalSupplyLabel: token.totalSupplyLabel,
  agentAllocationTotal: Number(WAGENT_AGENT_ALLOCATION),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  agents: {
    'TIPPER-02': agentPolicy('TIPPER-02', {
      privateKeyNames: ['PRIVATE_KEY_TIPPER', 'TIPPER_PRIVATE_KEY'],
      maxTxName: 'TIPPER_MAX_TX_AMOUNT',
      maxTxFallback: numberEnv('TIPPER_BASIC_REWARD', 100000),
      maxDailyName: 'TIPPER_MAX_DAILY_SPEND',
      maxDailyFallback: numberEnv('TIPPER_DAILY_CAP', 25000000),
      dryRunName: 'TIPPER_DRY_RUN',
      pausedName: 'TIPPER_PAUSED'
    }),
    'DROPPER-04': agentPolicy('DROPPER-04', {
      privateKeyNames: ['PRIVATE_KEY_DROPPER', 'DROPPER_PRIVATE_KEY'],
      maxTxName: 'DROPPER_MAX_TX_AMOUNT',
      maxTxFallback: 1000000,
      maxDailyName: 'DROPPER_MAX_DAILY_SPEND',
      maxDailyFallback: 25000000,
      dryRunName: 'DROPPER_DRY_RUN',
      pausedName: 'DROPPER_PAUSED'
    }),
    'TREASURY-01': agentPolicy('TREASURY-01', {
      privateKeyNames: ['PRIVATE_KEY_TREASURY', 'TREASURY_PRIVATE_KEY'],
      maxTxName: 'TREASURY_MAX_TX_AMOUNT',
      maxTxFallback: 0,
      maxDailyName: 'TREASURY_MAX_DAILY_SPEND',
      maxDailyFallback: 0,
      dryRunName: 'TREASURY_DRY_RUN',
      pausedName: 'TREASURY_PAUSED'
    }),
    'BURNER-03': agentPolicy('BURNER-03', {
      privateKeyNames: ['PRIVATE_KEY_BURNER', 'BURNER_PRIVATE_KEY'],
      maxTxName: 'BURNER_MAX_TX_AMOUNT',
      maxTxFallback: 200000000,
      maxDailyName: 'BURNER_MAX_DAILY_SPEND',
      maxDailyFallback: 200000000,
      dryRunName: 'BURNER_DRY_RUN',
      pausedName: 'BURNER_PAUSED'
    })
  }
};

if (config.chainId !== WAGENT_CHAIN_ID) {
  throw new Error(`Refusing to start: WAGENT backend only supports Base mainnet chain ID ${WAGENT_CHAIN_ID}`);
}
