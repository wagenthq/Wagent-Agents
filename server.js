import express from 'express';
import helmet from 'helmet';
import path from 'path';
import { config } from './src/config.js';
import { readLogs } from './src/db.js';
import { registerSocialRoutes } from './social-routes.js';
import { AGENT_ALLOCATION_MODEL } from './src/token-config.js';

const app = express();
const root = path.resolve('.');

app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(express.json({ limit: '256kb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-wagent-webhook-secret');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

registerSocialRoutes(app);

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    chainId: config.chainId,
    network: 'base-mainnet',
    dryRun: config.dryRun,
    globalPaused: config.globalPaused,
    caStatus: config.token.caStatus,
    tokenAddress: config.tokenAddress,
    transfersEnabled: Boolean(config.tokenAddress && !config.globalPaused && !config.globalDryRun)
  });
});

app.get('/api/public-config', (req, res) => {
  res.json({
    project: 'WAGENT',
    token: {
      symbol: config.token.symbol,
      chain: config.token.chain,
      chainId: config.token.chainId,
      totalSupply: config.token.totalSupply,
      totalSupplyLabel: config.token.totalSupplyLabel,
      caStatus: config.token.caStatus,
      tokenAddress: config.tokenAddress,
      pairAddress: config.pairAddress || null,
      dexScreenerPairRef: config.dexScreenerPairRef || null,
      dexScreenerUrl: config.dexScreenerUrl || null
    },
    security: {
      simulationMode: !config.tokenAddress,
      globalDryRun: config.globalDryRun,
      globalPaused: config.globalPaused,
      transfersEnabled: Boolean(config.tokenAddress && !config.globalPaused && !config.globalDryRun)
    },
    agents: AGENT_ALLOCATION_MODEL
  });
});

app.get('/api/agent-feed', async (req, res, next) => {
  try {
    const allLogs = await readLogs({ confirmedOnly: true, limit: 5000 });
    const logs = allLogs.slice(0, 150);
    const countBy = word => allLogs.filter(log => String(log.action || '').toLowerCase().includes(word)).length;
    res.json({
      logs,
      summary: {
        total: allLogs.length,
        burns: countBy('burn'),
        tips: countBy('tip'),
        drops: countBy('drop'),
        buybacks: countBy('buyback'),
        agents: {
          'TREASURY-01': allLogs.filter(log => log.agent === 'TREASURY-01').length,
          'TIPPER-02': allLogs.filter(log => log.agent === 'TIPPER-02').length,
          'BURNER-03': allLogs.filter(log => log.agent === 'BURNER-03').length,
          'DROPPER-04': allLogs.filter(log => log.agent === 'DROPPER-04').length
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/market', async (req, res, next) => {
  try {
    const pairRef = config.dexScreenerPairRef || config.pairAddress;
    if (!pairRef) {
      res.json({
        pairAddress: null,
        dexScreenerPairRef: null,
        priceUsd: null,
        marketCap: null,
        volume24h: null,
        priceChange24h: null,
        dexUrl: config.dexScreenerUrl || null,
        status: 'pending-pair'
      });
      return;
    }
    const url = `https://api.dexscreener.com/latest/dex/pairs/base/${pairRef}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`DexScreener returned ${response.status}`);
    const data = await response.json();
    const pair = data.pair || {};
    res.json({
      pairAddress: config.pairAddress || pair.pairAddress || null,
      dexScreenerPairRef: pairRef,
      priceUsd: pair.priceUsd || null,
      marketCap: pair.marketCap || pair.fdv || null,
      volume24h: pair.volume?.h24 || null,
      priceChange24h: pair.priceChange?.h24 || null,
      dexUrl: pair.url || config.dexScreenerUrl || `https://dexscreener.com/base/${pairRef}`
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/chat', async (req, res, next) => {
  try {
    if (!config.deepseekApiKey) {
      res.json({ reply: 'Mainnet is live on Base. The agent feed shows confirmed backend logs only, and treasury buybacks require manual approval first.' });
      return;
    }
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.deepseekApiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        max_tokens: 500,
        messages: req.body.messages || []
      })
    });
    if (!response.ok) throw new Error(`Chat provider returned ${response.status}`);
    const data = await response.json();
    res.json({ reply: data?.choices?.[0]?.message?.content || 'Mainnet agent system activating.' });
  } catch (error) {
    next(error);
  }
});

app.use(express.static(root, {
  extensions: ['html'],
  index: 'index.html'
}));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: error.message });
});

const host = process.env.HOST || '127.0.0.1';

app.listen(config.port, host, () => {
  console.log(`WAGENT mainnet server listening on http://${host}:${config.port}`);
});
