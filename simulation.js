/* ═══════════════════════════════════════
   $WAGENT — simulation.js
   All 3D engines + live simulation
═══════════════════════════════════════ */

// ── CURSOR (desktop) ──────────────────
const cursor = document.getElementById('cursor');
const cursorRing = document.getElementById('cursor-ring');
if (cursor && cursorRing) {
  let mx=0,my=0,rx=0,ry=0;
  document.addEventListener('mousemove', e => {
    mx=e.clientX; my=e.clientY;
    cursor.style.left=mx+'px'; cursor.style.top=my+'px';
  });
  (function ringLoop(){
    rx+=(mx-rx)*.1; ry+=(my-ry)*.1;
    cursorRing.style.left=rx+'px'; cursorRing.style.top=ry+'px';
    requestAnimationFrame(ringLoop);
  })();
}

// ── MOBILE NAV ────────────────────────
const burger = document.getElementById('navBurger');
const mobileMenu = document.getElementById('mobileMenu');
if(burger && mobileMenu){
  burger.addEventListener('click', ()=>{
    burger.classList.toggle('open');
    mobileMenu.classList.toggle('open');
  });
  mobileMenu.querySelectorAll('a').forEach(a=>{
    a.addEventListener('click', ()=>{
      burger.classList.remove('open');
      mobileMenu.classList.remove('open');
    });
  });
}

// ── SCROLL REVEAL ─────────────────────
const revealObserver = new IntersectionObserver(entries=>{
  entries.forEach(e=>{ if(e.isIntersecting) e.target.classList.add('visible'); });
}, {threshold:.08});
document.querySelectorAll('.reveal').forEach(el=>revealObserver.observe(el));

// ── HERO THREE.JS ─────────────────────
(function heroScene(){
  const canvas = document.getElementById('heroCanvas');
  if(!canvas || typeof THREE === 'undefined') return;

  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60,window.innerWidth/window.innerHeight,.1,1000);
  camera.position.set(0,0,26);

  function resize(){
    renderer.setSize(window.innerWidth,window.innerHeight);
    camera.aspect=window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize',resize);

  const nodeData = [
    {pos:[0,6,0],   color:0x8A63D2, size:1.0},
    {pos:[-7,2,2],  color:0x1DA1F2, size:0.75},
    {pos:[0,0,0],   color:0x0052FF, size:1.4},
    {pos:[6,-2,-1], color:0x00E5FF, size:0.95},
    {pos:[3,-6,2],  color:0xFF007A, size:0.85},
    {pos:[-5,-5,-2],color:0xFF2D55, size:0.65},
    {pos:[-6,0,3],  color:0xFFB800, size:0.8},
    {pos:[7,4,-2],  color:0x00FF88, size:0.7},
  ];

  const nodeGroup = new THREE.Group();
  scene.add(nodeGroup);
  const nodeMeshes = nodeData.map(nd=>{
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(nd.size,28,28),
      new THREE.MeshBasicMaterial({color:nd.color,transparent:true,opacity:.9})
    );
    m.position.set(...nd.pos);
    nodeGroup.add(m);

    // ring
    const rg = new THREE.Mesh(
      new THREE.RingGeometry(nd.size+.2,nd.size+.45,32),
      new THREE.MeshBasicMaterial({color:nd.color,transparent:true,opacity:.2,side:THREE.DoubleSide})
    );
    rg.position.set(...nd.pos);
    rg.rotation.x = Math.random()*Math.PI;
    nodeGroup.add(rg);
    return m;
  });

  const edges = [[0,2],[1,2],[2,3],[3,4],[3,5],[2,6],[0,3],[7,2],[1,3]];
  const edgeMats = edges.map(([a,b])=>{
    const mat = new THREE.LineBasicMaterial({color:0x0052FF,transparent:true,opacity:.16});
    const pts=[new THREE.Vector3(...nodeData[a].pos),new THREE.Vector3(...nodeData[b].pos)];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat);
    nodeGroup.add(line);
    return mat;
  });

  // particles
  const pBuf = new Float32Array(200*3);
  for(let i=0;i<200;i++){
    pBuf[i*3]=(Math.random()-.5)*60;
    pBuf[i*3+1]=(Math.random()-.5)*40;
    pBuf[i*3+2]=(Math.random()-.5)*28;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position',new THREE.BufferAttribute(pBuf,3));
  const particles = new THREE.Points(pGeo,new THREE.PointsMaterial({color:0x0052FF,size:.12,transparent:true,opacity:.45}));
  scene.add(particles);

  // data packets
  const packets=[];
  function spawnPkt(){
    const ei=Math.floor(Math.random()*edges.length);
    const m=new THREE.Mesh(
      new THREE.SphereGeometry(.16,8,8),
      new THREE.MeshBasicMaterial({color:0x00E5FF,transparent:true,opacity:.9})
    );
    nodeGroup.add(m);
    packets.push({m,ei,t:0,spd:.007+Math.random()*.006});
  }
  setInterval(spawnPkt,350);

  let mouseX=0,mouseY=0;
  document.addEventListener('mousemove',e=>{
    mouseX=(e.clientX/window.innerWidth-.5)*2;
    mouseY=-(e.clientY/window.innerHeight-.5)*2;
  });
  // touch
  document.addEventListener('touchmove',e=>{
    const t=e.touches[0];
    mouseX=(t.clientX/window.innerWidth-.5)*2;
    mouseY=-(t.clientY/window.innerHeight-.5)*2;
  },{passive:true});

  let T=0;
  (function animate(){
    requestAnimationFrame(animate);
    T+=.004;
    nodeGroup.rotation.y=T*.12+mouseX*.25;
    nodeGroup.rotation.x=mouseY*.12;
    particles.rotation.y=T*.025;
    nodeMeshes.forEach((m,i)=>{const s=1+Math.sin(T*1.6+i)*.055;m.scale.set(s,s,s);});
    for(let i=packets.length-1;i>=0;i--){
      const p=packets[i]; p.t+=p.spd;
      if(p.t>=1){nodeGroup.remove(p.m);packets.splice(i,1);continue;}
      const a=nodeMeshes[edges[p.ei][0]].position;
      const b=nodeMeshes[edges[p.ei][1]].position;
      p.m.position.lerpVectors(a,b,p.t);
    }
    edgeMats.forEach((m,i)=>{m.opacity=.1+Math.sin(T+i*.9)*.07;});
    renderer.render(scene,camera);
  })();
})();

