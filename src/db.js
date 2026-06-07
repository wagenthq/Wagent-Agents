import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const dataDir = path.resolve('data');
const logPath = path.join(dataDir, 'agent-logs.json');
const proposalPath = path.join(dataDir, 'buyback-proposals.json');

async function ensureFile(file, initial) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.access(file);
  } catch {
    await fs.writeFile(file, JSON.stringify(initial, null, 2));
  }
}

async function readJson(file, initial = []) {
  await ensureFile(file, initial);
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function writeJson(file, value) {
  await fs.writeFile(file, JSON.stringify(value, null, 2));
}

export async function appendLog(entry) {
  const logs = await readJson(logPath);
  const record = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    status: 'unknown',
    txHash: null,
    ...entry
  };
  logs.unshift(record);
  await writeJson(logPath, logs.slice(0, 5000));
  return record;
}

export async function readLogs({ confirmedOnly = false, limit = 100 } = {}) {
  const logs = await readJson(logPath);
  const filtered = confirmedOnly ? logs.filter(log => log.status === 'success' && log.txHash) : logs;
  return filtered.slice(0, limit);
}

export async function dailySpend(agent) {
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const logs = await readLogs({ confirmedOnly: true, limit: 5000 });
  return logs
    .filter(log => log.agent === agent && new Date(log.timestamp).getTime() >= since)
    .reduce((sum, log) => sum + Number(log.amount || 0), 0);
}

export async function appendProposal(proposal) {
  const proposals = await readJson(proposalPath);
  const record = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    status: 'PENDING_MANUAL_APPROVAL',
    ...proposal
  };
  proposals.unshift(record);
  await writeJson(proposalPath, proposals.slice(0, 1000));
  return record;
}
