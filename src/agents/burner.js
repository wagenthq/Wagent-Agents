import { executeTransfer } from '../erc20.js';

const DEAD_ADDRESS = '0x000000000000000000000000000000000000dEaD';
const [, , amount, ...reasonParts] = process.argv;

if (!amount) {
  console.error('Usage: npm run burn -- <amount> <reason>');
  process.exit(1);
}

executeTransfer({
  agent: 'BURNER-03',
  to: DEAD_ADDRESS,
  amount,
  reason: reasonParts.join(' ') || 'manual burn'
}).then(record => {
  console.log(JSON.stringify(record, null, 2));
}).catch(error => {
  console.error(error.message);
  process.exit(1);
});