// ── CONCEPT THREE.JS ──────────────────
(function conceptScene(){
  const canvas=document.getElementById('conceptCanvas');
  if(!canvas || typeof THREE==='undefined') return;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(55,1,.1,200);
  camera.position.set(0,0,18);

  function resize(){
    const w=canvas.parentElement.clientWidth;
    const h=canvas.parentElement.clientHeight;
    renderer.setSize(w,h);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize',resize);

  // core wireframe
  const core=new THREE.Mesh(
    new THREE.SphereGeometry(2.2,28,28),
    new THREE.MeshBasicMaterial({color:0x0052FF,wireframe:true,transparent:true,opacity:.3})
  );
  scene.add(core);
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(1.8,24,24),
    new THREE.MeshBasicMaterial({color:0x040c14,transparent:true,opacity:.95})
  ));

  // rings
  const ringDefs=[
    {r:4.5,thick:.06,color:0x0052FF,spd:.5,tilt:.4},
    {r:6,  thick:.04,color:0x00E5FF,spd:-.35,tilt:1.1},
    {r:7.5,thick:.03,color:0x00FF88,spd:.2,tilt:2.2},
  ];
  const ringMeshes=ringDefs.map(d=>{
    const m=new THREE.Mesh(
      new THREE.TorusGeometry(d.r,d.thick,8,80),
      new THREE.MeshBasicMaterial({color:d.color,transparent:true,opacity:.5})
    );
    m.rotation.x=d.tilt; scene.add(m); return{m,...d};
  });

  // orbit nodes
  const orbitDefs=[
    {o:4.5,ph:0,  c:0x8A63D2},{o:4.5,ph:2.1,c:0x0052FF},{o:4.5,ph:4.2,c:0x00E5FF},
    {o:6,  ph:.7, c:0xFF007A},{o:6,  ph:2.8,c:0xFF2D55}, {o:7.5,ph:1.4,c:0x00FF88},
  ];
  const orbitMeshes=orbitDefs.map(d=>{
    const m=new THREE.Mesh(
      new THREE.SphereGeometry(.28,16,16),
      new THREE.MeshBasicMaterial({color:d.c})
    );
    scene.add(m); return{m,...d};
  });

  // particles
  const pb=new Float32Array(120*3);
  for(let i=0;i<120;i++){pb[i*3]=(Math.random()-.5)*30;pb[i*3+1]=(Math.random()-.5)*30;pb[i*3+2]=(Math.random()-.5)*20;}
  const pGeo=new THREE.BufferGeometry();
  pGeo.setAttribute('position',new THREE.BufferAttribute(pb,3));
  scene.add(new THREE.Points(pGeo,new THREE.PointsMaterial({color:0x0052FF,size:.1,transparent:true,opacity:.4})));

  let T=0;
  (function animate(){
    requestAnimationFrame(animate);
    T+=.006;
    core.rotation.y=T*.4; core.rotation.x=T*.2;
    ringMeshes.forEach(r=>{r.m.rotation.z+=r.spd*.01;});
    orbitMeshes.forEach(o=>{
      const a=T*.5+o.ph;
      o.m.position.set(Math.cos(a)*o.o, Math.sin(a)*o.o*.38, Math.sin(a)*o.o*.6);
    });
    renderer.render(scene,camera);
  })();
})();

