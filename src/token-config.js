import { getAddress, isAddress } from 'ethers';

export const WAGENT_CHAIN_ID = 8453;
export const WAGENT_CHAIN = 'base';
export const WAGENT_SYMBOL = 'WAGENT';
export const WAGENT_TOTAL_SUPPLY = '200000000000';
export const WAGENT_TOTAL_SUPPLY_LABEL = '200B';
export const WAGENT_AGENT_ALLOCATION = '20000000000';

export const AGENT_ALLOCATION_MODEL = Object.freeze({
  'TIPPER-02': {
    allocation: 10_000_000_000,
    allocationLabel: '10B',
    agentPercent: 50,
    totalPercent: 5,
    purpose: 'Rewards useful attention across X/Farcaster'
  },
  'DROPPER-04': {
    allocation: 4_500_000_000,
    allocationLabel: '4.5B',
    agentPercent: 22.5,
    totalPercent: 2.25,
    purpose: 'Airdrops to builders, holders, and active Base users'
  },
  'TREASURY-01': {
    allocation: 3_500_000_000,
    allocationLabel: '3.5B',
    agentPercent: 17.5,
    totalPercent: 1.75,
    purpose: 'Ecosystem incentives, contests, integrations, emergency support'
  },
  'BURNER-03': {
    allocation: 2_000_000_000,
    allocationLabel: '2B',
    agentPercent: 10,
    totalPercent: 1,
    purpose: 'Milestone-based burn events'
  }
});

export function boolEnv(name, fallback = false, env = process.env) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
}

export function numberEnv(name, fallback = 0, env = process.env) {
  const raw = env[name];
  if (raw === undefined || raw === '') return Number(fallback);
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid numeric env var: ${name}`);
  }
  return value;
}

export function optionalAddress(value, label = 'address') {
  if (!value) return null;
  if (!isAddress(value)) throw new Error(`Invalid ${label}`);
  return getAddress(value);
}

export function getTokenConfig(env = process.env) {
  const tokenAddress = optionalAddress(env.TOKEN_CONTRACT_ADDRESS || env.WAGENT_CA || '', 'token contract address');
  return {
    symbol: WAGENT_SYMBOL,
    chainId: WAGENT_CHAIN_ID,
    chain: WAGENT_CHAIN,
    totalSupply: WAGENT_TOTAL_SUPPLY,
    totalSupplyLabel: WAGENT_TOTAL_SUPPLY_LABEL,
    tokenAddress,
    caStatus: tokenAddress ? 'active' : 'pending'
  };
}

export function getPublicTokenConfig(env = process.env) {
  const tokenAddress = optionalAddress(env.NEXT_PUBLIC_TOKEN_CA || '', 'public token contract address');
  return {
    symbol: env.NEXT_PUBLIC_TOKEN_SYMBOL || WAGENT_SYMBOL,
    chainId: numberEnv('NEXT_PUBLIC_CHAIN_ID', WAGENT_CHAIN_ID, env),
    chain: env.NEXT_PUBLIC_CHAIN || WAGENT_CHAIN,
    totalSupply: env.NEXT_PUBLIC_TOTAL_SUPPLY || WAGENT_TOTAL_SUPPLY,
    totalSupplyLabel: env.NEXT_PUBLIC_TOTAL_SUPPLY_LABEL || WAGENT_TOTAL_SUPPLY_LABEL,
    tokenAddress,
    caStatus: tokenAddress ? 'active' : 'pending'
  };
}
