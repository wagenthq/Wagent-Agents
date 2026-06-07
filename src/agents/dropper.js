import { promises as fs } from 'fs';
import { executeTransfer } from '../erc20.js';

function parseCsv(text) {
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const [wallet, amount = process.env.DROPPER_DEPLOYER_AMOUNT || '500000', ...reasonParts] = line.split(',').map(part => part.trim());
      return { wallet, amount, reason: reasonParts.join(', ') || 'csv drop' };
    });
}

const [, , filePath] = process.argv;
if (!filePath) {
  console.error('Usage: npm run drop -- <drops/wallets.csv>');
  process.exit(1);
}

const rows = parseCsv(await fs.readFile(filePath, 'utf8'));
const results = [];

for (const row of rows) {
  try {
    results.push(await executeTransfer({
      agent: 'DROPPER-04',
      to: row.wallet,
      amount: row.amount,
      reason: row.reason
    }));
  } catch (error) {
    results.push({ wallet: row.wallet, amount: row.amount, status: 'failure', error: error.message });
  }
}

console.log(JSON.stringify(results, null, 2));
if (results.some(result => result.status === 'failure')) process.exit(1);