// ── TOKENOMICS CHART ─────────────────
(function tokChart(){
  const canvas=document.getElementById('tokChart');
  if(!canvas) return;
  const ctx=canvas.getContext('2d');
  let hover=-1;
  const slices=[
    {pct:.8, color:'#0052FF'},
    {pct:.1, color:'#00E5FF'},
    {pct:.05,color:'#00FF88'},
    {pct:.05,color:'#FF6B35'},
  ];
  function draw(){
    const W=canvas.parentElement.clientWidth;
    const H=canvas.parentElement.clientHeight;
    canvas.width=W; canvas.height=H;
    const cx=W/2,cy=H/2,R=Math.min(W,H)*.38,ri=R*.58;
    let a=-Math.PI/2;
    slices.forEach((s,i)=>{
      const sw=s.pct*Math.PI*2;
      const offset=hover===i?6:0;
      const ma=a+sw/2;
      ctx.save();
      ctx.translate(Math.cos(ma)*offset, Math.sin(ma)*offset);
      ctx.beginPath();ctx.moveTo(cx,cy);
      ctx.arc(cx,cy,R,a,a+sw);
      ctx.closePath();
      ctx.fillStyle=s.color; ctx.fill();
      // gap
      ctx.beginPath();ctx.moveTo(cx,cy);
      ctx.arc(cx,cy,R,a+sw-.006,a+sw+.006);
      ctx.closePath();ctx.fillStyle='#020508';ctx.fill();
      ctx.restore();
      a+=sw;
    });
    // hole
    ctx.beginPath();ctx.arc(cx,cy,ri,0,Math.PI*2);
    ctx.fillStyle='#020508';ctx.fill();
    // center text
    ctx.fillStyle='#EDF4FF';
    ctx.font='bold 26px Orbitron,sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('200B',cx,cy-11);
    ctx.font='9px "Share Tech Mono",monospace';
    ctx.fillStyle='rgba(237,244,255,.4)';
    ctx.fillText('TOTAL SUPPLY',cx,cy+13);
    // glow ring
    ctx.beginPath();ctx.arc(cx,cy,ri+2,0,Math.PI*2);
    ctx.strokeStyle='rgba(0,82,255,.18)';ctx.lineWidth=5;ctx.stroke();
  }
  draw();
  window.addEventListener('resize',draw);
})();

// ── CC FLOW CANVAS ───────────────────
const ccCanvas=document.getElementById('ccFlow');
let ccCtx, ccParticles=[], ccActiveEdge=-1;
if(ccCanvas){
  ccCtx=ccCanvas.getContext('2d');
}
const ccNodes=[
  {label:'FARCASTER',x:.09,y:.28,c:'#8A63D2'},
  {label:'X/CHAIN',  x:.09,y:.72,c:'#1DA1F2'},
  {label:'BASE',     x:.34,y:.5, c:'#0052FF'},
  {label:'WALLET\nx402',x:.60,y:.5,c:'#00E5FF'},
  {label:'UNISWAP',  x:.84,y:.28,c:'#FF007A'},
  {label:'0xDEAD',   x:.84,y:.72,c:'#FF2D55'},
];
const ccEdges=[
  {f:0,t:2,c:'#8A63D2'},{f:1,t:2,c:'#1DA1F2'},
  {f:2,t:3,c:'#0052FF'},{f:3,t:4,c:'#FF007A'},
  {f:3,t:5,c:'#FF2D55'},{f:3,t:0,c:'#00E5FF'},
];

function ccResize(){
  if(!ccCanvas) return;
  ccCanvas.width=ccCanvas.parentElement.clientWidth;
  ccCanvas.height=ccCanvas.parentElement.clientHeight-38;
}
ccResize();
window.addEventListener('resize',ccResize);

function ccDraw(){
  if(!ccCtx||!ccCanvas.width) return;
  const W=ccCanvas.width, H=ccCanvas.height;
  ccCtx.clearRect(0,0,W,H);
  function np(i){return{x:ccNodes[i].x*W,y:ccNodes[i].y*H};}
  ccEdges.forEach((e,i)=>{
    const a=np(e.f),b=np(e.t);
    ccCtx.beginPath();ccCtx.moveTo(a.x,a.y);ccCtx.lineTo(b.x,b.y);
    ccCtx.strokeStyle=i===ccActiveEdge?e.c:'rgba(0,82,255,.1)';
    ccCtx.lineWidth=i===ccActiveEdge?1.5:1;
    ccCtx.setLineDash(i===ccActiveEdge?[]:[4,7]);
    ccCtx.stroke(); ccCtx.setLineDash([]);
  });
  ccParticles=ccParticles.filter(p=>p.t<1);
  ccParticles.forEach(p=>{
    p.t+=p.spd;
    const a=np(ccEdges[p.ei].f),b=np(ccEdges[p.ei].t);
    const x=a.x+(b.x-a.x)*p.t, y=a.y+(b.y-a.y)*p.t;
    ccCtx.beginPath();ccCtx.arc(x,y,3,0,Math.PI*2);
    ccCtx.fillStyle=ccEdges[p.ei].c;
    ccCtx.shadowColor=ccEdges[p.ei].c;ccCtx.shadowBlur=10;
    ccCtx.fill();ccCtx.shadowBlur=0;
  });
  ccNodes.forEach((n,i)=>{
    const p=np(i);
    ccCtx.beginPath();ccCtx.arc(p.x,p.y,15,0,Math.PI*2);
    ccCtx.fillStyle='rgba(2,5,8,.96)';ccCtx.strokeStyle=n.c;ccCtx.lineWidth=1.5;
    ccCtx.fill();ccCtx.stroke();
    ccCtx.beginPath();ccCtx.arc(p.x,p.y,15,0,Math.PI*2);
    ccCtx.strokeStyle=n.c+'35';ccCtx.lineWidth=7;ccCtx.stroke();
    ccCtx.fillStyle=n.c;
    ccCtx.font='bold 6px "Share Tech Mono"';
    ccCtx.textAlign='center';ccCtx.textBaseline='middle';
    n.label.split('\n').forEach((l,li,arr)=>{
      ccCtx.fillText(l,p.x,p.y+(li-(arr.length-1)/2)*8);
    });
  });
  requestAnimationFrame(ccDraw);
}
ccDraw();

