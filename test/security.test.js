import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { classifyText } from '../src/automation/social.js';

async function file(path) {
  return readFile(new URL(path, import.meta.url), 'utf8');
}

test('total supply is configured as 200B WAGENT', async () => {
  const tokenConfig = await file('../src/token-config.js');
  const envExample = await file('../.env.example');
  assert.match(tokenConfig, /WAGENT_TOTAL_SUPPLY\s*=\s*'200000000000'/);
  assert.match(tokenConfig, /WAGENT_TOTAL_SUPPLY_LABEL\s*=\s*'200B'/);
  assert.match(envExample, /NEXT_PUBLIC_TOTAL_SUPPLY=200000000000/);
});

test('agent allocations total exactly 20B with correct percentages', async () => {
  const tokenConfig = await file('../src/token-config.js');
  assert.match(tokenConfig, /allocation:\s*10_000_000_000[\s\S]*agentPercent:\s*50[\s\S]*totalPercent:\s*5/);
  assert.match(tokenConfig, /allocation:\s*4_500_000_000[\s\S]*agentPercent:\s*22\.5[\s\S]*totalPercent:\s*2\.25/);
  assert.match(tokenConfig, /allocation:\s*3_500_000_000[\s\S]*agentPercent:\s*17\.5[\s\S]*totalPercent:\s*1\.75/);
  assert.match(tokenConfig, /allocation:\s*2_000_000_000[\s\S]*agentPercent:\s*10[\s\S]*totalPercent:\s*1/);
});

test('live CA and pair are configured through env example', async () => {
  const html = await file('../index.html');
  const simulation = await file('../simulation.js');
  const envExample = await file('../.env.example');
  assert.match(html, /0xCCC40c4EACBfd2197A21476F1B06dA46B701a526/);
  assert.match(simulation, /caStatus:\s*'active'/);
  assert.match(envExample, /TOKEN_CONTRACT_ADDRESS=0xCCC40c4EACBfd2197A21476F1B06dA46B701a526/);
  assert.match(envExample, /WAGENT_PAIR_ADDRESS=\s*(?:\n|$)/);
  assert.match(envExample, /DEXSCREENER_PAIR_ID=0x38500016922bbaed15402b53b047f20bc7ad2ec5f7cd29bd40a197fa4c03b5ce/);
  assert.match(envExample, /NEXT_PUBLIC_DEXSCREENER_URL=https:\/\/dexscreener\.com\/base\/0x38500016922bbaed15402b53b047f20bc7ad2ec5f7cd29bd40a197fa4c03b5ce/);
  assert.doesNotMatch(html + simulation, /0xFD046ECAf946c495f8ADC4f1545E0040679B2156/i);
});

test('transfer guard blocks unsafe execution states', async () => {
  const limits = await file('../src/limits.js');
  assert.match(limits, /global pause is enabled/);
  assert.match(limits, /dry-run mode is enabled/);
  assert.match(limits, /token contract address is pending/);
  assert.match(limits, /missing private key/);
  assert.match(limits, /missing Base RPC URL/);
  assert.match(limits, /Invalid recipient address/);
});

test('TIPPER caps and duplicate controls are present', async () => {
  const envExample = await file('../.env.example');
  const social = await file('../src/automation/social.js');
  assert.match(envExample, /TIPPER_DAILY_CAP=25000000/);
  assert.match(envExample, /TIPPER_BASIC_REWARD=100000/);
  assert.match(envExample, /TIPPER_MAX_CLAIMS_PER_WALLET_DAILY=3/);
  assert.match(envExample, /TIPPER_MAX_CLAIMS_PER_SOCIAL_DAILY=3/);
  assert.match(envExample, /TIPPER_MAX_WALLET_REWARD_DAILY=500000/);
  assert.match(social, /same-text spam rejected/);
  assert.match(social, /hasRepeatedContent/);
});

test('TIPPER social rewards classify by quality tier instead of always 100K', () => {
  const previous = {
    TIPPER_BASIC_REWARD: process.env.TIPPER_BASIC_REWARD,
    TIPPER_GOOD_REWARD: process.env.TIPPER_GOOD_REWARD,
    TIPPER_STRONG_REWARD: process.env.TIPPER_STRONG_REWARD,
    TIPPER_THREAD_REWARD: process.env.TIPPER_THREAD_REWARD,
    TIPPER_BUILDER_MIN_REWARD: process.env.TIPPER_BUILDER_MIN_REWARD,
    TIPPER_VIRAL_MIN_REWARD: process.env.TIPPER_VIRAL_MIN_REWARD,
    TIPPER_MAX_WALLET_REWARD_DAILY: process.env.TIPPER_MAX_WALLET_REWARD_DAILY,
    TIPPER_SOCIAL_WHITELIST: process.env.TIPPER_SOCIAL_WHITELIST,
    TIPPER_ENABLE_VIRAL_AUTO: process.env.TIPPER_ENABLE_VIRAL_AUTO
  };

  process.env.TIPPER_BASIC_REWARD = '100000';
  process.env.TIPPER_GOOD_REWARD = '250000';
  process.env.TIPPER_STRONG_REWARD = '500000';
  process.env.TIPPER_THREAD_REWARD = '1000000';
  process.env.TIPPER_BUILDER_MIN_REWARD = '2500000';
  process.env.TIPPER_VIRAL_MIN_REWARD = '10000000';
  process.env.TIPPER_MAX_WALLET_REWARD_DAILY = '500000';
  process.env.TIPPER_SOCIAL_WHITELIST = '';
  process.env.TIPPER_ENABLE_VIRAL_AUTO = 'false';

  assert.equal(classifyText('$WAGENT 0x8533736685E44C6fbc8C15454Baefc22F727111fd').amount, '100000');
  assert.equal(classifyText('$WAGENT is a based AI agent meme for the community with real energy').amount, '250000');
  assert.equal(classifyText('$WAGENT builder analysis for Base agents, ecosystem tooling, distribution, and community growth with a clear breakdown').amount, '500000');
  assert.equal(classifyText('$WAGENT thread 1/ here is a longer quality thread. It explains the ecosystem. It includes builder context and analysis.').amount, '500000');

  process.env.TIPPER_SOCIAL_WHITELIST = 'x:builder42';
  assert.equal(
    classifyText('$WAGENT builder deployed a Base integration for the agent ecosystem', {
      source: 'x',
      sourceAccount: 'builder42'
    }).amount,
    '2500000'
  );

  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('frontend includes public agent economy distribution and reward model', async () => {
  const html = await file('../index.html');
  assert.match(html, /Agent economy/);
  assert.match(html, /TIPPER-02[\s\S]*10B[\s\S]*50%[\s\S]*5%/);
  assert.match(html, /DROPPER-04[\s\S]*4\.5B[\s\S]*22\.5%[\s\S]*2\.25%/);
  assert.match(html, /Basic valid post[\s\S]*100K WAGENT/);
  assert.match(html, /Daily emission cap[\s\S]*25M WAGENT\/day/);
  assert.match(html, /Hardened agent architecture/);
});
