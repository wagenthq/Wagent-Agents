import { Contract, JsonRpcProvider, Wallet, formatUnits, parseUnits } from 'ethers';
import { config } from './config.js';
import { appendLog } from './db.js';
import { evaluateTransferGuard } from './limits.js';

const ERC20_ABI = [
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)'
];

export const provider = new JsonRpcProvider(config.rpcUrl, config.chainId);

export async function assertBaseMainnet() {
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== config.chainId) {
    throw new Error(`Connected RPC chain ${network.chainId}; expected Base mainnet ${config.chainId}`);
  }
}

export async function getToken() {
  if (!config.tokenAddress) {
    throw new Error('Token contract address is pending');
  }
  await assertBaseMainnet();
  return new Contract(config.tokenAddress, ERC20_ABI, provider);
}

export async function executeTransfer({ agent, to, amount, reason, sourceAccount, raw }) {
  const action = agentAction(agent);
  try {
    const guard = await evaluateTransferGuard({ agent, to, amount });
    const recipient = guard.recipient || to;
    const policy = config.agents[agent];

    if (!guard.ok) {
      return appendLog({
        agent,
        action: guard.status === 'dry-run' ? 'DRY_RUN_TRANSFER' : 'BLOCKED_TRANSFER',
        amount: String(amount),
        wallet: recipient,
        txHash: null,
        reason: `${reason || action}: ${guard.reason}`,
        status: guard.status,
        sourceAccount,
        raw
      });
    }

    const token = await getToken();
    const decimals = await token.decimals();
    const wallet = policy.privateKey ? new Wallet(policy.privateKey, provider) : Wallet.createRandom().connect(provider);
    const value = parseUnits(String(amount), decimals);
    const balance = await token.balanceOf(wallet.address);

    if (balance < value) {
      throw new Error(`Insufficient WAGENT balance: ${formatUnits(balance, decimals)} available`);
    }

    const connectedToken = token.connect(wallet);
    const tx = await connectedToken.transfer(recipient, value);
    const receipt = await tx.wait(1);
    return appendLog({
      agent,
      action,
      amount: String(amount),
      wallet: recipient,
      txHash: receipt.hash,
      reason,
      status: 'success',
      sourceAccount,
      raw
    });
  } catch (error) {
    await appendLog({
      agent,
      action,
      amount: String(amount),
      wallet: to,
      txHash: null,
      reason,
      status: 'failure',
      sourceAccount,
      raw,
      error: error.message
    });
    throw error;
  }
}

function agentAction(agent) {
  return {
    'TIPPER-02': 'TIP',
    'BURNER-03': 'BURN',
    'DROPPER-04': 'DROP',
    'TREASURY-01': 'BUYBACK_PROPOSAL'
  }[agent] || 'TRANSFER';
}