function spawnCCPkt(ei){
  ccParticles.push({ei,t:0,spd:.012+Math.random()*.008});
  ccActiveEdge=ei;
  setTimeout(()=>{ccActiveEdge=-1;},2200);
}

// ── SIMULATION ENGINE ─────────────────
let totalTx=0, sBurn=0, sTip=0, sDrop=0, sBuy=0;
let txCounts=[0,0,0,0], trigCounts=[0,0,0,0,0,0];
let wWagent=0, wEth=0, blockN=0;

const simEvents=[
  {aid:0,an:'TREASURY-01',ic:'🏦',
   trigger:'Volume spike +200% on Uniswap',cond:'volumeSpike > 200% → BUY',
   action:'Swap 0.05 ETH → $WAGENT',txd:'BUYBACK: 0.05 ETH → 12,500 $WAGENT',
   tri:3,dlc:'dl-t',stat:'buy',edges:[2,3]},
  {aid:0,an:'TREASURY-01',ic:'🏦',
   trigger:'Friday 00:00 UTC — weekly timer',cond:'isFriday=true → SELECT top 5',
   action:'Transfer 1,000 $WAGENT × 5',txd:'WEEKLY TIP: 5,000 $WAGENT sent',
   tri:0,dlc:'dl-tip',stat:'tip',edges:[2,3,0]},
  {aid:1,an:'TIPPER-02',ic:'💬',
   trigger:'Farcaster /base: "agentkit" keyword',cond:'keyword match → tip 1,000',
   action:'Transfer 1,000 $WAGENT to poster',txd:'TIP: 1,000 $WAGENT → AgentKit mention',
   tri:0,dlc:'dl-tip',stat:'tip',edges:[0,2,3]},
  {aid:1,an:'TIPPER-02',ic:'💬',
   trigger:'"$WAGENT" mentioned on X/Farcaster',cond:'mention match → tip 500',
   action:'Transfer 500 $WAGENT to mentioner',txd:'MENTION TIP: 500 $WAGENT sent',
   tri:5,dlc:'dl-tip',stat:'tip',edges:[1,2,3]},
  {aid:1,an:'TIPPER-02',ic:'💬',
   trigger:'New first-time Base deployer',cond:'firstDeploy=true → welcome',
   action:'500 $WAGENT + Farcaster reply',txd:'WELCOME TIP: 500 $WAGENT → deployer',
   tri:1,dlc:'dl-tip',stat:'tip',edges:[0,2,3]},
  {aid:2,an:'BURNER-03',ic:'🔥',
   trigger:'Volume crossed 1M $WAGENT',cond:'milestone → burn 0.1%',
   action:'Send 1,000,000 $WAGENT → 0xDEAD',txd:'BURN: 1,000,000 $WAGENT → 0xDEAD ♻️',
   tri:2,dlc:'dl-b',stat:'burn',edges:[2,3,5]},
  {aid:2,an:'BURNER-03',ic:'🔥',
   trigger:'Holder milestone: 1,000 holders',cond:'holderMilestone → celebBurn',
   action:'Burn 500,000 $WAGENT + announce',txd:'MILESTONE BURN: 500,000 $WAGENT',
   tri:2,dlc:'dl-b',stat:'burn',edges:[2,3,5]},
  {aid:3,an:'DROPPER-04',ic:'🪂',
   trigger:'New ERC-20 deployed on Base',cond:'newDeploy=true → airdrop',
   action:'Transfer 100 $WAGENT to deployer',txd:'AIRDROP: 100 $WAGENT → new Base project',
   tri:4,dlc:'dl-d',stat:'drop',edges:[1,2,3]},
  {aid:3,an:'DROPPER-04',ic:'🪂',
   trigger:'AgentKit GitHub: new star',cond:'onchainStar=true → reward',
   action:'Airdrop 50 $WAGENT to stargazer',txd:'AIRDROP: 50 $WAGENT → AgentKit star',
   tri:1,dlc:'dl-d',stat:'drop',edges:[2,3]},
];

function rh(){return '0x'+Math.random().toString(16).slice(2,8)+'...'+Math.random().toString(16).slice(2,6);}
function nt(){return new Date().toTimeString().slice(0,8);}

