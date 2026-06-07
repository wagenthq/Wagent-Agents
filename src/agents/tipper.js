import { executeTransfer } from '../erc20.js';

function args() {
  const [, , wallet, amount = process.env.TIPPER_BASIC_REWARD || '100000', ...reasonParts] = process.argv;
  return { wallet, amount, reason: reasonParts.join(' ') || 'manual tip' };
}

const { wallet, amount, reason } = args();
if (!wallet) {
  console.error('Usage: npm run tip -- <wallet> <amount> <reason>');
  process.exit(1);
}

executeTransfer({
  agent: 'TIPPER-02',
  to: wallet,
  amount,
  reason
}).then(record => {
  console.log(JSON.stringify(record, null, 2));
}).catch(error => {
  console.error(error.message);
  process.exit(1);
});
