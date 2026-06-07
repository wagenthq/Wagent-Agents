import { getAddress, isAddress } from 'ethers';
import { config } from './config.js';
import { dailySpend } from './db.js';

export function validateRecipient(address) {
  if (!isAddress(address)) throw new Error(`Invalid recipient address: ${address}`);
  return getAddress(address);
}

export function wouldExceedDailyCap(spent, amount, limit) {
  return Number(spent) + Number(amount) > Number(limit);
}

export async function enforceSpendPolicy(agent, amount, runtimeConfig = config) {
  const policy = runtimeConfig.agents[agent];
  if (!policy) throw new Error(`Unknown agent: ${agent}`);
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) throw new Error('Amount must be positive');
  if (numericAmount > policy.maxTxAmount) {
    throw new Error(`${agent} amount ${numericAmount} exceeds max transaction amount ${policy.maxTxAmount}`);
  }
  const spent = await dailySpend(agent);
  if (wouldExceedDailyCap(spent, numericAmount, policy.maxDailySpend)) {
    throw new Error(`${agent} daily spend ${spent + numericAmount} exceeds limit ${policy.maxDailySpend}`);
  }
}

export async function evaluateTransferGuard({ agent, amount, to }) {
  return evaluateTransferGuardWithConfig(config, { agent, amount, to });
}

export async function evaluateTransferGuardWithConfig(runtimeConfig, { agent, amount, to }) {
  const policy = runtimeConfig.agents[agent];
  if (!policy) return { ok: false, status: 'blocked', reason: `Unknown agent: ${agent}` };

  let recipient;
  try {
    recipient = validateRecipient(to);
  } catch (error) {
    return { ok: false, status: 'blocked', reason: error.message };
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { ok: false, status: 'blocked', recipient, reason: `Invalid transfer amount: ${amount}` };
  }
  if (runtimeConfig.globalPaused) {
    return { ok: false, status: 'blocked', recipient, reason: 'global pause is enabled' };
  }
  if (policy.paused) {
    return { ok: false, status: 'blocked', recipient, reason: `${agent} is paused` };
  }
  if (runtimeConfig.globalDryRun || policy.dryRun) {
    return { ok: false, status: 'dry-run', recipient, reason: 'dry-run mode is enabled' };
  }
  if (runtimeConfig.requireTokenCa && !runtimeConfig.tokenAddress) {
    return { ok: false, status: 'blocked', recipient, reason: 'token contract address is pending' };
  }
  if (!policy.privateKey) {
    return { ok: false, status: 'blocked', recipient, reason: `missing private key for ${agent}` };
  }
  if (!runtimeConfig.rpcUrl) {
    return { ok: false, status: 'blocked', recipient, reason: 'missing Base RPC URL' };
  }

  try {
    await enforceSpendPolicy(agent, amount, runtimeConfig);
  } catch (error) {
    return { ok: false, status: 'blocked', recipient, reason: error.message };
  }

  return { ok: true, status: 'ready', recipient, reason: 'ready' };
}