function fireEvent(ev){
  totalTx++; txCounts[ev.aid]++; trigCounts[ev.tri]++;

  // trigger flash
  const tr=document.getElementById('trig'+ev.tri);
  if(tr){tr.classList.add('tf');setTimeout(()=>tr.classList.remove('tf'),1600);}
  const tc=document.getElementById('tc2_'+ev.tri);
  if(tc) tc.textContent=trigCounts[ev.tri];

  // brain panel
  const bLbl=document.getElementById('brainLbl');
  if(bLbl) bLbl.textContent=ev.an;
  ['bstep0','bstep1','bstep2','bstep3'].forEach(s=>{
    const el=document.getElementById(s);if(el) el.classList.remove('sf');
  });
  const vals=[ev.trigger,ev.cond,ev.action,ev.txd];
  ['bstep0','bstep1','bstep2','bstep3'].forEach((s,i)=>{
    setTimeout(()=>{
      const el=document.getElementById(s);
      if(!el) return;
      el.classList.add('sf');
      const vEl=document.getElementById('bval'+i);
      if(vEl) vEl.textContent=vals[i].slice(0,36)+(vals[i].length>36?'…':'');
    },i*380);
  });
  setTimeout(()=>{
    ['bstep0','bstep1','bstep2','bstep3'].forEach(s=>{
      const el=document.getElementById(s);if(el) el.classList.remove('sf');
    });
  },2100);

  // feed
  const feed=document.getElementById('feedList');
  if(feed){
    const init=feed.querySelector('div[style]');if(init) feed.removeChild(init);
    const item=document.createElement('div');
    item.innerHTML=`
      <span class="fi-t">${nt()}</span>
      <span class="fi-ic">${ev.ic}</span>
      <span class="fi-ag">${ev.an}</span>
      <div class="fi-ds" style="grid-column:1/4;padding:2px 0 0 0;">${ev.txd}</div>
      <span class="fi-hs" style="grid-column:1/4;padding-bottom:3px;"><a href="#">${rh()}</a> · BASE MAINNET</span>
    `;
    item.className='feed-item';
    item.style.gridTemplateColumns='52px 22px 1fr';
    item.style.display='grid';
    if(feed.children.length>=25) feed.removeChild(feed.lastChild);
    feed.insertBefore(item,feed.firstChild);
  }

  // decision log
  const dlog=document.getElementById('dlogList');
  if(dlog){
    const initD=dlog.querySelector('div[style]');if(initD) dlog.removeChild(initD);
    const dlItem=document.createElement('div');
    dlItem.className=`dlog-i ${ev.dlc}`;
    dlItem.textContent=`[${nt()}] ${ev.an}: ${ev.txd}`;
    if(dlog.children.length>=18) dlog.removeChild(dlog.lastChild);
    dlog.insertBefore(dlItem,dlog.firstChild);
  }

  // canvas packets
  ev.edges.forEach((ei,i)=>setTimeout(()=>spawnCCPkt(ei),i*550));

  // stats
  if(ev.stat==='burn') sBurn++;
  if(ev.stat==='tip')  sTip++;
  if(ev.stat==='drop') sDrop++;
  if(ev.stat==='buy')  sBuy++;

  ['sTot','sBurn','sTip','sDrop','sBuy'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.textContent={sTot:totalTx,sBurn,sTip,sDrop,sBuy}[id];
  });
  const txBadge=document.getElementById('txCountBadge');
  if(txBadge) txBadge.textContent=totalTx+' TXs';

  // agent cards + section counters
  for(let i=0;i<4;i++){
    const ctc=document.getElementById('ctc'+i);
    const cab=document.getElementById('cab'+i);
    const atx=document.getElementById('atx'+i);
    if(ctc) ctc.textContent=txCounts[i]+' TXs';
    if(cab) cab.style.width=Math.min(100,txCounts[i]*11)+'%';
    if(atx) atx.textContent=txCounts[i];
  }

  // wallet
  if(ev.stat==='tip'||ev.stat==='drop') wWagent=Math.max(0,wWagent-1000);
  if(ev.stat==='burn') wWagent=Math.max(0,wWagent-500000);
  if(ev.stat==='buy'){wWagent+=12500;wEth=Math.max(0,wEth-.05);}
  wEth=Math.max(0,wEth-.0001);
  const wW=document.getElementById('wWagent');
  const wE=document.getElementById('wEth');
  const wbW=document.getElementById('wbW');
  const wbE=document.getElementById('wbE');
  if(wW) wW.textContent=wWagent.toLocaleString();
  if(wE) wE.textContent=wEth.toFixed(4);
  if(wbW) wbW.style.width=Math.min(100,(wWagent/50000000)*100)+'%';
  if(wbE) wbE.style.width=Math.min(100,wEth*100)+'%';

  blockN+=Math.floor(Math.random()*3)+1;
  const bn=document.getElementById('blockNum');
  if(bn) bn.textContent=blockN.toLocaleString();
}

function scheduleNext(){
  loadPublicConfig();
  loadAgentFeed();
  setInterval(loadPublicConfig, 60000);
  setInterval(loadAgentFeed, 15000);
}
setTimeout(scheduleNext, 800);

function fmtAddr(addr){
  if(!addr) return 'wallet';
  return addr.slice(0,6)+'...'+addr.slice(-4);
}

function fmtTx(hash){
  if(!hash) return 'pending';
  return hash.slice(0,10)+'...'+hash.slice(-6);
}

function escInline(value){
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[ch]));
}

function actionClass(action){
  const a=(action||'').toLowerCase();
  if(a.includes('burn')) return 'dl-b';
  if(a.includes('drop')) return 'dl-d';
  if(a.includes('tip')) return 'dl-tip';
  if(a.includes('buyback')) return 'dl-t';
  return '';
}

