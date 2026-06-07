// ══════════════════════════════════════
//   WAGENT AI CHATBOT — DeepSeek API
// ══════════════════════════════════════

const WAGENT_KNOWLEDGE = `You are WAGENT - an AI agent chatbot for the $WAGENT memecoin project on Base blockchain.

ABOUT $WAGENT:
- $WAGENT (We're All Gonna Be Agents) is an upcoming AI-agent memecoin ecosystem preparing to launch on Base.
- Total supply: 200,000,000,000 (200 Billion) tokens.
- Tax model: 0% buy / 0% sell.
- Network: Base, chain ID 8453.
- Contract address: pending. No official CA is published yet.
- Chart and buy links: pending. Never invent a CA, chart, pair, or buy link.

THE 4 AI AGENTS:
1. TREASURY-01: ecosystem incentives, contests, builder integrations, and emergency support.
2. TIPPER-02: social rewards across X/Farcaster with wallet caps, duplicate checks, and rate limits.
3. BURNER-03: milestone-based burn events after verified launch data.
4. DROPPER-04: targeted Base builder, holder, and ecosystem drops with campaign caps.

AGENT ECONOMY:
- Total supply: 200B WAGENT.
- Agent operation allocation: 10% of supply.
- TIPPER-02: rewards useful attention.
- DROPPER-04: targeted airdrops.
- TREASURY-01: campaigns and integrations.
- BURNER-03: verified milestone burns.

SECURITY:
- Hardened agent architecture with dry-run mode, rate limits, duplicate checks, wallet caps, emergency pause, and transaction logging.
- Private keys never touch the frontend.
- Agents should not execute transfers while CA is pending.

SOCIAL LINKS:
- Twitter/X: https://x.com/WagentHQ
- Telegram: https://t.me/wagent_base
- Farcaster: pending

HOW TO ANSWER LAUNCH QUESTIONS:
- If asked for CA, chart, pair, or where to buy, say official launch details are pending.
- Do not provide old contract addresses.
- Do not give financial advice.
- Keep answers short, cyber/agent themed, clear, and safe.`;
let wcOpen = false;
let wcHistory = [];
let wcTyping = false;

window.toggleWagentChat = function() {
  const win = document.getElementById('wagent-chat-window');
  const btn = document.getElementById('wagent-chat-btn');
  wcOpen = !wcOpen;
  win.classList.toggle('wc-open', wcOpen);
  if (wcOpen) {
    setTimeout(() => document.getElementById('wcInput').focus(), 400);
  }
};

window.sendQuick = function(msg) {
  document.getElementById('wcQuickBtns').style.display = 'none';
  appendUserMsg(msg);
  callDeepSeek(msg);
};

window.sendWagentMsg = function() {
  const inp = document.getElementById('wcInput');
  const msg = inp.value.trim();
  if (!msg || wcTyping) return;
  inp.value = '';
  document.getElementById('wcQuickBtns').style.display = 'none';
  appendUserMsg(msg);
  callDeepSeek(msg);
};

function appendUserMsg(text) {
  const el = document.createElement('div');
  el.className = 'wc-msg wc-msg-user';
  el.innerHTML = `<div class="wc-bubble">${escHtml(text)}</div>`;
  document.getElementById('wcMessages').appendChild(el);
  scrollChat();
}

function appendBotMsg(text) {
  const el = document.createElement('div');
  el.className = 'wc-msg wc-msg-bot';
  el.innerHTML = `<div class="wc-bubble">${formatBotMsg(text)}</div>`;
  document.getElementById('wcMessages').appendChild(el);
  scrollChat();
}

function showTyping() {
  const el = document.createElement('div');
  el.className = 'wc-msg wc-msg-bot';
  el.id = 'wcTypingIndicator';
  el.innerHTML = '<div class="wc-typing"><span></span><span></span><span></span></div>';
  document.getElementById('wcMessages').appendChild(el);
  scrollChat();
}

function hideTyping() {
  const el = document.getElementById('wcTypingIndicator');
  if (el) el.remove();
}

function scrollChat() {
  const msgs = document.getElementById('wcMessages');
  setTimeout(() => msgs.scrollTop = msgs.scrollHeight, 50);
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function formatBotMsg(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>')
    .replace(/•/g, '•');
}

async function callDeepSeek(userMsg) {
  if (wcTyping) return;
  wcTyping = true;
  document.getElementById('wcSendBtn').disabled = true;
  document.getElementById('wcInput').disabled = true;

  showTyping();
  wcHistory.push({ role: 'user', content: userMsg });

  try {
    const res = await fetch(`${window.WAGENT_API_BASE || ''}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: WAGENT_KNOWLEDGE },
          ...wcHistory.slice(-10)
        ]
      })
    });

    const data = await res.json();
    const reply = data?.reply || "I'm having trouble connecting right now. Try asking me again — I'm built on Base, things move fast! 🤖";

    wcHistory.push({ role: 'assistant', content: reply });
    hideTyping();
    appendBotMsg(reply);
  } catch (err) {
    hideTyping();
    appendBotMsg("⚠️ Connection issue. The agents are still running on Base — try again in a moment!");
  }

  wcTyping = false;
  document.getElementById('wcSendBtn').disabled = false;
  document.getElementById('wcInput').disabled = false;
  document.getElementById('wcInput').focus();
}

// Enter key listener
document.getElementById('wcInput')?.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendWagentMsg();
  }
});
