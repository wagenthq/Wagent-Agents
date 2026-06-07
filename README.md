# WAGENT Mainnet Agent System

WAGENT is an autonomous agent-powered memecoin ecosystem for Base. The codebase supports a contract-address-less pending mode, but this deploy package can run with the current token CA supplied in `.env`.

## Token Model

- Symbol: `$WAGENT`
- Network: Base Mainnet, chain ID `8453`
- Max supply: `200,000,000,000` WAGENT (`200B`)
- Token CA: configured through `.env`, replaceable later
- Day-1 model reference: `$100,000` market cap implies an estimated `0.000001` USD per WAGENT. This is display math only, not a live price.

## Agent Economy Distribution

| Agent | Allocation | % of Agent Wallet | % of Total Supply | Purpose |
| --- | ---: | ---: | ---: | --- |
| TIPPER-02 | 10B | 50% | 5% | Rewards useful attention across X/Farcaster |
| DROPPER-04 | 4.5B | 22.5% | 2.25% | Airdrops to builders, holders, and active Base users |
| TREASURY-01 | 3.5B | 17.5% | 1.75% | Ecosystem incentives, contests, integrations, emergency support |
| BURNER-03 | 2B | 10% | 1% | Milestone-based burn events |

Total agent allocation: `20B WAGENT`, equal to `10%` of supply.

## Safety Model

The system is designed as a hardened, fail-safe, least-privilege agent stack:

- Global pause switch
- Per-agent pause switch
- Global and per-agent dry-run mode
- Missing CA blocks transfers and forces simulation behavior
- Separate private keys per agent
- Max transaction and daily spend limits
- Per-wallet and per-social daily claim caps
- Duplicate and same-text spam checks
- Wallet/address validation
- Transaction and error logging
- Manual-approval-ready treasury/burn flows
- Public frontend never receives private keys or RPC secrets

Never disable dry-run or global pause until token CA, private keys, caps, RPC, and agent wallet balances have been reviewed. Rotate any private keys or API keys that were pasted into chat before serious production use.

## Adding The CA Later

After launch, add the token address only in environment config:

```bash
TOKEN_CONTRACT_ADDRESS=0xCCC40c4EACBfd2197A21476F1B06dA46B701a526
NEXT_PUBLIC_TOKEN_CA=0xCCC40c4EACBfd2197A21476F1B06dA46B701a526
TOKEN_CA_STATUS=active
```

Then restart:

```bash
pm2 restart wagent-site wagent-agents wagent-x-listener --update-env
pm2 save
```

Do not hardcode the CA in frontend or backend source files.

## Required Environment Variables

Use `.env.example` as the source of truth. At minimum, review:

- `CHAIN_ID=8453`
- `TOKEN_CONTRACT_ADDRESS` and `NEXT_PUBLIC_TOKEN_CA`
- `AGENTS_GLOBAL_DRY_RUN` and `AGENTS_GLOBAL_PAUSED`
- `BASE_RPC_URL`
- `PRIVATE_KEY_TIPPER`, `PRIVATE_KEY_DROPPER`, `PRIVATE_KEY_TREASURY`, `PRIVATE_KEY_BURNER`
- Per-agent caps such as `TIPPER_DAILY_CAP`, `TIPPER_MAX_TX_AMOUNT`, and `DROPPER_MAX_DAILY_SPEND`
- API keys such as `X_BEARER_TOKEN`, `FARCASTER_API_KEY`, and `BASESCAN_API_KEY`

Never commit `.env` or private keys.

## Command Center Behavior

When no CA is configured, the public command center stays online in simulation mode:

- CA: active when the provided env CA is used
- Transfers: disabled
- Agent execution: dry-run
- Public display: active simulation with fallback data

When a CA is configured and safety switches are reviewed:

- CA: active
- Transfers: enabled only if global pause is false and dry-run is false
- Feed: confirmed backend logs with Basescan links

## Enabling Live Mode Safely

1. Confirm `CHAIN_ID=8453`.
2. Confirm `TOKEN_CONTRACT_ADDRESS` is set to the live CA.
3. Add separate private keys for each agent.
4. Review max tx and daily caps.
5. Confirm wallet balances.
6. Set only the agent you want live to `*_DRY_RUN=false`.
7. Set `AGENTS_GLOBAL_DRY_RUN=false`.
8. Set `AGENTS_GLOBAL_PAUSED=false`.
9. Restart PM2 with `--update-env`.

Keep treasury and burner conservative until manual approval flows are reviewed.

## Commands

```bash
npm install
npm run lint
npm run test
npm run build
npm start
```

Production PM2:

```bash
pm2 start server.js --name wagent-site --update-env
pm2 start worker.js --name wagent-agents --update-env
pm2 start x-listener.js --name wagent-x-listener --update-env
pm2 save
```