function fmtClock(timestamp){
  const date = new Date(timestamp);
  if(Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function trimLogText(value, max = 64){
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if(text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 3))}...`;
}

window.WAGENT_PUBLIC_CONFIG = window.WAGENT_PUBLIC_CONFIG || {
  project: 'WAGENT',
  token: {
    symbol: 'WAGENT',
    chain: 'base',
    chainId: 8453,
    totalSupply: '200000000000',
    totalSupplyLabel: '200B',
    caStatus: 'pending',
    tokenAddress: '',
    pairAddress: '',
    dexScreenerPairRef: '',
    dexScreenerUrl: ''
  },
  security: {
    simulationMode: true,
    globalDryRun: true,
    globalPaused: true,
    transfersEnabled: false
  },
  agents: {}
};

function applyPublicConfig(publicConfig){
  if(!publicConfig) return;
  window.WAGENT_PUBLIC_CONFIG = publicConfig;
  const token = publicConfig.token || {};
  const security = publicConfig.security || {};
  const caEl = document.getElementById('contractAddress');
  const hasTokenAddress = !!(token.tokenAddress && /^0x[a-fA-F0-9]{40}$/.test(token.tokenAddress));
  if(caEl) caEl.textContent = hasTokenAddress ? token.tokenAddress : 'CA PENDING · LAUNCHING SOON';
  document.querySelectorAll('[data-ca-status]').forEach(el => {
    el.textContent = hasTokenAddress && token.caStatus === 'active' ? 'CA Active' : 'CA Pending';
  });
  document.querySelectorAll('[data-agent-execution]').forEach(el => {
    el.textContent = security.transfersEnabled ? 'Live Execution' : 'Dry Run';
  });
}

async function loadPublicConfig(){
  try{
    const res=await fetch(`${window.WAGENT_API_BASE || ''}/api/public-config`,{cache:'no-store'});
    if(!res.ok) throw new Error('public config unavailable');
    applyPublicConfig(await res.json());
  }catch(err){
    applyPublicConfig(window.WAGENT_PUBLIC_CONFIG);
  }
}

function applyFeedStats(logs, summary){
  totalTx=summary?.total ?? logs.length;
  sBurn=summary?.burns ?? logs.filter(l=>(l.action||'').toLowerCase().includes('burn')).length;
  sTip=summary?.tips ?? logs.filter(l=>(l.action||'').toLowerCase().includes('tip')).length;
  sDrop=summary?.drops ?? logs.filter(l=>(l.action||'').toLowerCase().includes('drop')).length;
  sBuy=summary?.buybacks ?? logs.filter(l=>(l.action||'').toLowerCase().includes('buyback')).length;
  txCounts=[0,0,0,0];
  const agentIndex={'TREASURY-01':0,'TIPPER-02':1,'BURNER-03':2,'DROPPER-04':3};
  if(summary?.agents){
    txCounts=[
      summary.agents['TREASURY-01'] || 0,
      summary.agents['TIPPER-02'] || 0,
      summary.agents['BURNER-03'] || 0,
      summary.agents['DROPPER-04'] || 0
    ];
  }else{
    logs.forEach(l=>{ if(agentIndex[l.agent] !== undefined) txCounts[agentIndex[l.agent]]++; });
  }

  ['sTot','sBurn','sTip','sDrop','sBuy'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.textContent={sTot:totalTx,sBurn,sTip,sDrop,sBuy}[id];
  });
  const txBadge=document.getElementById('txCountBadge');
  if(txBadge) txBadge.textContent=totalTx+' TXs';
  for(let i=0;i<4;i++){
    const ctc=document.getElementById('ctc'+i);
    const cab=document.getElementById('cab'+i);
    const atx=document.getElementById('atx'+i);
    if(ctc) ctc.textContent=txCounts[i]+' TXs';
    if(cab) cab.style.width=Math.min(100,txCounts[i]*11)+'%';
    if(atx) atx.textContent=txCounts[i];
  }
}

async function loadAgentFeed(){
  const feed=document.getElementById('feedList');
  const dlog=document.getElementById('dlogList');
  try{
    const res=await fetch(`${window.WAGENT_API_BASE || ''}/api/agent-feed`,{cache:'no-store'});
    if(!res.ok) throw new Error('feed unavailable');
    const data=await res.json();
    const logs=(data.logs||[]).filter(l=>l && l.txHash && l.status === 'success');
    applyFeedStats(logs, data.summary);
    if(feed){
      feed.innerHTML=logs.length ? logs.slice(0,25).map(l=>`
        <div class="feed-item" style="display:grid;">
          <span class="fi-t">${fmtClock(l.timestamp)}</span>
          <span class="fi-ic">${(l.action||'').toLowerCase().includes('burn')?'🔥':(l.action||'').toLowerCase().includes('drop')?'🪂':(l.action||'').toLowerCase().includes('tip')?'💬':'🏦'}</span>
          <span class="fi-ag">${escInline(l.agent||'AGENT')}</span>
          <div class="fi-ds" style="grid-column:1/-1;padding:2px 0 0 0;">${escInline(l.action||'ACTION')}: ${escInline(l.amount||'0')} WAGENT → ${escInline(fmtAddr(l.wallet))}</div>
          <span class="fi-hs" style="grid-column:1/-1;padding-bottom:3px;"><a href="https://basescan.org/tx/${l.txHash}" target="_blank" rel="noopener">${fmtTx(l.txHash)}</a> · BASE MAINNET</span>
        </div>`).join('') : `<div style="text-align:center;padding:16px;color:var(--muted2);font-family:'Share Tech Mono',monospace;font-size:10px;letter-spacing:2px;">MAINNET AGENT SYSTEM ACTIVATING · WAITING FOR CONFIRMED LOGS</div>`;
    }
    if(dlog){
      dlog.innerHTML=logs.length ? logs.slice(0,18).map(l=>{
        const agent=trimLogText(String(l.agent||'AGENT').replace(/[^\w-]/g,''), 12);
        const action=String(l.action||'TX').replace(/_/g,' ').toLowerCase();
        const amount=l.amount ? `${l.amount} WAGENT` : 'confirmed';
        const msg=trimLogText(`${action} ${amount}`, 34);
        return `<div class="dlog-i ${actionClass(l.action)}"><span class="dl-time">[${fmtClock(l.timestamp)}]</span><span class="dl-agent">${escInline(agent)}</span><span class="dl-msg">${escInline(msg)}</span></div>`;
      }).join('') : `<div style="color:var(--muted2);font-family:'Share Tech Mono',monospace;font-size:9px;padding:4px;">No confirmed agent transactions logged yet.</div>`;
    }
  }catch(err){
    if(feed) feed.innerHTML=`<div style="text-align:center;padding:16px;color:var(--muted2);font-family:'Share Tech Mono',monospace;font-size:10px;letter-spacing:2px;">AGENT FEED API OFFLINE · MAINNET AGENT SYSTEM ACTIVATING</div>`;
  }
}

window.copyContractAddress=function(){
  const ca=window.WAGENT_PUBLIC_CONFIG?.token?.tokenAddress || '';
  const btn=document.querySelector('.copy-ca-btn');
  const isValid=/^0x[a-fA-F0-9]{40}$/.test(ca);
  if(!isValid){
    if(btn){ const old=btn.textContent; btn.textContent='CA Pending'; setTimeout(()=>btn.textContent=old,1200); }
    return;
  }
  navigator.clipboard?.writeText(ca);
  if(btn){ const old=btn.textContent; btn.textContent='Copied'; setTimeout(()=>btn.textContent=old,1200); }
};

// Gas flicker
setInterval(()=>{
  const g=document.getElementById('gasPrice');
  if(g) g.textContent=(0.0007+Math.random()*.0005).toFixed(4)+' GWEI';
},4500);

// ── AGENT MODAL ───────────────────────
const agentData=[
  {
    title:'🏦 TREASURY-01',sub:'COMMUNITY FUND MANAGER · AUTO-BUYBACK',
    color:'#00E5FF',
    what:'Controls a 3.5B WAGENT allocation for ecosystem incentives, contests, integrations, raids, and emergency support. Treasury actions use stricter approval rules, daily caps, and can remain in manual proposal mode.',
    rules:['Allocation: 1.75B WAGENT · 17.5% of agent wallet · 1.75% of supply','Large treasury transfers require manual approval or multisig-ready config','Never executes if CA, signer, RPC, caps, or pause checks fail','All proposals, blocks, failures, and successes are logged'],
    code:`<span class="kw">const</span> guard = <span class="kw">await</span> evaluateTransferGuard({ agent:<span class="str">"TREASURY-01"</span>, amount, to });<br><span class="kw">if</span>(!guard.ok){ <span class="kw">return</span> logBlocked(guard.reason); }<br><br><span class="kw">if</span>(requiresApproval(amount)){<br>&nbsp;&nbsp;<span class="kw">return</span> treasury.createProposal({ amount, reason });<br>}<br><br><span class="kw">await</span> executeTransfer({ agent:<span class="str">"TREASURY-01"</span>, to, amount, reason });`
  },
  {
    title:'💬 TIPPER-02',sub:'FARCASTER WATCHER · REWARD ENGINE',
    color:'#00FF88',
    what:'Runs the social reward engine for useful attention across X and Farcaster. TIPPER-02 has a 10B allocation and a 25M daily emission cap, with duplicate, wallet, social-account, and spam controls.',
    rules:['Basic valid post → 100K WAGENT','Good post / meme / real comment → 250K WAGENT','Strong post → 500K WAGENT · Quality thread → 1M WAGENT','Max 3 claims per wallet/day and 3 claims per social account/day'],
    code:`<span class="kw">const</span> reward = classifyPost(post);<br><span class="kw">const</span> abuse = <span class="kw">await</span> checkTipperAbuseLimits({ wallet, socialAccount, text, amount:reward });<br><span class="kw">if</span>(!abuse.ok){ <span class="kw">return</span> logBlocked(abuse.reason); }<br><br><span class="kw">await</span> executeTransfer({ agent:<span class="str">"TIPPER-02"</span>, to:wallet, amount:reward, reason:<span class="str">"social reward"</span> });`
  },
  {
    title:'🔥 BURNER-03',sub:'DEFLATION ENGINE · SUPPLY DESTROYER',
    color:'#FF2D55',
    what:'Uses a 1B WAGENT burn allocation for verified milestone burn events. It does not burn automatically from untrusted data and stores executed milestones to prevent duplicate burns.',
    rules:['500 holders → 25M WAGENT · 1,000 holders → 50M WAGENT','2,500 holders → 75M WAGENT · 5,000 holders → 100M WAGENT','Market-cap milestones require trusted-source verification','High-value burns can require manual confirmation'],
    code:`<span class="kw">if</span>(alreadyBurned(milestone)){ <span class="kw">return</span> logBlocked(<span class="str">"duplicate burn milestone"</span>); }<br><span class="kw">if</span>(!trustedSources.verify(milestone)){ <span class="kw">return</span> logBlocked(<span class="str">"untrusted milestone"</span>); }<br><br><span class="kw">await</span> executeTransfer({ agent:<span class="str">"BURNER-03"</span>, to:DEAD, amount, reason:milestone });`
  },
  {
    title:'🪂 DROPPER-04',sub:'ECOSYSTEM GROWTH · BUILDER WELCOMER',
    color:'#FF6B35',
    what:'Manages a 2.25B WAGENT airdrop allocation for Base builders, holders, active Base users, and partner campaigns. Drops require eligibility validation, campaign caps, and duplicate wallet protection.',
    rules:['Active Base wallet → 100K to 250K WAGENT','WAGENT holder bonus → 250K to 500K WAGENT','New Base deployer → 500K to 1M WAGENT','Strong builder → 2M to 5M WAGENT'],
    code:`<span class="kw">if</span>(alreadyDropped(wallet,campaign)){ <span class="kw">return</span> logBlocked(<span class="str">"duplicate drop"</span>); }<br><span class="kw">if</span>(!eligible(wallet,campaign)){ <span class="kw">return</span> logBlocked(<span class="str">"not eligible"</span>); }<br><br><span class="kw">await</span> executeTransfer({ agent:<span class="str">"DROPPER-04"</span>, to:wallet, amount, reason:campaign });`
  }
];

window.openAgentModal=function(idx){
  const d=agentData[idx];
  const mc=document.getElementById('modalContent');
  if(!mc) return;
  mc.innerHTML=`
    <div style="font-family:'Orbitron',sans-serif;font-size:clamp(16px,4vw,20px);font-weight:900;color:${d.color};letter-spacing:3px;margin-bottom:6px;padding-right:32px;">${d.title}</div>
    <div style="font-family:'Share Tech Mono',monospace;font-size:9px;letter-spacing:2px;color:var(--muted2);margin-bottom:20px;">${d.sub}</div>
    <div style="font-size:9px;letter-spacing:3px;color:${d.color};font-family:'Share Tech Mono',monospace;margin-bottom:8px;border-bottom:1px solid rgba(0,82,255,.2);padding-bottom:6px;">// WHAT IT DOES</div>
    <p style="font-size:13px;line-height:1.9;color:rgba(237,244,255,.6);margin-bottom:18px;">${d.what}</p>
    <div style="font-size:9px;letter-spacing:3px;color:${d.color};font-family:'Share Tech Mono',monospace;margin-bottom:8px;border-bottom:1px solid rgba(0,82,255,.2);padding-bottom:6px;">// TRIGGER RULES</div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:18px;">
      ${d.rules.map(r=>`<div class="modal-rule" style="--agc:${d.color}">${r}</div>`).join('')}
    </div>
    <div style="font-size:9px;letter-spacing:3px;color:${d.color};font-family:'Share Tech Mono',monospace;margin-bottom:8px;border-bottom:1px solid rgba(0,82,255,.2);padding-bottom:6px;">// SIMPLIFIED CODE (AgentKit)</div>
    <div class="modal-code">${d.code}</div>
  `;
  document.getElementById('agentModal').classList.add('show');
  document.body.style.overflow='hidden';
};

window.closeAgentModal=function(){
  document.getElementById('agentModal').classList.remove('show');
  document.body.style.overflow='';
};

document.getElementById('agentModal')?.addEventListener('click',function(e){
  if(e.target===this) closeAgentModal();
});

window.highlightAgent=function(i){
  document.querySelectorAll('.cc-agent-card').forEach((c,j)=>{
    c.classList.toggle('ac-active',j===i);
  });
};

// ── COUNTDOWN TIMER ───────────────────
// Mainnet status strip is static; no pre-launch countdown runs on the live site.

// ── PRICE STRIP FLICKER ───────────────
(function priceFlicker(){
  async function update(){
    let market=null;
    try{
      const res=await fetch(`${window.WAGENT_API_BASE || ''}/api/market`,{cache:'no-store'});
      if(res.ok) market=await res.json();
    }catch(err){}
    const pEl = document.getElementById('psMcap');
    const cEl = document.getElementById('psChange');
    const vEl = document.getElementById('psVol');
    if(pEl) pEl.textContent = market?.marketCap ? '$'+Number(market.marketCap).toLocaleString() : '$—';
    if(cEl){
      const change = Number(market?.priceChange24h ?? 0);
      const pos = change>=0;
      cEl.textContent = market ? (pos?'+':'')+change.toFixed(2)+'%' : '—';
      cEl.className = 'ps-change '+(pos?'pv-green':'pv-red');
    }
    if(vEl) vEl.textContent = market?.volume24h ? '$'+Number(market.volume24h).toLocaleString() : '$—';
  }
  setInterval(update, 30000);
  update();
})();
