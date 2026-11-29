import * as chain from './chain.js'
import { xLink } from '../shared/links.js'
const $=s=>document.querySelector(s);
const LIVE=true;
const CFG={platformId:null,admin:null,solUsd:150};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hashN=x=>{let q=7;for(const ch of String(x))q=(q*31+ch.charCodeAt(0))%2147483647;return q||7};
let seed=20261128;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const gauss=()=>Math.sqrt(-2*Math.log(rnd()||1e-9))*Math.cos(2*Math.PI*rnd());
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const GRAD=40000,START=4000,SELL=.7597;
const raiseSol=()=>GRAD/(CFG.solUsd||150)/4.162,vB0=()=>raiseSol()/2.162,mcAfter=b=>START*((vB0()+b*.9825)/vB0())**2,shareOf=b=>1.4625*SELL*(b*.9825)/(vB0()+b*.9825)*100;
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const TR=['slowhands','nochase','quietbuyer','lunchbreak','tp_or_bust','onecardaday','deskfrog','mintwatch','dawnbid','paperkite','lowfloat','sundaysol','ivyhodl','kitebird'];
const svgU=x=>'data:image/svg+xml,'+encodeURIComponent(x);
const orb=seed=>{let q=seed||7;const r=()=>(q=q*16807%2147483647)/2147483647;const h=Math.round(r()*360),h2=(h+35+Math.round(r()*70))%360,a=Math.round(r()*360);
  return svgU(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="g" gradientTransform="rotate(${a} .5 .5)"><stop offset="0" stop-color="hsl(${h} 88% 64%)"/><stop offset="1" stop-color="hsl(${h2} 82% 46%)"/></linearGradient><radialGradient id="s" cx=".32" cy=".26" r=".62"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="20" r="20" fill="url(#g)"/><circle cx="20" cy="20" r="20" fill="url(#s)"/></svg>`)};
const PFP=TR.map((_,i)=>orb(i*9301+4927));
const YOU=svgU('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#f4f4f5"/><text x="20" y="25" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#0b0b0c" text-anchor="middle">You</text></svg>');
const avCache=new Map();
const addrAv=a=>{if(!avCache.has(a))avCache.set(a,orb(hashN(a)));return avCache.get(a)};
const avU=i=>typeof i==='string'?(i===chain.address()?YOU:addrAv(i)):(i==null||i<0)?YOU:PFP[i%PFP.length];
const nameOf=i=>typeof i==='string'?(i===chain.address()?'You':i.slice(0,4)+'…'+i.slice(-4)):(i==null||i<0)?'You':TR[i%TR.length];
const DESCS=['A cat that only eats gravel. Community runs the memes, dev holds a sliver.','Burns slowly, like a candle. No roadmap, just a wick.','Breakfast, but make it a coin.','A duck made of pebbles. Do not ask.','Damp, determined, green.','A lamp with opinions.','Soup season, all year.','Slow and sticky, like the trade it wants you to make.','Lives in clouds, climbs everything.','Theories about beans, mostly wrong.','Stirs the pot.','The smallest whale you have ever seen.','Taxes owls. Owls do not pay.','Easy listening for hard markets.','A garnish with ambitions.','Boils over sometimes.','Permanently unimpressed.','Orbits the dog park.'];
const NAMES=[["Gravel Cat","GRVL"],["Moonwick","WICK"],["Sir Toast","TOAST"],["Pebble Duck","PBDK"],["Wet Frog","WETF"],["Lampy","LAMP"],["Gumbo","GUMBO"],["Night Snail","SNAIL"],["Cloud Goat","CGOAT"],["Bean Theory","BEAN"],["Mr Spoon","SPOON"],["Tiny Whale","TWHL"],["Owl Tax","OWLT"],["Soft Rock","SROCK"],["Parsley","PARS"],["Kettle","KTL"],["Glum Bear","GLUM"],["Orbit Pug","OPUG"]];
const DEF={size:.25,tp:60,sl:25,tpOn:false,slOn:true,lock:120,budget:30,maxOpen:3,breakEvery:8};
let S={...DEF},stats={closed:0,wins:0,net:0,best:0};
try{Object.assign(S,JSON.parse(localStorage.getItem('rizz.s')||'{}'));Object.assign(stats,JSON.parse(localStorage.getItem('rizz.st.'+(LIVE?'live':'practice'))||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('rizz.s',JSON.stringify(S));localStorage.setItem('rizz.st.'+(LIVE?'live':'practice'),JSON.stringify(stats))}catch(e){}};
// take-profit became opt-in: apply the new default once to settings saved before the change
if(!S.v2){S.tpOn=false;S.v2=1;save()}
let pinned=null,bal=10,streak=0,swipes=0,checkin=false,filter='all',pseg='open',nid=0,view='trade';
const coins=[],seen=new Set(),pos=[],watch=[],recent=[],swiped=new Map(),counted=new Set();
// the daily card count is the number of different coins swiped, so swiping the same coin again is free
const tally=(mint,dir)=>{if(!mint)return;fetch('/api/swipe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mint,dir})}).then(r=>r.json()).then(j=>{if(j&&j.counted){const c=byId(mint);if(c){c.likes=j.likes;c.passes=j.passes;c.saves=j.saves;renderGrid()}}}).catch(()=>{})};
function mkCoin(o={}){
  const [name,tick]=o.name?[o.name,o.tick]:NAMES[nid%NAMES.length];
  const mc=o.mc||Math.round(4000+rnd()**2*50000);
  const c={id:'c'+(nid++),name,tick,mc,hist:[],holders:o.holders||Math.round(40+rnd()*900),dev:o.dev??+(rnd()*9).toFixed(1),top10:o.top10??Math.round(12+rnd()*40),age:o.age??rnd()*90,vol:.012+rnd()*.03,drift:(rnd()-.45)*.004,hue:Math.round(rnd()*360),img:o.img||null,mine:!!o.mine};
  let m=mc;for(let i=0;i<80;i++){c.hist.unshift(m);m=m/Math.exp(gauss()*c.vol*1.6+c.drift)}
  c.trades=[];for(let i=0;i<9;i++)c.trades.push({i:Math.floor(8+rnd()*70),side:rnd()<.65?'b':'s',sol:+(.05+rnd()**2*1.8).toFixed(2),tr:Math.floor(rnd()*TR.length)});c.trades.sort((a,b)=>a.i-b.i);
  c.desc=o.desc||DESCS[c.id.slice(1)%DESCS.length];c.grad=mc>=GRAD;coins.push(c);return c;
}
if(!LIVE)for(let i=0;i<14;i++)mkCoin();
const chg=c=>(c.mc/c.hist[0]-1)*100;
const curveOf=c=>c.curve!=null?Math.min(100,c.curve):(c.grad?100:Math.min(100,c.mc/GRAD*100));
const fmt$=v=>v>=1e6?'$'+(v/1e6).toFixed(2)+'M':'$'+(v/1e3).toFixed(1)+'K';
const pct=v=>(v>=0?'+':'')+v.toFixed(1)+'%';
const cls=v=>v>=0?'up':'dn';
const sol=v=>(v>=0?'+':'')+v.toFixed(3);
const age=a=>a<60?Math.round(a)+'m':(a/60).toFixed(1)+'h';
const ico=c=>c.img?`<span class="ico"><img src="${esc(c.img)}" alt=""></span>`:`<span class="ico" style="background:hsl(${c.hue} 40% 92%);color:hsl(${c.hue} 45% 30%)">${esc(c.tick.slice(0,2))}</span>`;
function line(c){
  const h=c.hist,mn=Math.min(...h),mx=Math.max(...h),d=mx-mn||1,col=chg(c)>=0?'var(--up)':'var(--dn)';
  const p=h.map((v,i)=>`${(i/(h.length-1)*100).toFixed(2)},${(38-(v-mn)/d*36).toFixed(2)}`).join(' ');
  return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${p}" fill="none" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
const FILTERS=[['all','For you'],['new','New'],['running','Running'],['dips','Dips'],['grad','Migrated']];
function deck(){
  let d=coins.filter(c=>!seen.has(c.id)&&(c.src!=='pump'||c.hot));
  if(filter==='new')d=d.filter(c=>c.age<20).sort((a,b)=>a.age-b.age);
  else if(filter==='running')d=d.filter(c=>chg(c)>25).sort((a,b)=>chg(b)-chg(a));
  else if(filter==='dips')d=d.filter(c=>chg(c)<-15).sort((a,b)=>chg(a)-chg(b));
  else if(filter==='grad')d=d.filter(c=>c.grad);
  else d.sort((a,b)=>(b.mine-a.mine)||((b.holders/(b.dev+b.top10))-(a.holders/(a.dev+a.top10))));
  if(pinned&&!seen.has(pinned)){const c=byId(pinned);if(c)d=[c,...d.filter(x=>x!==c)]}
  return d;
}
let cpage=0,lastTop=null,hovT=null;const sameT=(a,b)=>a===b||!!(a&&b&&a.sig&&a.sig===b.sig);const passes=[];
const UP='#2fd68a',DN='#ff6369';
function ticket(c,k){
  const cu=curveOf(c),g=chg(c);
  return `<article class="tk ${k}" data-id="${c.id}"><div class="bars"><i></i><i></i><i></i></div><div class="pg"></div><div class="feed"></div>
  <div class="cov"><div class="nmrow"><span class="pf"${c.img?'':` style="background:hsl(${c.hue} 55% 34%)"`}>${c.img?`<img src="${esc(c.img)}" alt="" draggable="false">`:esc((c.tick||c.name||'').slice(0,2))}</span><div class="nm"><div class="n1"><h2>${esc(c.name)}</h2><b class="tkr">$${esc(c.tick||'')}</b><span>${age(c.age)}</span></div>
  ${c.mint?`<button class="ca" type="button" data-ca="${esc(c.mint)}" aria-label="Copy contract address"><span>${esc(c.mint.slice(0,6))}…${esc(c.mint.slice(-6))}</span><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="9.5" height="9.5" rx="2.2"/><path d="M13 7V5.7A2.2 2.2 0 0 0 10.8 3.5H5.7A2.2 2.2 0 0 0 3.5 5.7v5.1A2.2 2.2 0 0 0 5.7 13H7"/></svg></button>`:c.mine?`<span class="ca off">Address is set at launch</span>`:''}</div></div>
  <div class="pxrow"><b data-mc="${c.id}">${fmt$(c.mc)}</b><span class="num ${cls(g)}" data-ch="${c.id}">${pct(g)}</span></div>
  <div class="tags2"><span class="lv">${c.mine?'Your launch':c.grad?(c.src==='pump'?'Pump.fun':'Raydium pool'):(c.src==='pump'?'Pump.fun · ':'')+'Curve '+cu.toFixed(0)+'%'}</span><span>Dev ${c.dev}%</span><span>Top 10 ${c.top10}%</span>${c.live?`<span>Vol ${fmt$(c.volUsd||0)}</span>`:`<span>${c.holders} holder${c.holders===1?'':'s'}</span>`}</div></div>
  <i class="glare"></i><span class="stamp b">BUY</span><span class="stamp p">PASS</span><span class="stamp s">SAVED</span></article>`;
}
function chartSVG(c,W,H){
  const h=c.hist,n=h.length,mn=Math.min(...h),mx=Math.max(...h),pd=Math.max((mx-mn)*.18,mx*.04),lo=mn-pd,hi=mx+pd,R=64,T=44,B=Math.min(200,H*.42);
  const X=i=>6+i/(n-1)*(W-R-6),Y=v=>T+(1-(v-lo)/(hi-lo))*(H-T-B),col=chg(c)>=0?UP:DN,id='g'+c.id;
  const pts=h.map((v,i)=>`${X(i).toFixed(1)},${Y(v).toFixed(1)}`),lx=X(n-1),ly=Y(h[n-1]);
  const grid=[0,1,2,3].map(k=>{const y=T+k*(H-T-B)/3;return `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#fff" stroke-opacity=".06"/>`}).join('');
  const placed=[];c._mk=placed;
  const nb=W<300?5:10,bk=new Map();for(const t of c.trades){if(t.i<0||t.i>=n)continue;const k=Math.min(nb-1,Math.floor(t.i/n*nb)),o=bk.get(k);if(!o||t.sol>=o.sol||sameT(t,hovT))bk.set(k,t)}
  const mk=[...bk.values()].sort((a,b)=>a.i-b.i).map(t=>{const r=(t.sol>=1?14:t.sol>=.3?12:10)*(W<300?.62:1),x=Math.max(r+6,Math.min(W-R-r+8,X(t.i))),py=Y(h[t.i]),dir=t.side==='b'?-1:1;let y=py+dir*(r+9);
      for(let k=0;k<5&&placed.some(p=>Math.hypot(p.x-x,p.y-y)<p.r+r+5);k++)y+=dir*(r+7);y=Math.max(T+r+2,Math.min(H-B-r,y));const m={x,y,r,t,py};placed.push(m);return m})
    .sort((a,b)=>sameT(a.t,hovT)-sameT(b.t,hovT)).map(({x,y,r,t,py})=>{const cc=t.side==='b'?UP:DN,on=sameT(t,hovT),s=on?1.18:1;
    return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${py.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${cc}" stroke-width="1.5" stroke-opacity="${on?1:.55}"/><circle cx="${x.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="#0f0f12" stroke="${cc}" stroke-width="2"/>
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">${on?`<circle r="${r+8}" fill="${cc}" opacity=".22"/>`:''}<circle r="${r+3.5}" cy="2.5" fill="#000" opacity=".4"/><circle r="${r+3.5}" fill="#0f0f12"/><circle r="${r+2}" fill="none" stroke="${cc}" stroke-width="2"/><image href="${avU(t.tr)}" x="${-r}" y="${-r}" width="${2*r}" height="${2*r}"/>
    <g transform="translate(${(r*.78).toFixed(1)} ${(r*.78).toFixed(1)})"><circle r="5.5" fill="${cc}" stroke="#0f0f12" stroke-width="1.5"/><path d="${t.side==='b'?'M-2.4 1.2 0-1.6 2.4 1.2':'M-2.4-1.2 0 1.6 2.4-1.2'}" fill="none" stroke="#04140c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>`}).join('');
  const img='';
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".42"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient><radialGradient id="${id}r" cx=".5" cy=".2" r=".9"><stop offset="0" stop-color="hsl(${c.hue} 55% 22%)"/><stop offset="1" stop-color="#0f0f12"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#${id}r)"/>${img}${grid}
  <path d="M${X(0)},${H} L${pts.join(' L')} L${lx},${H}Z" fill="url(#${id})"/>
  <polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
  <line x1="${lx}" x2="${W}" y1="${ly}" y2="${ly}" stroke="${col}" stroke-dasharray="3 3" stroke-opacity=".7"/>${mk}
  <circle cx="${lx}" cy="${ly}" r="4.5" fill="${col}"/>${RM?'':`<circle cx="${lx}" cy="${ly}" r="5" fill="none" stroke="${col}" stroke-width="2"><animate attributeName="r" values="5;16" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.6s" repeatCount="indefinite"/></circle>`}
  <rect x="${W-R+6}" y="${ly-12}" width="${R-12}" height="24" rx="6" fill="${col}"/><text x="${W-R/2}" y="${ly+4.5}" text-anchor="middle" fill="#04140c">${fmt$(c.mc)}</text></svg>`;
}
function holdersSVG(c,W,H){
  if(c.live&&!(c.hl&&c.hl.length))return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect width="${W}" height="${H}" fill="#0f0f12"/><text x="${W/2}" y="${H*.32}" text-anchor="middle" fill="rgba(255,255,255,.6)">Loading holders</text></svg>`;
  if(!c.hl){const w=Array.from({length:9},()=>.3+rnd());const tot=w.reduce((a,b)=>a+b),rest=Math.max(6,c.top10-c.dev);c.hl=[{p:c.dev,tr:-2,dev:1},...w.map((x,i)=>({p:+(x/tot*rest).toFixed(1),tr:(c.id.length+i*3)%TR.length}))].filter(x=>x.p>0)}
  const T=50,B=Math.min(210,H*.44),cx=W/2,cy=T+(H-T-B)/2,k=Math.sqrt((W*(H-T-B))*.34/(Math.PI*c.hl.reduce((a,x)=>a+x.p,0)));
  const nd=c.hl.map((x,i)=>({...x,r:Math.max(x.dev?18:10,Math.sqrt(x.p)*k),x:cx+Math.cos(i*2.4)*i*9,y:cy+Math.sin(i*2.4)*i*6}));
  for(let it=0;it<160;it++){for(const a of nd){a.x+=(cx-a.x)*.02;a.y+=(cy-a.y)*.03}
    for(let i=0;i<nd.length;i++)for(let j=i+1;j<nd.length;j++){const a=nd[i],b=nd[j];let dx=b.x-a.x,dy=b.y-a.y;const d=Math.hypot(dx,dy)||1,m=a.r+b.r+6;if(d<m){const f=(m-d)/d/2;a.x-=dx*f;a.y-=dy*f;b.x+=dx*f;b.y+=dy*f}}}
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect width="${W}" height="${H}" fill="#0f0f12"/>${nd.map(a=>`<g transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})"><circle r="${(a.r+2.5).toFixed(1)}" fill="${a.dev?'#f5a524':'rgba(255,255,255,.18)'}"/>${a.dev?`<circle r="${a.r.toFixed(1)}" fill="#1c1c21"/><text y="5" text-anchor="middle" fill="#f5a524">Dev</text>`:`<image href="${avU(a.tr)}" x="${-a.r}" y="${-a.r}" width="${2*a.r}" height="${2*a.r}"/>`}${a.r>15?`<rect x="-22" y="${(a.r-14).toFixed(0)}" width="44" height="20" rx="10" fill="#0f0f12" opacity=".85"/><text y="${(a.r+0.5).toFixed(0)}" text-anchor="middle" fill="#fff">${a.p}%</text>`:''}</g>`).join('')}</svg>`;
}
function aboutHTML(c){const cu=curveOf(c);
  return `<div class="about"><p>${esc(c.desc||'')}</p><div class="agrid"><div><small>Market cap</small><b>${fmt$(c.mc)}</b></div>${c.live?`<div><small>Raised</small><b>${(c.raised||0).toFixed(1)} SOL</b></div>`:`<div><small>Holders</small><b>${c.holders}</b></div>`}<div><small>Age</small><b>${age(c.age)}</b></div><div><small>Dev</small><b>${c.dev}%</b></div><div><small>Top 10</small><b>${c.top10}%</b></div><div><small>Trades</small><b>${c.trades.length}</b></div></div>
  <div><small style="color:rgba(255,255,255,.6);font-size:13px">${c.src==='pump'?(c.grad?'Pump.fun coin, trading on its Pump.fun pool':`Pump.fun bonding curve ${cu.toFixed(0)}%`):c.grad?'Migrated to a Raydium pool':`Bonding curve ${cu.toFixed(0)}% to Raydium`}</small><div class="cbar" style="margin-top:6px"><i style="width:${cu}%"></i></div></div>
  ${c.live?`<div class="alinks"><span class="acp" data-copy="${esc(c.mint)}">${esc(short(c.mint))} · copy</span><span class="acp" data-href="https://solscan.io/token/${esc(c.mint)}">Solscan</span></div>`:''}</div>`}
const ago=ms=>{const s=Math.max(0,Math.round(ms/1000));return s<60?s+'s ago':s<3600?Math.round(s/60)+'m ago':(s/3600).toFixed(1)+'h ago'};
function tipHTML(c,t){const n=c.hist.length,at=c.hist[Math.max(0,Math.min(n-1,t.i))]||c.mc,ch=(c.mc/at-1)*100,buy=t.side==='b',su=CFG.solUsd||150;
  const held=typeof t.tr==='string'?(c.hl||[]).find(h=>h.tr===t.tr):null,share=held?held.p:Math.min(100,t.sol*su/at*100),when=t.ts?ago(Date.now()-t.ts):ago((n-1-t.i)*1000);
  const rows=buy?[['Entry',fmt$(at)],[(held||typeof t.tr!=='string')?'Holding':'Bought',share.toFixed(share<1?2:1)+'% of supply'],['Value now',(t.sol*(1+ch/100)).toFixed(3)+' SOL'],['PnL',`<b class="${cls(ch)}">${pct(ch)} · ${sol(t.sol*ch/100)} SOL</b>`]]
    :[['Exit',fmt$(at)],['Sold',share.toFixed(share<1?2:1)+'% of supply'],...(held?[['Still holding',held.p+'%']]:[]),['Price since',`<b class="${cls(ch)}">${pct(ch)}</b>`]];
  return `<div class="tph"><img alt="" src="${avU(t.tr)}"><div><b>${esc(nameOf(t.tr))}</b><small><i class="${buy?'b':'s'}">${buy?'Bought':'Sold'}</i> ${t.sol} SOL · ${when}</small></div></div><dl>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`}
function placeTip(el){const c=el&&byId(el.dataset.id);let tip=el?.querySelector('.tip');const m=c&&hovT&&cpage===0&&(c._mk||[]).find(k=>sameT(k.t,hovT));
  if(!m){tip?.remove();return}if(!tip){tip=document.createElement('div');tip.className='tip';el.appendChild(tip)}
  tip.innerHTML=tipHTML(c,hovT);const W=el.clientWidth,w=tip.offsetWidth,h=tip.offsetHeight;let top=m.y-m.r-h-12;if(top<34)top=m.y+m.r+12;
  tip.style.left=Math.max(8,Math.min(W-w-8,m.x-w/2))+'px';tip.style.top=top+'px'}
function hitMk(el,e){const c=byId(el.dataset.id);if(!c||cpage!==0)return null;const r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,bd=1e9;
  for(const k of c._mk||[]){const d=Math.hypot(k.x-x,k.y-y);if(d<k.r+7&&d<bd){bd=d;best=k.t}}
  if(!best&&hovT){const k=(c._mk||[]).find(k=>sameT(k.t,hovT));if(k&&Math.hypot(k.x-x,k.y-y)<k.r+34)best=k.t}return best}
function setHov(el,t){if(t===hovT||(t&&sameT(t,hovT)))return;hovT=t;drawPage(el,byId(el.dataset.id),cpage);placeTip(el)}
function drawPage(el,c,pg){if(!el||!c)return;const box=el.querySelector('.pg'),W=box.clientWidth,H=box.clientHeight;if(!W)return;
  box.innerHTML=pg===0?chartSVG(c,W,H):pg===1?`${holdersSVG(c,W,H)}<span class="pgt">Top holders</span>`:`<svg viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="url(#none)" style="fill:hsl(${c.hue} 40% 14%)"/></svg>${aboutHTML(c)}`;
  el.querySelectorAll('.bars i').forEach((b,i)=>b.classList.toggle('on',i===pg))}
function spawnFloat(c,t){if(RM||view!=='trade'||cpage!==0)return;const el=$('#stack .tk.top');if(!el||el.dataset.id!==c.id)return;const f=el.querySelector('.feed');if(f.children.length>3)f.firstChild.remove();
  const d=document.createElement('div');d.className='fb '+t.side;d.innerHTML=`<img alt="" src="${avU(t.tr)}"><span>${esc(nameOf(t.tr))}</span><em>${t.side==='b'?'+':'−'}${t.sol} SOL</em>`;f.appendChild(d);setTimeout(()=>d.remove(),3900)}
function renderStack(){
  const st=$('#stack');
  const up=coinPage&&!byId(coinPage)&&upcoming.find(u=>u.mint===coinPage);
  if(up){lastTop=null;st.innerHTML=`<div class="pre"><span class="pretag"><i></i>Launching soon</span><img src="${esc(up.image||'/pfp.png')}" alt=""><h2>${esc(up.name)}</h2><div class="pretk">$${esc(up.symbol)}</div><p>${esc(up.description||'')}</p><button class="ca" data-ca="${esc(up.mint)}" aria-label="Copy contract address"><span>${esc(up.mint.slice(0,10)+'…'+up.mint.slice(-10))}</span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg></button><small>Not live yet. This page becomes the coin's card the moment it launches.</small><div class="prebt"><a class="sm" href="https://x.com/Rizz_Family" target="_blank" rel="noopener">Follow for the launch</a><button class="sm" data-go="trade">See the deck</button></div></div>`;return}
  if(swipes>=S.budget){st.innerHTML=`<div class="empty"><b>Done for today</b><p>${S.budget} of ${S.budget} cards used. Open trades keep running.</p>${swiped.size?'<div><button class="sm" data-swl>See swiped cards</button></div>':''}</div>`}
  else if(checkin){const pnl=pos.reduce((a,p)=>a+p.sol*(cur(p)-1),0);st.innerHTML=`<div class="empty"><b>Pause</b><p>${pos.length} open · <span class="num ${cls(pnl)}">${sol(pnl)} SOL</span></p><p>Still on plan?</p><div><button class="sm" id="goOn">Continue</button></div></div>`}
  else{const d=deck();if(d[0]&&d[0].id!==lastTop){lastTop=d[0].id;cpage=0;renderStack.deal=1}st.innerHTML=d.length?d.slice(0,2).map((c,i)=>ticket(c,i?'n1':'top')).reverse().join(''):LIVE&&!coins.length&&!liveLoaded?`<div class="skel">Loading live coins…</div>`:LIVE&&!coins.length?`<div class="empty"><b>${liveLoaded?'No Rizz launches yet':'Loading coins'}</b><p>${liveLoaded?'Be the first to launch a coin on Rizz.':'Fetching live launches from Raydium.'}</p>${liveLoaded?'<div><button class="sm" data-go="launch">Launch a coin</button></div>':''}</div>`:`<div class="empty"><b>Nothing here</b><p>${LIVE?'You have seen every live coin in this filter. New launches show up here.'+(swiped.size?'</p><div><button class="sm" data-swl>See swiped cards</button></div><p hidden>':''):'No coins match this filter yet.'}</p></div>`;
    st.querySelectorAll('.tk').forEach(el=>drawPage(el,byId(el.dataset.id),el.classList.contains('top')?cpage:0))}
  if(renderStack.deal){renderStack.deal=0;if(!RM)st.querySelector('.tk.top')?.animate([{transform:'translateY(14px) scale(.95)'},{transform:'none'}],{duration:480,easing:'cubic-bezier(.34,1.56,.64,1)'})}
  const ub=$('#bUndo');if(ub)ub.disabled=!passes.length||swipes>=S.budget;
  renderQueue();
}
function renderQueue(){
  const d=deck().slice(1,9);
  $('#queue').innerHTML=d.map(c=>`<div class="li">${ico(c)}<div><b>${esc(c.name)}</b><small class="num">${fmt$(c.mc)}</small></div><span class="num ${cls(chg(c))}" style="font-size:13px">${pct(chg(c))}</span></div>`).join('')||'<p class="note">Queue empty.</p>';
}
function renderPace(){
  $('#paceTxt').textContent=`${Math.min(swipes,S.budget)} / ${S.budget} cards today`;
  $('#paceR').textContent=`${pos.length} / ${S.maxOpen} open`;
  $('#paceBar').style.width=Math.min(100,swipes/S.budget*100)+'%';
}
function renderTop(){
  $('#tabs').innerHTML=FILTERS.map(([k,l])=>`<button data-f="${k}" aria-pressed="${filter===k}">${l}</button>`).join('');
  $('#sizes').innerHTML=[.1,.25,.5,1].map(v=>`<button class="num" data-sz="${v}" aria-pressed="${S.size==v}">${v} SOL</button>`).join('');
  $('#bSize').textContent=S.size;
}
const byId=id=>coins.find(c=>c.id===id);
const cur=p=>{const c=byId(p.cid);return c?c.mc/p.entry:1};
function toast(t,o={}){const box=$('#toasts'),d=document.createElement('div');d.className='toast '+(o.type||'');d.innerHTML=`<i></i><span>${esc(t)}</span>${o.href?`<a href="${esc(o.href)}" target="_blank" rel="noopener">View</a>`:''}`;box.appendChild(d);while(box.children.length>3)box.firstChild.remove();setTimeout(()=>{d.classList.add('out');setTimeout(()=>d.remove(),260)},o.ms||(o.href?7000:2800))}
function burst(el){if(RM||!el)return;const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;for(let i=0;i<18;i++){const d=document.createElement('i');d.className='pt';d.style.cssText=`left:${cx}px;top:${cy}px;background:${['#12b874','#ffdf2b','#2fd68a','#0b0b0c'][i%4]}`;document.body.appendChild(d);const a=Math.random()*6.283,v=70+Math.random()*110;d.animate([{transform:'translate(-50%,-50%) scale(1.2)',opacity:1},{transform:`translate(${(Math.cos(a)*v).toFixed(0)}px,${(Math.sin(a)*v-50).toFixed(0)}px) scale(.2)`,opacity:0}],{duration:650+Math.random()*450,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=()=>d.remove()}}
function matchFx(t){if(RM)return;burst($('#bBuy'));const m=$('#match');m.innerHTML=`<b>${esc(t)}</b>`;m.classList.remove('on');void m.offsetWidth;m.classList.add('on');clearTimeout(matchFx.t);matchFx.t=setTimeout(()=>m.classList.remove('on'),1350)}
function copyText(t,l='Copied'){try{navigator.clipboard.writeText(t).then(()=>toast(l,{type:'ok'}),()=>toast('Could not copy'))}catch(e){toast('Could not copy')}}
const short=a=>a.slice(0,4)+'…'+a.slice(-4);
function buy(c,amt){
  if(pos.length>=S.maxOpen){toast(`Limit reached: ${S.maxOpen} open positions.`);return false}
  if(LIVE){if(!chain.address()){openWallet();return false}if(bal<amt+.01){toast('Not enough SOL in your wallet for that size.');return false}liveBuy(c,amt);return true}
  if(bal<amt){toast('Insufficient balance.');return false}
  bal-=amt;pos.push({id:'p'+Date.now()+Math.random(),cid:c.id,sol:amt,entry:c.mc,t0:Date.now(),tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0});c.trades.push({i:c.hist.length-1,side:'b',sol:amt,tr:-1});
  toast(`Bought ${amt} SOL ${c.tick} · ${exitTxt({tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0})}`,{type:'ok'});matchFx('BOUGHT');return true;
}
function close(p,why){
  if(LIVE){liveSell(p,why);return}
  const r=cur(p),c=byId(p.cid),g=p.sol*(r-1);c.trades.push({i:c.hist.length-1,side:'s',sol:+(p.sol*r).toFixed(2),tr:-1});bal+=p.sol*r;pos.splice(pos.indexOf(p),1);
  recent.unshift({cid:p.cid,sol:p.sol,r,why,t:Date.now()});
  stats.closed++;stats.net+=g;if(g>0){stats.wins++;streak++}else streak=0;stats.best=Math.max(stats.best,(r-1)*100);save();
  toast(`${why} · ${c.tick} ${pct((r-1)*100)} · ${sol(g)} SOL`);
}
function act(dir){hovT=null;
  if(swipes>=S.budget||checkin)return;
  const top=$('#stack .tk.top');if(!top)return;const c=byId(top.dataset.id);
  if(dir==='r'&&!buy(c,S.size)){top.style.transform='';return}
  if(dir==='u'){watch.unshift({cid:c.id,at:c.mc});savePos();toast(`${c.tick} added to watchlist`)}
  seen.add(c.id);swiped.delete(c.id);swiped.set(c.id,{d:dir,t:Date.now()});const fresh=!counted.has(c.id);counted.add(c.id);swipes=counted.size;if(dir!=='r')tally(c.mint,dir);if(pinned===c.id)pinned=null;if(dir==='l')passes.push(c.id);try{navigator.vibrate?.(dir==='r'?[12,40,12]:10)}catch(e){}
  top.style.transition='';top.querySelector('.stamp.'+({l:'p',r:'b',u:'s'})[dir]).style.opacity=1;top.style.transform=dir==='l'?'translateX(-130%) rotate(-16deg)':dir==='r'?'translateX(130%) rotate(16deg)':'translateY(-120%)';top.style.opacity='0';
  if(fresh&&swipes%S.breakEvery===0&&swipes<S.budget)checkin=true;
  setTimeout(()=>{renderStack();renderAll()},matchMedia('(prefers-reduced-motion:reduce)').matches?0:220);
}
let drag=null;const st=$('#stack');
st.addEventListener('pointerdown',e=>{if(e.target.closest('.ca'))return;const c=e.target.closest('.tk.top');if(!c)return;if(e.pointerType==='mouse'&&hovT)setHov(c,null);drag={c,x:e.clientX,y:e.clientY,dx:0,dy:0};c.setPointerCapture(e.pointerId);c.style.transition='none'});
const HOV=matchMedia('(hover:hover)').matches;
st.addEventListener('pointerleave',()=>{if(drag)return;const c=$('#stack .tk.top');if(!c)return;setHov(c,null);c.style.transition='transform .6s cubic-bezier(.34,1.56,.64,1)';c.style.transform='';const g=c.querySelector('.glare');if(g)g.style.opacity=0});
st.addEventListener('pointermove',e=>{if(!drag){if(!HOV)return;const c=e.target.closest('.tk.top');if(!c)return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    c.style.transition='transform .15s ease-out';if(!RM)c.style.transform=`perspective(1100px) rotateY(${(x*6).toFixed(2)}deg) rotateX(${(-y*5).toFixed(2)}deg)`;
    const g=c.querySelector('.glare');setHov(c,hitMk(c,e));c.style.cursor=hovT?'pointer':'';if(g){g.style.opacity=1;g.style.background=`radial-gradient(460px circle at ${((x+.5)*100).toFixed(0)}% ${((y+.5)*100).toFixed(0)}%,rgba(255,255,255,.13),transparent 60%)`}return}drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;const{c,dx,dy}=drag;
  c.style.transform=`translate(${dx}px,${dy}px) rotate(${dx/22}deg)`;
  const pr=Math.min(1,Math.max(Math.abs(dx),-dy)/120),nx=$('#stack .tk.n1');if(nx){nx.style.transition='none';nx.style.transform=`translateY(${10*(1-pr)}px) scale(${.96+.04*pr})`;nx.style.opacity=.6+.4*pr}
  $('#bBuy').classList.toggle('hot',dx>80);$('#bPass').classList.toggle('hot',dx<-80);$('#bSetup').classList.toggle('hot',dy<-80&&Math.abs(dx)<80);
  c.querySelector('.stamp.b').style.opacity=Math.max(0,dx/80);c.querySelector('.stamp.p').style.opacity=Math.max(0,-dx/80);c.querySelector('.stamp.s').style.opacity=Math.max(0,-dy/80-Math.abs(dx)/160)});
const end=e=>{if(!drag)return;const{c,dx,dy}=drag;drag=null;document.querySelectorAll('.rb.hot').forEach(b=>b.classList.remove('hot'));const nx=$('#stack .tk.n1');if(nx)nx.style.cssText='';
  if(Math.abs(dx)<6&&Math.abs(dy)<6){c.style.transition='';c.style.transform='';const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('[data-copy],[data-href]');
    {const mt=hitMk(c,e);if(mt||hovT){const had=hovT;if(mt&&sameT(mt,had)&&e.pointerType!=='mouse'){hovT=null;drawPage(c,byId(c.dataset.id),cpage);placeTip(c)}else setHov(c,mt);if(mt||(had&&e.pointerType!=='mouse'))return}}
    if(hit){if(hit.dataset.copy)copyText(hit.dataset.copy,'Address copied');else window.open(hit.dataset.href,'_blank','noopener');return}
    const r=c.getBoundingClientRect(),fx=(e.clientX-r.left)/r.width;
    if(fx<.35||fx>.65){cpage=(cpage+(fx>.5?1:2))%3;c.querySelector('.feed').innerHTML='';drawPage(c,byId(c.dataset.id),cpage)}return}
  if(dx>90)act('r');else if(dx<-90)act('l');else if(dy<-90)act('u');else{c.style.transition='transform .55s cubic-bezier(.34,1.56,.64,1)';c.style.transform='';c.querySelectorAll('.stamp').forEach(s=>s.style.opacity=0)}};
st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
$('#bUndo').onclick=()=>{const id=passes.pop();if(!id||swipes>=S.budget)return;seen.delete(id);swiped.delete(id);counted.delete(id);swipes=counted.size;pinned=id;checkin=false;renderStack();renderAll();toast(`${byId(id).tick} is back on top`)};
$('#bPass').onclick=()=>act('l');$('#bBuy').onclick=()=>act('r');$('#bSetup').onclick=()=>act('u');
$('#wallet').onclick=()=>(!LIVE||chain.address())?go('profile'):openWallet();
document.addEventListener('keydown',e=>{if(view!=='trade'||e.target.matches('input,textarea'))return;const k={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u'}[e.key];if(k){e.preventDefault();act(k)}
  else if(e.key===' '){e.preventDefault();const c=$('#stack .tk.top');if(c){cpage=(cpage+1)%3;c.querySelector('.feed').innerHTML='';drawPage(c,byId(c.dataset.id),cpage)}}else if(e.key==='z'||e.key==='Z')$('#bUndo').click();});
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.f){filter=t.dataset.f;renderTop();renderStack()}
  if(t.dataset.sz){S.size=+t.dataset.sz;save();renderTop()}
  if(t.id==='goOn'){checkin=false;renderStack()}
  if(t.dataset.go)go(t.dataset.go);
  if(t.dataset.copy)copyText(t.dataset.copy,'Address copied');
  if(t.dataset.ptab){ptab=t.dataset.ptab;renderPtab()}
  if(t.dataset.preset){applyPreset(t.dataset.preset);$('#wm').classList.remove('on');if(view==='profile')renderPtab()}
  if(t.dataset.pin){pinned=t.dataset.pin;seen.delete(pinned);checkin=false;go('trade');renderStack();setTimeout(toDeck,60)}
  if(t.dataset.doc){document.getElementById(t.dataset.doc)?.scrollIntoView({behavior:RM?'auto':'smooth'});document.querySelectorAll('#toc button').forEach(b=>b.classList.toggle('on',b===t))}
  if(t.dataset.mode2){try{localStorage.setItem('rizz.mode',t.dataset.mode2)}catch(e){}location.reload()}
  if(t.id==='pConnect')openWallet();
  if(t.id==='pDisc')chain.disconnect();
  if(t.id==='limTune'){$('#wm').classList.remove('on');ptab='limits';go('profile')}
  if(t.id==='newDay'){swipes=0;counted.clear();checkin=false;seen.clear();swiped.clear();passes.length=0;renderStack();renderPace();toast('New day started',{type:'ok'})}
  if(t.id==='resetBal'){bal=10;pos.length=0;stats={closed:0,wins:0,net:0,best:0};streak=0;save();renderAll();renderProfile();toast('Balance reset to 10 SOL',{type:'ok'})}
  if(t.dataset.k){pseg=t.dataset.k;document.querySelectorAll('#pseg button').forEach(b=>b.setAttribute('aria-pressed',b===t));renderPos()}
  if(t.dataset.tog){S[t.dataset.tog]=!S[t.dataset.tog];save();renderSets();renderTop();toast(S.tpOn||S.slOn?`Take-profit ${S.tpOn?'on':'off'} · stop-loss ${S.slOn?'on':'off'}`:'Auto-sell is off. New buys are held until you sell.')}
  if(t.dataset.hold){const p=pos.find(x=>x.id===t.dataset.hold);if(p){p.hold=!p.hold;savePos();toast(p.hold?'Holding. Auto-sell is off for this position.':'Auto-sell is back on for this position.');renderAll()}}
  if(t.dataset.sell){const p=pos.find(x=>x.id===t.dataset.sell);if(p){close(p,'Sold');renderAll()}}
  if(t.dataset.wb){const c=byId(t.dataset.wb);if(c&&buy(c,S.size)){watch.splice(watch.findIndex(w=>w.cid===c.id),1);savePos();renderAll()}}
});
const exitTxt=p=>p.hold?'Holding, auto-sell off':`TP ${p.tp?'+'+p.tp+'%':'off'} · SL ${p.sl?'−'+p.sl+'%':'off'}`;
function posRow(p,now){const c=byId(p.cid);if(!c)return '';const g=(cur(p)-1)*100,left=Math.max(0,S.lock*1000-(now-p.t0)),hi=p.tp||100,lo=p.sl||50,rp=Math.max(0,Math.min(100,(g+lo)/(hi+lo)*100)),auto=!p.hold&&(p.tp||p.sl);
  return `<div class="li">${ico(c)}<div><b>${esc(c.name)}</b><small class="num">${p.sol} SOL · ${exitTxt(p)}${left?` · locked ${Math.ceil(left/1000)}s`:''}</small><div class="rng${auto?'':' off'}" title="Stop-loss to take-profit"><u style="left:${(lo/(hi+lo)*100).toFixed(1)}%"></u><i style="left:${rp.toFixed(1)}%"></i></div></div><div class="r"><b class="num ${cls(g)}">${pct(g)}</b>${p.tp||p.sl?`<button class="sm hold" data-hold="${p.id}" aria-pressed="${!!p.hold}" title="Turn auto-sell off for this position">${p.hold?'Holding':'Hold'}</button>`:''}<button class="sm" data-sell="${p.id}" ${left?'disabled':''}>Sell</button></div></div>`}
function renderPos(){
  const L=$('#plist'),now=Date.now();
  if(pseg==='swiped')L.innerHTML=swRows();
  else if(pseg==='open')L.innerHTML=pos.length?pos.map(p=>posRow(p,now)).join(''):'<p class="note">No open positions.</p>';
  else if(pseg==='watch')L.innerHTML=watch.length?watch.map(w=>{const c=byId(w.cid);if(!c)return '';const g=(c.mc/w.at-1)*100;
    return `<div class="li">${ico(c)}<div><b>${esc(c.name)}</b><small class="num">Saved ${fmt$(w.at)} · now ${fmt$(c.mc)}</small></div><div class="r"><b class="num ${cls(g)}">${pct(g)}</b><button class="sm" data-wb="${c.id}">Buy ${S.size}</button></div></div>`}).join(''):'<p class="note">Swipe up to save a coin for later.</p>';
  else L.innerHTML=histRows();
}
function histRows(){return recent.length?recent.slice(0,40).map(x=>{const c=byId(x.cid),g=(x.r-1)*100;if(!c)return '';
    return `<div class="li">${ico(c)}<div><b>${esc(c.name)}</b><small>${x.why} · ${new Date(x.t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></div><div class="r"><b class="num ${cls(g)}">${pct(g)}</b><small class="num">${sol(x.sol*(x.r-1))} SOL</small></div></div>`}).join(''):'<p class="note">No closed trades.</p>';
}
function swRows(){const rows=[...swiped].reverse().map(([id,w])=>{const c=byId(id);if(!c)return '';const g=chg(c),L={r:['b','Bought'],l:['p','Passed'],u:['s','Saved']}[w.d];
    return `<div class="li swr" data-view="${esc(id)}" role="button" tabindex="0">${ico(c)}<div><b>${esc(c.name)} <span class="mute">$${esc(c.tick)}</span></b><small class="num">${fmt$(c.mc)} · <span class="${cls(g)}">${pct(g)}</span></small></div><div class="r"><span class="sch ${L[0]}">${L[1]}</span></div></div>`}).join('');
  return rows||'<p class="note">Cards you swipe show up here, so you can open them again.</p>'}
function renderSide(){
  const now=Date.now(),pnl=pos.reduce((a,p)=>a+p.sol*(cur(p)-1),0),day=recent.reduce((a,x)=>a+x.sol*(x.r-1),0);
  $('#sum').innerHTML=`<div><small>Unrealised</small><b class="${cls(pnl)}">${sol(pnl)}</b></div><div><small>Realised</small><b class="${cls(day)}">${sol(day)}</b></div>`;
  $('#mini').innerHTML=pos.length?pos.map(p=>posRow(p,now)).join(''):'<p class="note">None. Swipe right to buy.</p>';
  const sl=$('#swl');if(sl){sl.innerHTML=swRows();$('#swn').textContent=swiped.size?swiped.size:''}
}
const PRESETS={chill:['Chill','15 cards · 2 open · 0.1 SOL',{size:.1,tp:40,sl:20,lock:180,budget:15,maxOpen:2,breakEvery:5}],balanced:['Balanced','30 cards · 3 open · 0.25 SOL',{size:.25,tp:60,sl:25,lock:120,budget:30,maxOpen:3,breakEvery:8}],active:['Active','50 cards · 5 open · 0.25 SOL',{size:.25,tp:80,sl:30,lock:60,budget:50,maxOpen:5,breakEvery:10}]};
const presetOf=()=>Object.keys(PRESETS).find(k=>Object.entries(PRESETS[k][2]).every(([a,b])=>S[a]===b))||'';
const presetBtns=()=>`<div class="presets">${Object.entries(PRESETS).map(([k,[n,d]])=>`<button data-preset="${k}" aria-pressed="${presetOf()===k}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>`;
function applyPreset(k){Object.assign(S,PRESETS[k][2]);save();renderTop();renderPace();toast(`${PRESETS[k][0]} limits set`,{type:'ok'})}
let ptab='activity';
function renderProfKpis(){const el=$('#pk');if(!el)return;const wr=stats.closed?Math.round(stats.wins/stats.closed*100):0;
  el.innerHTML=[['Balance SOL',LIVE?bal.toFixed(3):bal.toFixed(2),''],['Net SOL',sol(stats.net),cls(stats.net)],['Win rate',stats.closed?wr+'%':'—',''],['Closed',stats.closed,''],['Best',stats.closed?pct(stats.best):'—',''],['Streak',streak,'']].map(([k,v,c])=>`<div><small>${k}</small><b class="${c}">${v}</b></div>`).join('')}
function drawPnl(){const s=$('#pnl');if(!s)return;const W=s.clientWidth,H=s.clientHeight;if(!W)return;let a=0;const v=[0,...[...recent].reverse().map(x=>a+=x.sol*(x.r-1))];
  if(v.length<3){s.innerHTML=`<text x="${W/2}" y="${H/2+5}" text-anchor="middle" fill="var(--mute)" font-size="14" font-family="Geist,sans-serif">Close a few trades to see your profit curve</text>`;return}
  const mn=Math.min(...v),mx=Math.max(...v),d=mx-mn||1,m=16,X=i=>m+i/(v.length-1)*(W-2*m),Y=y=>H-m-(y-mn)/d*(H-2*m),col=a>=0?'var(--up)':'var(--dn)',pts=v.map((y,i)=>`${X(i).toFixed(1)},${Y(y).toFixed(1)}`);
  s.innerHTML=`<line x1="${m}" x2="${W-m}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)" stroke-dasharray="3 4"/><path d="M${X(0)},${Y(0)} L${pts.join(' L')} L${X(v.length-1)},${Y(0)}Z" fill="${col}" opacity=".14"/><polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${X(v.length-1)}" cy="${Y(a)}" r="4.5" fill="${col}"/>`}
function renderPtab(){const el=$('#ptab');if(!el)return;
  document.querySelectorAll('#ptabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ptab===ptab));
  if(ptab==='activity')el.innerHTML=`<h2>Closed trades</h2>${histRows()}<div style="margin-top:14px"><button class="sm" data-go="positions">Open positions and watchlist</button></div>`;
  else if(ptab==='launches'){const mine=coins.filter(c=>c.mine);el.innerHTML=mine.length?mine.map(c=>`<div class="li">${ico(c)}<div><b>${esc(c.name)}</b><small class="num">${fmt$(c.mc)} · curve ${curveOf(c).toFixed(0)}%${c.grad?' · Raydium pool':''}</small></div><div class="r"><b class="num ${cls(chg(c))}">${pct(chg(c))}</b><button class="sm" data-pin="${esc(c.id)}">View card</button></div></div>`).join(''):`<p class="note">You have not launched a coin${LIVE?' from this wallet':''} yet.</p><button class="sm" data-go="launch">Launch a coin</button>`}
  else if(ptab==='limits'){el.innerHTML=`<p class="mute" style="margin:0 0 12px">Pick a pace, or fine-tune below. Set these while you are calm.</p>${presetBtns()}<div id="sets"></div><div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap"><button class="sm" id="newDay">Start a new day</button>${LIVE?'':'<button class="sm" id="resetBal">Reset practice balance</button>'}</div>`;renderSets()}
  else{el.innerHTML='<div id="fees"></div>';renderFees()}}
function renderProfile(){const el=$('#profBody');if(!el)return;const a=chain.address();
  if(LIVE&&!a){el.innerHTML=`<div class="gate"><img src="/logo-anim.svg" alt=""><h1>Sign in with your wallet</h1><p>Your profile, limits and creator fees are tied to your wallet.</p><ul><li>Set your daily card limit, max open trades and exits</li><li>Track your results and profit curve</li><li>See your launches and claim creator fees</li></ul><button class="cta f" id="pConnect">Connect wallet</button><button class="sm" data-go="docs">Read the docs</button></div>`;return}
  el.innerHTML=`<div class="pcard"><img class="pav" alt="" src="${LIVE?addrAv(a):YOU}"><div class="pid"><b>${LIVE?esc(short(a)):'Practice account'}</b><small>${LIVE?esc(chain.walletName()||'Wallet')+' · Solana mainnet':'Simulated coins and SOL'}</small></div>
    <div class="pacts">${LIVE?`<button class="sm" data-copy="${esc(a)}">Copy address</button><a class="sm" href="https://solscan.io/account/${esc(a)}" target="_blank" rel="noopener">Solscan</a><button class="sm" id="pDisc">Disconnect</button>`:'<button class="sm" data-mode2="live">Switch to Live</button>'}</div></div>
    <div class="kp" id="pk"></div><div class="fig pfig"><svg id="pnl" aria-label="Realised profit curve"></svg></div>
    <div class="seg" id="ptabs">${[['activity','Activity'],['launches','Launches'],['limits','Limits'],['fees','Fees']].map(([k,l])=>`<button data-ptab="${k}">${l}</button>`).join('')}</div><div id="ptab"></div>`;
  renderProfKpis();drawPnl();renderPtab()}
const SETS=[['size','Buy size','Spent per right swipe','SOL',.05,2,.05],['tp','Take-profit','Auto-sell when up','%',10,300,5],['sl','Stop-loss','Auto-sell when down','%',5,80,1],['lock','Hold lock','Manual sell unlocks after','s',0,600,10],['budget','Daily cards','Feed ends after','',10,100,1],['maxOpen','Max open','Positions at once','',1,10,1],['breakEvery','Pause every','Check-in after','cards',3,20,1]];
const TOG={tp:'tpOn',sl:'slOn'},setOut=k=>{const u=SETS.find(s=>s[0]===k)[3];return TOG[k]&&!S[TOG[k]]?'Off':S[k]+(u?' '+u:'')};
function renderSets(){const se=$('#sets');if(!se)return;se.innerHTML=SETS.map(([k,l,d,u,mn,mx,s])=>{const tg=TOG[k],on=!tg||S[tg];return `<div class="set${on?'':' off'}"><label for="s-${k}">${l}<small>${tg&&!on?'Off. You sell by hand.':d}</small></label>${tg?`<button class="tog" role="switch" aria-checked="${on}" data-tog="${tg}" aria-label="${l} auto-sell"><i></i></button>`:''}<input type="range" id="s-${k}" data-s="${k}" min="${mn}" max="${mx}" step="${s}" value="${S[k]}" ${on?'':'disabled'}><output id="o-${k}">${setOut(k)}</output></div>`}).join('')}
document.addEventListener('input',e=>{const k=e.target.dataset?.s;if(!k)return;S[k]=+e.target.value;$('#o-'+k).textContent=setOut(k);save();renderTop();renderPace();document.querySelectorAll('.presets button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.preset===presetOf()))});
let limg=null;
const lv=()=>({name:$('#lName').value.trim()||'Untitled',tick:$('#lTick').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,'')||'TICK',desc:$('#lDesc').value.trim(),buy:Math.max(0,Math.min(20,+$('#lBuy').value||0)),target:raiseSol(),x:xLink($('#lX').value),links:[['X',xLink($('#lX').value)]].filter(x=>x[1])});
$('#lX').addEventListener('input',()=>{const bad=xLink($('#lX').value)===null,h=$('#lXh');$('#lX').classList.toggle('bad',bad);h.textContent=bad?'That is not an X link. Paste one from x.com or twitter.com.':'A profile, post or community on X.';h.classList.toggle('bad',bad)});
function renderPrev(){const v=lv(),mc1=mcAfter(v.buy),hist=Array.from({length:60},(_,i)=>START+(i>54?((i-54)/5)**2*(mc1-START):0));
  const pc={id:'pv',name:v.name,tick:v.tick,desc:v.desc,mc:mc1,hist,age:0,dev:+shareOf(v.buy).toFixed(1),top10:v.buy>0?+shareOf(v.buy).toFixed(1):0,holders:v.buy>0?1:0,hue:210,img:limg,mine:true,grad:false,curve:Math.min(100,v.buy/v.target*100),trades:v.buy>0?[{i:58,side:'b',sol:v.buy,tr:-1}]:[]};
  $('#lprev').innerHTML=ticket(pc,'');drawPage($('#lprev .tk'),pc,0);
  $('#goTick').textContent=v.tick;$('#tlFill').textContent=`At $40K market cap, about ${v.target.toFixed(0)} SOL of buys`;$('#cRaise').textContent='≈ '+v.target.toFixed(0);
  $('#cName').textContent=`${$('#lName').value.length}/24`;$('#cTick').textContent=`${$('#lTick').value.length}/8`;$('#cDesc').textContent=`${$('#lDesc').value.length}/160`;
  document.querySelectorAll('#bchips button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.buy===v.buy));
  $('#buyInfo').innerHTML=v.buy>0?`You get about <b>${shareOf(v.buy).toFixed(2)}%</b> of supply, bought in the same transaction as the launch so nobody gets in first. Market cap after: <b>${fmt$(mc1)}</b>.`:'No first buy. Your coin starts at $4K and anyone can buy first.';
  $('#lFoot').textContent=LIVE?`You pay ${v.buy>0?v.buy+' SOL plus ':''}Solana network fees. Trades on the curve carry 0.75% platform, 0.5% creator (yours) and Raydium's fee.`:'Practice mode. Nothing is sent on-chain.'}
function readImg(f){if(!f)return;if(!/^image\/(png|jpeg|gif|webp)$/.test(f.type)){toast('Use a PNG, JPG, GIF or WEBP image',{type:'err'});return}if(f.size>2e6){toast('Image must be under 2 MB',{type:'err'});return}
  const r=new FileReader();r.onload=()=>{limg=r.result;$('#lPv').innerHTML=`<img alt="" src="${esc(limg)}">`;$('#lDrop').classList.add('has');$('#lDrop b').textContent='Change image';renderPrev()};r.readAsDataURL(f)}
$('#lImg').onchange=e=>readImg(e.target.files[0]);
{const dz=$('#lDrop');['dragenter','dragover'].forEach(k=>dz.addEventListener(k,e=>{e.preventDefault();dz.classList.add('over')}));['dragleave','drop'].forEach(k=>dz.addEventListener(k,e=>{e.preventDefault();dz.classList.remove('over')}));dz.addEventListener('drop',e=>readImg(e.dataTransfer.files[0]))}
$('#lTick').addEventListener('input',e=>{const el=e.target,v=el.value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(v!==el.value)el.value=v});
$('#bchips').addEventListener('click',e=>{const b=e.target.closest('[data-buy]');if(!b)return;$('#lBuy').value=b.dataset.buy;renderPrev();drawCurve()});
$('#lform').addEventListener('input',()=>{renderPrev();drawCurve()});
const cs=$('#curveSvg');
function drawCurve(){
  const W=cs.clientWidth,H=cs.clientHeight;if(!W)return;const{target:T,buy}=lv(),B=Math.min(buy,T),V0=vB0(),mL=14,mR=58,mT=30,mB=30;
  const y=x=>START*((V0+x)/V0)**2,X=x=>mL+x/T*(W-mL-mR),Y=v=>H-mB-(v-START)/(GRAD-START)*(H-mT-mB);
  const pts=n=>Array.from({length:41},(_,i)=>{const x=n*i/40;return `${X(x).toFixed(1)},${Y(y(x)).toFixed(1)}`});
  const grid=[10000,20000,30000].map(v=>`<line x1="${mL}" x2="${W-mR}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="2 5"/><text x="${W-mR+8}" y="${Y(v)+4}" fill="var(--mute)">$${v/1000}K</text>`).join('');
  cs.innerHTML=`${grid}<line x1="${mL}" x2="${W-mR}" y1="${H-mB}" y2="${H-mB}" stroke="var(--line)"/>
  <path d="M${X(0)},${H-mB} L${pts(T).join(' L')} L${X(T)},${H-mB}Z" fill="var(--ink)" opacity=".05"/>
  ${B>0?`<path d="M${X(0)},${H-mB} L${pts(B).join(' L')} L${X(B)},${H-mB}Z" fill="var(--up)" opacity=".3"/>`:''}
  <polyline points="${pts(T).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/>
  <text x="${mL}" y="${H-10}" fill="var(--mute)">0 SOL, $4K start</text><text x="${W-mR}" y="${H-10}" text-anchor="end" fill="var(--mute)">${T.toFixed(0)} SOL</text>
  <circle cx="${X(0)}" cy="${Y(START)}" r="4" fill="var(--ink)"/>
  <circle cx="${X(T)}" cy="${Y(GRAD)}" r="9" fill="var(--brand)" stroke="var(--ink)" stroke-width="2"/><circle cx="${X(T)}" cy="${Y(GRAD)}" r="3" fill="var(--ink)"/>
  <text x="${X(T)-14}" y="${Y(GRAD)+5}" text-anchor="end" fill="var(--ink)" font-weight="600">$40K, moves to Raydium</text>
  ${B>0?`<line x1="${X(B)}" x2="${X(B)}" y1="${Y(y(B))}" y2="${H-mB}" stroke="var(--up)" stroke-dasharray="3 3"/><circle cx="${X(B)}" cy="${Y(y(B))}" r="6" fill="var(--up)" stroke="var(--bg)" stroke-width="2"/><text x="${Math.min(W-mR-90,X(B)+10)}" y="${Y(y(B))-14}" fill="var(--up)" font-weight="600">You, ${fmt$(y(B))}</text>`:''}`;
  $('#curveTxt').textContent=`${T.toFixed(1)} SOL fills the curve at today's SOL price`;
}
const roC=new ResizeObserver(drawCurve);roC.observe(cs);
$('#lform').addEventListener('submit',e=>{e.preventDefault();const v=lv();if(v.x===null){toast('The X link has to be an x.com or twitter.com link.',{type:'err'});$('#lX').focus();return}if(LIVE){liveLaunch(v);return}
  const steps=['Creating token','Deploying bonding curve',v.buy>0?`Buying ${v.buy} SOL`:'Skipping first buy','Adding to the deck'];
  $('#ovh').textContent=`Launching ${v.tick}`;$('#ovl').innerHTML=steps.map(t=>`<li><i></i>${esc(t)}</li>`).join('');$('#ov').classList.add('on');
  const li=[...document.querySelectorAll('#ovl li')];let k=0;
  const nxt=()=>{if(k>0)li[k-1].className='ok';if(k<li.length){li[k].className='run';k++;setTimeout(nxt,RM?150:700)}else setTimeout(fin,RM?100:450)};
  const fin=()=>{$('#ov').classList.remove('on');
    const c=mkCoin({name:v.name,tick:v.tick,mc:mcAfter(v.buy),age:0,holders:1,dev:+shareOf(v.buy).toFixed(1),top10:+shareOf(v.buy).toFixed(1),img:limg,mine:true,desc:v.desc});c.hist=Array(80).fill(c.mc);c.drift=.002;
    if(v.buy>0&&bal>=v.buy){bal-=v.buy;pos.push({id:'p'+Date.now(),cid:c.id,sol:v.buy,entry:c.mc,t0:Date.now(),tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0})}
    filter='all';pinned=c.id;renderTop();renderStack();renderAll();go('trade');setTimeout(toDeck,50);toast(`${v.tick} is live on the curve`)};
  nxt()});
const mkV=(id,name,tick,hue,mc,up,seed)=>{let q=seed,y=1;const r=()=>(q=q*16807%2147483647)/2147483647,hist=[];for(let i=0;i<60;i++){y*=Math.exp((r()-.5)*.09+(up?.012:-.012));hist.push(mc/y)}hist.reverse();const c={id,name,tick,hue,mc,hist,age:[41,12,73][seed%3],dev:[1.2,6.8,2.4][seed%3],top10:[18,44,22][seed%3],holders:[312,88,640][seed%3],trades:[],grad:false,mine:false,curve:[62,24,88][seed%3]};
  for(let i=0;i<7;i++)c.trades.push({i:6+Math.floor(r()*52),side:r()<.7==up?'b':'s',sol:+(.1+r()*1.2).toFixed(2),tr:Math.floor(r()*TR.length)});c.mc=hist[59];return c};
const VCS=[mkV('vA','Gravel Cat','GRVL',28,41200,1,7),mkV('vB','Wet Frog','WETF',140,12800,0,11),mkV('vC','Night Snail','SNAIL',260,63000,1,13)];
$('#vst').innerHTML=VCS.map((c,i)=>ticket(c,'').replace('<article class="tk ','<article style="z-index:'+(3-i)+'" id="'+c.id+'" class="tk ')).reverse().join('');
$('#vA .feed').innerHTML=[[2,'b','0.42'],[5,'b','1.10'],[9,'s','0.30']].map(([t,sd,a])=>`<div class="fb ${sd}"><img alt="" src="${PFP[t]}"><span>${TR[t]}</span><em>${sd==='b'?'+':'−'}${a}</em></div>`).join('');
const vDraw=()=>VCS.forEach(c=>drawPage($('#'+c.id),c,0));const roVst=new ResizeObserver(vDraw);roVst.observe($('#vst'));
const toDeck=()=>$('#deck').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
$('#ctaStart').onclick=toDeck;$('#ctaStart2').onclick=toDeck;
const bs=$('#bubSvg'),nodes=new Map();let bmode='mc',bW=0,bH=0,bVis=false,bRaf=0,bHov=null,bTipId=null;
function bubTargets(){
  bW=bs.clientWidth;bH=bs.clientHeight;if(!bW)return;
  const val=c=>bmode==='mc'?c.mc:bmode==='ch'?(Math.abs(chg(c))+4)**1.3:(curveOf(c)+6)**1.2;
  const list=[...coins].sort((a,b)=>val(b)-val(a)).slice(0,bW<520?16:28);
  const tot=list.reduce((a,c)=>a+val(c),0),k=Math.sqrt(bW*bH*.5/(Math.PI*tot)),rmax=Math.min(bH*.3,bW*.2);
  for(const c of list){let n=nodes.get(c.id);if(!n){n={id:c.id,x:bW/2+(rnd()-.5)*bW*.8,y:bH/2+(rnd()-.5)*bH*.6,vx:0,vy:0,r:2};nodes.set(c.id,n)}n.tr=Math.max(bW<520?17:22,Math.min(rmax,Math.sqrt(val(c))*k));n.keep=1}
  for(const [id,n] of nodes){if(!n.keep)nodes.delete(id);else n.keep=0}
}
function bubStep(){
  const a=[...nodes.values()];
  for(const n of a){n.r+=(n.tr-n.r)*.08;if(n.id===bHov){n.vx=n.vy=0;continue}n.vx+=(bW/2-n.x)*.00022+(rnd()-.5)*.04;n.vy+=(bH/2-n.y)*.0016+(rnd()-.5)*.04}
  for(let pass=0;pass<3;pass++)for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const p=a[i],q=a[j];let dx=q.x-p.x,dy=q.y-p.y;const d=Math.hypot(dx,dy)||1,m=p.r+q.r+7;if(d<m){const f=(m-d)/d*.5,wp=p.id===bHov?0:q.id===bHov?2:1;dx*=f;dy*=f;p.x-=dx*wp;p.y-=dy*wp;q.x+=dx*(2-wp);q.y+=dy*(2-wp)}}
  for(const n of a){n.vx*=.86;n.vy*=.86;n.x=Math.max(n.r+4,Math.min(bW-n.r-4,n.x+n.vx));n.y=Math.max(n.r+4,Math.min(bH-n.r-4,n.y+n.vy))}
}
function bubDraw(){
  const arr=[...nodes.values()].sort((a,b)=>(a.id===bHov)-(b.id===bHov));
  bs.innerHTML='<defs><radialGradient id="bgl" cx=".3" cy=".22" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="bsh" cx=".5" cy=".5" r=".5"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>'+arr.map(n=>{const c=byId(n.id);if(!c)return '';
    const g=chg(c),col=g>=0?'#2fd68a':'#ff6369',on=n.id===bHov,r=n.r*(on?1.07:1),op=Math.min(.62,.2+Math.abs(g)/110),cu=curveOf(c)/100,rr=Math.max(2,r-5),ci=6.2832*rr,fs=Math.max(10,Math.min(24,r*.3)),two=r>32;
    const lab=r>18?`<text y="${(two?-fs*.12:fs*.36).toFixed(1)}" style="font:800 ${fs.toFixed(0)}px Archivo,sans-serif">${esc(c.tick)}</text>${two?`<text class="m" y="${(fs*.95).toFixed(1)}" style="font-size:${Math.max(11,fs*.7).toFixed(0)}px;fill:${col}">${pct(g)}</text>`:''}${r>64?`<text class="m" y="${(fs*1.95).toFixed(1)}" style="font-size:12px">${fmt$(c.mc)}</text>`:''}`:'';
    return `<g transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})">${on?`<circle r="${(r+9).toFixed(1)}" fill="${col}" opacity=".16"/>`:''}<circle r="${r.toFixed(1)}" fill="#16161b"/><circle r="${r.toFixed(1)}" fill="${col}" fill-opacity="${op.toFixed(2)}"/><circle r="${r.toFixed(1)}" fill="url(#bsh)"/><circle r="${r.toFixed(1)}" fill="url(#bgl)"/>
    <circle r="${rr.toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="3"/><circle r="${rr.toFixed(1)}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(ci*cu).toFixed(1)} ${ci.toFixed(1)}" transform="rotate(-90)"/>
    ${pinned===n.id?`<circle r="${(r+5).toFixed(1)}" fill="none" stroke="#ffdf2b" stroke-width="2.5"/>`:''}${lab}</g>`}).join('');
  const tip=$('#btip'),n=bHov&&nodes.get(bHov),c=n&&byId(bHov);
  if(!c){tip.classList.remove('on');bTipId=null;return}
  const g=chg(c);tip.innerHTML=`<b>${esc(c.name)} <span>$${esc(c.tick)}</span></b><dl><div><dt>Market cap</dt><dd>${fmt$(c.mc)}</dd></div><div><dt>Change</dt><dd class="${cls(g)}">${pct(g)}</dd></div><div><dt>Curve</dt><dd>${c.grad?'Raydium pool':curveOf(c).toFixed(0)+'%'}</dd></div><div><dt>Age</dt><dd>${age(c.age)}</dd></div></dl><small>${seen.has(c.id)?'Already seen today':'Click to put it on top of your deck'}</small>`;
  const below=n.y-n.r-tip.offsetHeight-14<0;tip.style.left=Math.max(100,Math.min(bW-100,n.x))+'px';tip.style.top=(below?n.y+n.r+12:n.y-n.r-12)+'px';tip.style.transform=`translate(-50%,${below?'0':'-100%'})`;tip.classList.add('on');bTipId=bHov}
const bubAt=e=>{const r=bs.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,bd=1e9;for(const n of nodes.values()){const d=Math.hypot(n.x-x,n.y-y);if(d<n.r+3&&d<bd){bd=d;best=n.id}}return best};
bs.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const h=bubAt(e);if(h!==bHov){bHov=h;bs.style.cursor=h?'pointer':'';if(RM||!bRaf)bubDraw()}});
bs.addEventListener('pointerleave',()=>{if(bHov){bHov=null;if(RM||!bRaf)bubDraw()}});
function bubLoop(){bubStep();bubStep();bubStep();bubDraw();bRaf=bVis&&view==='trade'?requestAnimationFrame(bubLoop):0}
function bubKick(){if(RM){bubTargets();for(let i=0;i<220;i++)bubStep();bubDraw();return}if(!bRaf&&bVis&&view==='trade')bRaf=requestAnimationFrame(bubLoop)}
const ioB=new IntersectionObserver(e=>{bVis=e[0].isIntersecting;bubKick()});ioB.observe($('#bub'));
const roB=new ResizeObserver(()=>{bubTargets();if(RM)bubKick()});roB.observe(bs);
bs.addEventListener('pointerdown',e=>{const id=bubAt(e);if(!id)return;const c=byId(id);bHov=null;
  if(seen.has(c.id)){toast(`${c.tick} is already in your positions or history`);return}
  if(swipes>=S.budget){toast('Daily deck is used up.');return}
  pinned=c.id;checkin=false;renderStack();toDeck();toast(`${c.tick} is on top of your deck`)});
$('#bseg').addEventListener('click',e=>{const t=e.target.closest('[data-bm]');if(!t)return;bmode=t.dataset.bm;$('#bseg').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===t));bubTargets();bubKick()});

const tapeR=()=>{const h=[...coins].sort((a,b)=>b.mc-a.mc).slice(0,16).map(c=>`<span><b>${esc(c.tick)}</b>${fmt$(c.mc)} <i class="${cls(chg(c))}" style="font-style:normal">${pct(chg(c))}</i></span>`).join('');$('#tape').innerHTML=h+h};
const cl1=x=>Math.max(0,Math.min(1,x)),ez=x=>x<.5?2*x*x:1-((-2*x+2)**2)/2,sg=(t,a,b)=>cl1((t-a)/(b-a));
const VT=24,SC=[[0,4],[4,10],[10,14],[14,19],[19,24]];
const CAPS=[['No more feed','Hundreds of coins a minute become one card.'],['Swipe to decide','Right buys, left passes. Nothing else to juggle.'],['Exits already set','A stop-loss goes on with every buy. Add a take-profit if you want one.'],['A deck that ends','30 cards and 3 open trades. Then you are done.'],['Launch in one tap','Earn 0.5% of every trade on your coin.']];
const vA=$('#vA'),vB=$('#vB'),vC=$('#vC'),fing=$('#fing'),vt=$('#vt'),pLine=$('#pLine'),lc=$('#lc'),froll=$('#froll');
{const rows=NAMES.map(([n,t],i)=>{const h=(i*47)%360,g=(i*37)%90-40;return `<div class="vr"><span class="ico" style="background:hsl(${h} 40% 92%);color:hsl(${h} 45% 30%)">${t.slice(0,2)}</span><b>${n}</b><em class="num ${g>=0?'up':'dn'}">${g>=0?'+':''}${g}.${i%10}%</em></div>`}).join('');froll.innerHTML=rows+rows;
 $('#mPips').innerHTML='<i></i>'.repeat(30)}
const mPips=[...document.querySelectorAll('#mPips i')],mSlots=[...document.querySelectorAll('#mOpen i')];
const PD=Array.from({length:60},(_,i)=>{const x=i/59;return 1+.6*x**1.6+Math.sin(i*.8)*.04*(1-x)-(i>12&&i<24?.07*Math.sin((i-12)/12*Math.PI):0)});PD[59]=1.6;
const py=v=>148-(v-1)/.6*112;
pLine.setAttribute('points',PD.map((v,i)=>`${(10+i/59*240).toFixed(1)},${py(v).toFixed(1)}`).join(' '));
const pLen=pLine.getTotalLength(),lLen=lc.getTotalLength();pLine.style.strokeDasharray=pLen;lc.style.strokeDasharray=lLen;
let vt0=performance.now(),voff=0,vRaf=0,vVis=false,vIdx=-1;
function vScene(i){vIdx=i;const cap=$('#vcap');cap.querySelector('b').textContent=CAPS[i][0];cap.querySelector('span').textContent=CAPS[i][1];cap.classList.remove('sw');void cap.offsetWidth;cap.classList.add('sw');
  document.querySelectorAll('.stk').forEach(k=>k.classList.toggle('on',+k.dataset.s===i))}
function vf(t){
  const idx=SC.findIndex(([a,b])=>t>=a&&t<b);if(idx>=0&&idx!==vIdx)vScene(idx);
  // 0 feed: a frantic list that collapses into one card
  const fc=ez(sg(t,3.1,3.9)),sF=$('#scF');sF.style.opacity=sg(t,0,.3)*(1-fc);sF.style.transform=`scale(${1-.5*fc})`;sF.style.filter=fc>0&&fc<1?`blur(${(fc*6).toFixed(1)}px)`:'';
  froll.style.transform=`translateY(${-((t*(300+t*90))%(froll.scrollHeight/2||400)).toFixed(1)}px)`;$('#fN').textContent=Math.round(40+ez(sg(t,0,3.2))*272);
  // 1 swipe
  const d=t-4,sD=$('#scD');sD.style.opacity=sg(t,3.6,4.1)*(1-sg(t,9.7,10));sD.style.transform=`scale(${.82+.18*ez(sg(t,3.6,4.3))})`;
  const ax=d<1.8?ez(sg(d,.8,1.8))*70:70+ez(sg(d,1.8,2.3))*330;
  vA.style.transform=`translateX(${ax}px) rotate(${ax/16}deg)`;vA.querySelector('.stamp.b').style.opacity=cl1(ax/45);
  const bU=ez(sg(d,1.9,2.4)),bx=d<4.2?-ez(sg(d,3.2,4.2))*70:-70-ez(sg(d,4.2,4.7))*330;
  vB.style.transform=`translate(${bx}px,${(1-bU)*9}px) scale(${.95+.05*bU}) rotate(${bx/16}deg)`;vB.querySelector('.stamp.p').style.opacity=cl1(-bx/45);
  const cU=ez(sg(d,4.3,4.8));vC.style.transform=`translateY(${(1-bU)*9+(1-cU)*9}px) scale(${.9+.05*bU+.05*cU})`;
  let fo=0,fx=0;if(d>0&&d<3){fo=sg(d,.4,.7)*(1-sg(d,1.8,2.1));fx=ax}else if(d>=3&&d<5){fo=sg(d,2.8,3.1)*(1-sg(d,4.2,4.5));fx=bx}
  fing.style.opacity=fo;fing.style.transform=`translateX(${fx}px) scale(${1-.15*(fo>.9?1:0)})`;
  $('#vBuy').style.transform=`scale(${1+.14*Math.sin(Math.PI*sg(d,1.8,2.2))})`;$('#vPass').style.transform=`scale(${1+.14*Math.sin(Math.PI*sg(d,4.2,4.6))})`;
  vt.style.opacity=sg(d,2.1,2.35)*(1-sg(d,3.3,3.55));vt.style.transform=`translateY(${-(1-sg(d,2.1,2.35))*8}px)`;
  // 2 exits
  $('#scP').style.opacity=sg(t,10,10.3)*(1-sg(t,13.7,14));
  const p=ez(sg(t,10.3,12.6)),k=Math.round(p*59),v=PD[k];pLine.style.strokeDashoffset=pLen*(1-p);
  const pd=$('#pDot');pd.setAttribute('cx',10+k/59*240);pd.setAttribute('cy',py(v));
  const pp=$('#pPnl');pp.textContent=pct((v-1)*100);pp.className='vbig '+cls(v-1);
  const hit=sg(t,12.6,13.1),pb=$('#pBurst');pb.setAttribute('cx',250);pb.setAttribute('cy',py(1.6));pb.setAttribute('r',(6+hit*28).toFixed(1));pb.setAttribute('opacity',(t>12.6&&t<14?1-hit:0).toFixed(2));
  $('#pStat').textContent=t>12.6?'Take-profit hit · sold for +0.150 SOL':'Holding · exits set at buy';
  // 3 limits
  const m=t-14;$('#scM').style.opacity=sg(m,0,.3)*(1-sg(m,4.7,5));
  const n=Math.round(22+8*ez(sg(m,.4,2.3)));$('#mN').textContent=n;mPips.forEach((e,i)=>e.className=i<n?'on':'');
  const o=1+Math.floor(2*sg(m,.7,2.1)+.001);mSlots.forEach((e,i)=>e.className=i<o?'on':'');$('#mO').textContent=`${o} / 3`;
  const dn=ez(sg(m,2.5,3.1)),md=$('#mDone');md.style.opacity=dn;md.style.transform=`translateY(${(1-dn)*18}px) scale(${.9+.1*dn})`;$('#mShk').setAttribute('transform',`translate(0 ${(-6*(1-ez(sg(m,3,3.3)))).toFixed(1)})`);
  // 4 launch
  const l=t-19;$('#scL').style.opacity=sg(l,0,.3)*(1-sg(l,4.7,5));
  const q=ez(sg(l,.3,2.2)),pt=lc.getPointAtLength(q*lLen);lc.style.strokeDashoffset=lLen*(1-q);
  const ld=$('#lDot');ld.setAttribute('cx',pt.x);ld.setAttribute('cy',pt.y);$('#lPct').textContent='$'+(4*(1+2.162*q)**2).toFixed(1)+'K';
  const pool=ez(sg(l,2.2,2.7));$('#lPool').setAttribute('transform',`translate(226 52) scale(${pool})`);$('#lPoolT').setAttribute('opacity',pool);
  $('#lStat').textContent=l>2.9?`Your creator fees: ${(ez(sg(l,2.9,4.4))*.425).toFixed(3)} SOL`:l>2.2?'Migrated to a Raydium pool':'Bonding curve filling';
  document.querySelectorAll('#chips .chip').forEach((c,i)=>{const[a,b]=SC[i];c.querySelector('b').style.width=sg(t,a,b)*100+'%';c.classList.toggle('on',t>=a&&t<b)});
}
const vtime=now=>((((now-vt0)/1000+voff)%VT)+VT)%VT;
function vLoop(now){vf(vtime(now));vRaf=vVis&&view==='trade'&&!document.hidden?requestAnimationFrame(vLoop):0}
function vKick(){if(RM){vf(5.6);return}if(!vRaf&&vVis&&view==='trade'&&!document.hidden)vRaf=requestAnimationFrame(vLoop)}
const ioV=new IntersectionObserver(e=>{vVis=e[0].isIntersecting;vKick()});ioV.observe($('#player'));
document.addEventListener('visibilitychange',vKick);
$('#chips').addEventListener('click',e=>{const c=e.target.closest('[data-sc]');if(!c)return;const a=SC[+c.dataset.sc][0];voff=a-(performance.now()-vt0)/1000;if(RM)vf(a+2.4)});
{
const A0=(r,i,ring)=>`<circle r="${r+1.8}" fill="${ring}"/><image href="${avU(i)}" x="${-r}" y="${-r}" width="${2*r}" height="${2*r}"/>`;
const pop=(x,y,inner,t,e=.94)=>`<g transform="translate(${x} ${y})"><g>${RM?'':`<animateTransform attributeName="transform" type="scale" values="0;0;1.25;1;1;0" keyTimes="0;${t};${(t+.04).toFixed(3)};${(t+.07).toFixed(3)};${e};1" dur="6s" repeatCount="indefinite"/>`}${inner}</g></g>`;
const an=(a,v,kt)=>RM?'':`<animate attributeName="${a}" values="${v}" keyTimes="${kt}" dur="6s" repeatCount="indefinite"/>`;
const card=(x,y,w,h,col)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#0f0f12"/><polyline points="${Array.from({length:9},(_,i)=>`${x+6+i*(w-12)/8},${(y+h*.55-(col===UP?i*2.6:-i*1.6)+Math.sin(i*1.7)*4).toFixed(1)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2"/><rect x="${x+8}" y="${y+h-22}" width="${w*.5}" height="6" rx="3" fill="#fff"/><rect x="${x+8}" y="${y+h-12}" width="${w*.32}" height="4" rx="2" fill="#fff" opacity=".4"/>`;
const s1=`<svg viewBox="0 0 240 150" class="anim" aria-hidden="true"><g transform="translate(6 4) scale(.94)" opacity=".55">${card(84,12,72,98,DN)}</g>
  <g class="hw1f">${card(82,10,76,100,UP)}<g transform="translate(118 50)">${A0(6,3,UP)}</g><g transform="translate(140 42)">${A0(5,8,UP)}</g>
  <g class="hw1b"><rect x="88" y="18" width="40" height="20" rx="4" fill="none" stroke="${UP}" stroke-width="2.5" transform="rotate(-14 108 28)"/><text x="108" y="33" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="800" font-size="13" fill="${UP}" transform="rotate(-14 108 28)">BUY</text></g>
  <g class="hw1p"><rect x="110" y="18" width="44" height="20" rx="4" fill="none" stroke="${DN}" stroke-width="2.5" transform="rotate(14 132 28)"/><text x="132" y="33" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="800" font-size="13" fill="${DN}" transform="rotate(14 132 28)">PASS</text></g></g>
  <g class="hw1u"><rect x="160" y="70" width="62" height="20" rx="10" fill="var(--ink)"/><g transform="translate(170 80)">${A0(7,-1,'var(--ink)')}</g><text x="182" y="85" font-size="13" fill="${UP}" font-family="Geist Mono,monospace">+0.25</text></g>
  <g class="hw1x"><circle cx="98" cy="132" r="12" fill="var(--bg)" stroke="var(--line)"/><path d="M94 128l8 8m0-8-8 8" stroke="#ff4f5e" stroke-width="2.4" stroke-linecap="round"/></g>
  <circle cx="120" cy="132" r="8" fill="var(--bg)" stroke="var(--line)"/><path d="M120 127.5l1.4 2.9 3.1.5-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.5z" fill="#3a8dff"/>
  <g class="hw1h"><circle cx="142" cy="132" r="12" fill="var(--bg)" stroke="var(--line)"/><path d="M143.5 125l-6 8h4l-1 6 6.5-8h-4z" fill="#12b874"/></g></svg>`;
const P2=Array.from({length:30},(_,i)=>{const x=i/29;return [18+x*172,92-x**1.5*64+Math.sin(i*1.3)*5*(1-x)]});P2[29]=[190,28];
const pp=P2.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ');
const s2=`<svg viewBox="0 0 240 150" class="anim" aria-hidden="true"><defs><linearGradient id="hw2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${UP}" stop-opacity=".45"/><stop offset="1" stop-color="${UP}" stop-opacity="0"/></linearGradient><clipPath id="hw2c"><rect x="0" y="0" height="150" width="${RM?240:0}">${an('width','0;196;196;0','0;.62;.96;1')}</rect></clipPath></defs>
  <line x1="12" x2="228" y1="28" y2="28" stroke="${UP}" stroke-dasharray="4 4"/><text x="228" y="20" text-anchor="end" font-size="13" fill="${UP}" font-family="Geist Mono,monospace">TP +60%</text>
  <line x1="12" x2="228" y1="118" y2="118" stroke="${DN}" stroke-dasharray="4 4"/><text x="228" y="136" text-anchor="end" font-size="13" fill="${DN}" font-family="Geist Mono,monospace">SL −25%</text>
  <line x1="12" x2="228" y1="92" y2="92" stroke="var(--line)"/>
  <g clip-path="url(#hw2c)"><path d="M18,118 L${pp.replace(/ /g,' L')} L190,118Z" fill="url(#hw2g)"/><polyline points="${pp}" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/></g>
  ${pop(18,92,A0(7,-1,UP),.02)}${[[7,1,UP],[13,5,UP],[18,9,DN],[23,12,UP]].map(([k,i,cc])=>pop(P2[k][0],P2[k][1]-12,A0(6,i,cc),+(.02+k/29*.6).toFixed(3))).join('')}
  <circle cx="190" cy="28" r="0" fill="none" stroke="${UP}" stroke-width="2">${an('r','0;0;24;24','0;.63;.76;1')}${an('opacity','0;1;0;0','0;.63;.76;1')}</circle>
  ${pop(150,52,`<rect x="-34" y="-12" width="68" height="24" rx="12" fill="${UP}"/><text y="4.5" text-anchor="middle" font-size="13" font-weight="600" fill="#04140c" font-family="Geist,sans-serif">Sold +60%</text>`,.64)}</svg>`;
const s3=`<svg viewBox="0 0 240 150" class="anim" aria-hidden="true">${Array.from({length:10},(_,i)=>{const x=16+i*21,t=+(.04+i*.055).toFixed(3);return `<rect x="${x}" y="16" width="16" height="22" rx="4" fill="var(--line)"/><rect x="${x}" y="16" width="16" height="22" rx="4" fill="var(--ink)" opacity="${RM?1:0}">${an('opacity','0;0;1;1;0',`0;${t};${(t+.02).toFixed(3)};.95;1`)}</rect>`}).join('')}
  <text x="16" y="60" font-size="13" fill="var(--mute)" font-family="Geist,sans-serif" opacity="${RM?0:1}">${an('opacity','1;1;0;0;1','0;.58;.6;.97;1')}Dealing today's deck</text>
  <text x="16" y="60" font-size="13" fill="var(--ink)" font-weight="600" font-family="Geist,sans-serif" opacity="${RM?1:0}">${an('opacity','0;0;1;1;0','0;.6;.62;.95;1')}Done for today, 10 / 10</text>
  ${[0,1,2].map(i=>pop(28+i*22,92,A0(9,[2,6,11][i],UP),+(.08+i*.1).toFixed(2))).join('')}
  ${pop(98,92,`<circle r="11" fill="var(--bg)" stroke="${DN}" stroke-width="2" stroke-dasharray="3 3"/><path d="M-4-4l8 8m0-8-8 8" stroke="${DN}" stroke-width="2" stroke-linecap="round"/>`,.4,.56)}
  <text x="16" y="126" font-size="13" fill="var(--mute)" font-family="Geist Mono,monospace">3 / 3 open</text>
  ${pop(160,92,`<rect x="-44" y="-13" width="88" height="26" rx="13" fill="var(--ink)"/><text y="4.5" text-anchor="middle" font-size="13" fill="var(--bg)" font-family="Geist,sans-serif">Still on plan?</text>`,.3,.5)}
  <g transform="translate(200 100)"><g class="hw3s"><path d="M-8 0v-7a8 8 0 0 1 16 0v7" fill="none" stroke="var(--ink)" stroke-width="2.4"/></g><rect x="-13" y="-1" width="26" height="22" rx="5" fill="var(--ink)"/><circle cy="9" r="2.5" fill="var(--bg)"/></g></svg>`;
const bz=u=>{const a=[16,132],b=[80,130],c2=[140,106],d=[180,38],m=1-u;return [m**3*a[0]+3*m*m*u*b[0]+3*m*u*u*c2[0]+u**3*d[0],m**3*a[1]+3*m*m*u*b[1]+3*m*u*u*c2[1]+u**3*d[1]]};
const s4=`<svg viewBox="0 0 240 150" class="anim" aria-hidden="true"><path d="M16 132C80 130 140 106 180 38" fill="none" stroke="var(--line)" stroke-width="3"/>
  <path d="M16 132C80 130 140 106 180 38" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-dasharray="260" stroke-dashoffset="${RM?0:260}">${an('stroke-dashoffset','260;0;0;260','0;.66;.96;1')}</path>
  ${[.15,.3,.45,.6,.78].map((u,i)=>{const[x,y]=bz(u);return pop(x.toFixed(1),(y-14).toFixed(1),A0(7,[1,4,7,10,13][i],UP),+(u*.66).toFixed(3))}).join('')}
  ${RM?'':`<circle r="5" fill="${UP}"><animateMotion dur="6s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.66;1" calcMode="linear" path="M16 132C80 130 140 106 180 38"/></circle>`}
  <circle cx="200" cy="38" r="16" fill="none" stroke="${UP}" stroke-width="2" opacity="0">${an('r','16;16;34;34','0;.7;.86;1')}${an('opacity','0;0;.9;0','0;.7;.71;.86')}</circle>
  ${pop(200,38,`<circle r="16" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.4"/><circle r="6" fill="var(--ink)"/>`,.68)}
  ${pop(226,72,`<text text-anchor="end" font-size="13" font-weight="600" fill="var(--ink)" font-family="Geist,sans-serif">Raydium pool</text>`,.72)}
  <rect x="16" y="142" width="120" height="4" rx="2" fill="var(--line)"/><rect x="16" y="142" width="${RM?120:0}" height="4" rx="2" fill="${UP}">${an('width','0;120;120;0','0;.66;.96;1')}</rect></svg>`;
const ST=[[s1,'Swipe','Right buys at your preset size. Left passes. Up saves it to your watchlist. Made a mistake? Undo brings back the last pass.'],[s2,'Exits set at buy','A stop-loss goes on with every buy, and a take-profit if you switch it on. You see who else is buying and selling, and the trade closes itself.'],[s3,'Limits built in','A daily deck, a cap on open trades, a hold lock and check-ins. That is what stops you hopping from coin to coin.'],[s4,'Launch on Raydium','Buyers fill a Raydium LaunchLab bonding curve. When it is full, liquidity moves to a Raydium pool on its own.']];
$('#steps').innerHTML=ST.map(([g,h,p],i)=>`<div class="step">${g}<small>0${i+1}</small><h4>${h}</h4><p>${p}</p></div>`).join('');
}
function renderHead(){$('#hBal').textContent=LIVE&&!chain.address()?'—':bal.toFixed(LIVE?3:2);$('#hOpen').textContent=`${pos.length}/${S.maxOpen}`}
let gsort='likes';
function renderGrid(){const el=$('#agrid');if(!el)return;const L=[...coins].filter(c=>c.live||!LIVE);
  L.sort(gsort==='new'?(a,b)=>a.age-b.age:gsort==='mc'?(a,b)=>b.mc-a.mc:(a,b)=>(b.likes||0)-(a.likes||0)||b.mc-a.mc);
  $('#agn').textContent=L.length?L.length:'';
  el.innerHTML=L.length?L.map(c=>{const g=chg(c),h=c.hist,mn=Math.min(...h),mx=Math.max(...h),sp=h.map((v,i)=>`${(i/(h.length-1)*200).toFixed(1)},${(46-(v-mn)/((mx-mn)||1)*40).toFixed(1)}`).join(' '),w=swiped.get(c.id),n=c.likes||0;
    return `<button class="ac" type="button" data-view="${esc(c.id)}"><span class="ac-h"><span class="pf"${c.img?'':` style="background:hsl(${c.hue} 55% 34%)"`}>${c.img?`<img src="${esc(c.img)}" alt="" loading="lazy">`:esc((c.tick||'').slice(0,2))}</span><span class="ac-n"><b>${esc(c.name)}</b><small>$${esc(c.tick)} · ${age(c.age)}</small></span>${w?`<span class="sch ${({r:'b',l:'p',u:'s'})[w.d]}">${({r:'Bought',l:'Passed',u:'Saved'})[w.d]}</span>`:''}</span>
    <svg viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true"><polyline points="${sp}" fill="none" stroke="${g>=0?UP:DN}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
    <span class="ac-m"><b class="num">${fmt$(c.mc)}</b><span class="num ${cls(g)}">${pct(g)}</span><span class="ac-c">${c.grad?'Raydium pool':'Curve '+curveOf(c).toFixed(0)+'%'}</span></span>
    <span class="ac-f"><span class="lk"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/></svg><b class="num">${n}</b> ${n===1?'like':'likes'}</span><span class="ps num">${c.passes||0} passed</span></span></button>`}).join(''):'<p class="note">No coins yet. Launches show up here.</p>'}
function renderAll(){renderGrid();renderHead();renderPace();renderSide();if(view==='positions')renderPos();if(view==='profile'){renderProfKpis();if(ptab==='activity'&&!document.activeElement?.closest?.('#ptab'))drawPnl()}}
const I=(d)=>`<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const NAV=[['trade','Trade',I('<rect x="4" y="3" width="10" height="14" rx="2"/><path d="M16.5 6v9.5a2 2 0 0 1-2 2H7"/>')],['positions','Positions',I('<path d="M3 17h14M6 13V9M10 13V5M14 13V8"/>')],['launch','Launch',I('<path d="M10 3v14M3 10h14"/>')],['docs','Docs',I('<path d="M5 3h7l3 3v11H5z"/><path d="M8 9h4M8 12h4"/>')],['profile','Profile',I('<circle cx="10" cy="7" r="3"/><path d="M4 17a6 6 0 0 1 12 0"/>')]];
function navInd(){const nv=$('#nav'),b=nv.querySelector('[aria-current]'),i=nv.querySelector('.ind');if(!i)return;if(!b){i.style.opacity=0;return}const pad=Math.min(12,b.offsetWidth*.22);i.style.opacity=1;i.style.width=b.offsetWidth-pad*2+'px';i.style.transform=`translateX(${b.offsetLeft+pad}px)`}
addEventListener('resize',navInd);document.fonts?.ready?.then(navInd);
const TITLES={trade:'Rizz · Swipe right on your next coin',positions:'Positions · Rizz',launch:'Launch a coin · Rizz',docs:'Docs · Rizz',profile:'Profile · Rizz',admin:'Platform · Rizz'};
const routeV=()=>{const p=location.hash.slice(1)||location.pathname.replace(/^\/+|\/+$/g,'')||'trade',m=/^coin\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(p);if(m){coinPage=m[1];pinned=m[1];seen.delete(m[1]);filter='all';return 'trade'}coinPage=null;return p};let coinPage=null;
function go(v,mode='push'){if(v==='settings'||v==='results'){if(v==='settings')ptab='limits';v='profile'}if(!NAV.some(n=>n[0]===v)&&v!=='admin')v='trade';view=v;document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));
  const nv=$('#nav');if(!nv.children.length)nv.innerHTML=NAV.map(([k,l,ic])=>`<button data-go="${k}">${ic}<span>${l}</span></button>`).join('')+'<i class="ind"></i>';
  nv.querySelectorAll('button').forEach(b=>b.dataset.go===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));navInd();
  {const path=v==='trade'?(coinPage&&mode!=='push'?'/coin/'+coinPage:'/'):'/'+v;if(mode==='push')coinPage=null;if(location.pathname!==path||location.hash)history[mode==='push'?'pushState':'replaceState'](null,'',path);document.title=TITLES[v]||'Rizz'}
  if(v==='positions')renderPos();if(v==='profile')renderProfile();if(v==='launch'){renderPrev();drawCurve()}if(v==='admin')renderAdmin();if(v==='trade'){bubKick();vKick()}$('main').scrollTop=0}
// a coin link opens on its card, not on the top of the page
setTimeout(()=>{if(coinPage)$('#stack')?.scrollIntoView({block:'center'})},900);
addEventListener('popstate',()=>go(routeV(),'replace'));addEventListener('hashchange',()=>{if(location.hash)go(routeV(),'replace')});
document.addEventListener('click',e=>{const b=e.target.closest('.ca[data-ca]');if(!b)return;e.preventDefault();e.stopPropagation();const v=b.dataset.ca,done=()=>{toast('Contract address copied');b.classList.add('ok');setTimeout(()=>b.classList.remove('ok'),1200)};
  (navigator.clipboard?navigator.clipboard.writeText(v):Promise.reject()).then(done).catch(()=>{const t=document.createElement('textarea');t.value=v;document.body.append(t);t.select();try{document.execCommand('copy');done()}catch(_){toast(v)}t.remove()})},true);
document.addEventListener('click',e=>{const a=e.target.closest('a[data-go]');if(a&&!e.metaKey&&!e.ctrlKey){e.preventDefault();go(a.dataset.go)}});
function tick(){
  if(!LIVE)for(const c of coins){c.mc=Math.max(800,c.mc*Math.exp(gauss()*c.vol+c.drift));c.hist.push(c.mc);c.hist.shift();c.age+=1/60;
    for(const t of c.trades)t.i--;c.trades=c.trades.filter(t=>t.i>=0);if(rnd()<.3){const t={i:c.hist.length-1,side:rnd()<.62?'b':'s',sol:+(.05+rnd()**2*1.8).toFixed(2),tr:Math.floor(rnd()*TR.length)};c.trades.push(t);spawnFloat(c,t)}
    if(!c.grad&&c.mc>=GRAD){c.grad=true;if(c.mine)toast(`${c.tick} migrated to a Raydium pool`)}
    if(rnd()<.02)c.holders+=Math.round(rnd()*6)}
  for(const p of [...pos]){if(p.hold)continue;const r=cur(p);if(p.tp&&r>=1+p.tp/100)close(p,'Take-profit');else if(p.sl&&r<=1-p.sl/100)close(p,'Stop-loss')}
  if(!LIVE&&rnd()<.04)mkCoin({age:0,mc:4000+rnd()*1500,holders:Math.round(5+rnd()*30)});
  if(!drag&&view==='trade'){for(const c of deck().slice(0,2)){const m=document.querySelector(`[data-mc="${c.id}"]`);if(!m)continue;{const nt=fmt$(c.mc);if(m.textContent!==nt&&!RM&&c._pm)m.animate([{color:c.mc>c._pm?'#2fd68a':'#ff6369'},{color:'#fff'}],{duration:800});m.textContent=nt;c._pm=c.mc}const h=document.querySelector(`[data-ch="${c.id}"]`);h.textContent=pct(chg(c));h.className='num '+cls(chg(c))}
    const te=$('#stack .tk.top');if(te&&cpage===0){drawPage(te,byId(te.dataset.id),0);if(hovT)placeTip(te)}}
  if(view==='trade'&&!drag)renderQueue();bubTargets();if(RM&&bVis)bubKick();if(Date.now()%3000<1000)tapeR();renderAll();
}
if(!LIVE){const c0=byId('c0');buy(c0,.25);$('#toasts').innerHTML='';pos[0].entry=c0.mc/1.18;pos[0].t0-=40000;
const c1=byId('c3');watch.push({cid:c1.id,at:c1.mc*1.12});seen.add('c0');seen.add('c3');swipes=4;
recent.push({cid:'c5',sol:.5,r:1.6,why:'Take-profit',t:Date.now()-900000});if(!stats.closed)stats={closed:1,wins:1,net:.3,best:60};}
tapeR();renderTop();renderStack();renderSets();go(routeV(),'replace');renderAll();
// hero headline: tickers flip through a chip, the last line rotates
(()=>{const tk=$('#hTk'),rot=$('#hRot');if(!tk||!rot||RM)return;const tt=tk.querySelector('.tkt'),tp=tk.querySelector('.tkp');
  const LINES=['next coin.','one card.','exits set.','no tabs.','then chill.'];let i=0,j=0,n=0;
  const pool=()=>{const live=coins.filter(c=>c.tick&&c.tick.length<=6);return live.length>=3?live.map(c=>[c.tick,chg(c)]):['WIF','DOGE','BONK','POPCAT','PEPE','MEW','PNUT','CAT','GIGA','FWOG','SHIB','MICHI'].map(t=>[t,null])};
  const flip=()=>{if(view!=='trade'||document.hidden)return;const p=pool(),[t,g]=p[i++%p.length];
    tk.style.width=tk.offsetWidth+'px';tt.innerHTML=[...'$'+t].map((ch,k)=>`<b style="--k:${k}">${esc(ch)}</b>`).join('');
    const np=tp.cloneNode();np.textContent=g==null||!isFinite(g)?'':pct(g);np.className='tkp'+(g<0?' dn':'');tp.replaceWith(np);
    tk.style.width='auto';const w=tk.offsetWidth;tk.style.width=tk.dataset.w||w+'px';tk.offsetWidth;tk.style.width=w+'px';tk.dataset.w=w+'px';
    if(++n%2===0){const old=tk.closest('h1').querySelector('.l3>span:not(.out)'),nw=document.createElement('span');nw.className='in';nw.textContent=LINES[++j%LINES.length];old.className='out';old.after(nw);setTimeout(()=>old.remove(),500)}};
  setTimeout(()=>{flip();setInterval(flip,1700)},1500)})();
setInterval(tick,1000);
// ================= live mode: wallet, real launches and trades on Raydium LaunchLab =================
var liveLoaded=false;
const errMsg=e=>{const m=String(e?.message||e||'Something went wrong');return /reject|denied|cancel|declin/i.test(m)?'Cancelled in your wallet':m.length>160?m.slice(0,157)+'…':m};
const posKey=()=>'rizz.pos.'+(chain.address()||'none');
function savePos(){if(!LIVE)return;try{localStorage.setItem(posKey(),JSON.stringify({pos:pos.map(({busy,...p})=>p),recent:recent.slice(0,60),watch:watch.slice(0,60)}))}catch(e){}}
function loadPos(){if(!LIVE)return;pos.length=0;recent.length=0;watch.length=0;try{const j=JSON.parse(localStorage.getItem(posKey())||'{}');pos.push(...(j.pos||[]));recent.push(...(j.recent||[]));watch.push(...(j.watch||[]))}catch(e){}renderAll()}
async function refreshBal(){if(!LIVE||!chain.address())return;try{bal=await chain.solBalance();renderHead()}catch(e){}}

let upcoming=[];
function resample(a,n){if(a.length===n)return a;const o=[];for(let i=0;i<n;i++){const x=i/(n-1)*(a.length-1),l=Math.floor(x),h=Math.min(a.length-1,l+1),f=x-l;o.push(a[l]*(1-f)+a[h]*f)}return o}
function mapCoin(a){
  const su=CFG.solUsd||150,sup=a.supply||1e9,mc=a.mcUsd||(a.priceSol||0)*sup*su;
  const k=(a.kline||[]).filter(x=>x.c>0).sort((x,y)=>x.t-y.t);let hist=k.map(x=>x.c*sup*su);
  if(hist.length<2)hist=[mc,mc];hist=resample(hist,60);hist[59]=mc;
  const t0=k.length>1?k[0].t:(a.createdAt||Date.now()-3600e3),span=Math.max(1,Date.now()-t0);
  const kI=t=>{if(k.length<2)return Math.round((t-t0)/span*59);let j=0;while(j<k.length-1&&k[j+1].t<=t)j++;const nx=k[j+1],f=nx?Math.max(0,Math.min(1,(t-k[j].t)/Math.max(1,nx.t-k[j].t))):0;return Math.round((j+f)/(k.length-1)*59)};
  const trades=[...(a.trades||[])].sort((x,y)=>x.t-y.t).slice(-60).map(t=>({i:Math.max(0,Math.min(59,kI(t.t))),side:t.side,sol:+(+t.sol).toFixed(3),tr:t.owner,sig:t.sig,ts:t.t}));
  return {id:a.mint,mint:a.mint,poolId:a.poolId,name:a.name||a.symbol,tick:a.symbol,mc,hist,holders:0,dev:a.devPct??0,top10:a.top10Pct??0,
    age:Math.max(0,(Date.now()-(a.createdAt||Date.now()))/60000),vol:.02,hue:hashN(a.mint)%360,img:a.image||null,
    mine:!!chain.address()&&a.creator===chain.address(),desc:a.description||'',grad:!!a.graduated,curve:a.curve,raised:a.raisedSol,src:a.src||'rizz',hot:a.src==='pump'?!!a.hot:true,
    volUsd:a.volumeUsd,likes:a.likes||0,passes:a.passes||0,saves:a.saves||0,trades,sigs:trades.map(t=>t.sig),live:true,creator:a.creator,hl:(a.holders||[]).map(h=>({p:h.pct,tr:h.owner,dev:h.dev?1:0}))};
}
async function loadLive(){
  try{
    const j=await (await fetch('/api/coins')).json();CFG.solUsd=j.solUsd||CFG.solUsd;
    const first=!liveLoaded;
    upcoming=j.upcoming||[];
    for(const a of j.coins||[]){const m=mapCoin(a),ex=byId(m.id);
      if(ex){const old=new Set(ex.sigs||[]);Object.assign(ex,m);if(!first)for(const t of m.trades)if(t.sig&&!old.has(t.sig))spawnFloat(ex,t)}
      else coins.push(m)}
    liveLoaded=true;
    if(first||!$('#stack .tk'))renderStack();
    bubTargets();tapeR();renderAll();
  }catch(e){console.warn('coins',e)}
}

async function liveBuy(c,amt){
  toast(`Approve the ${amt} SOL buy of ${c.tick} in your wallet`);
  try{
    const br=await chain.buy(c,amt,500,s=>{if(s==='sent')toast(`Buying ${c.tick}…`)});
    let tb={raw:'0'};for(let i=0;i<5&&tb.raw==='0';i++){tb=await chain.tokenBalance(c.mint).catch(()=>({raw:'0'}));if(tb.raw==='0')await sleep(1500)}
    pos.push({id:'p'+Date.now(),cid:c.id,sol:amt,entry:c.mc,t0:Date.now(),tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0});savePos();
    toast(`Bought ${c.tick} · ${exitTxt({tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0})}`,{type:'ok',href:'https://solscan.io/tx/'+br.sig});matchFx('BOUGHT');tally(c.mint,'r');refreshBal();renderAll();
  }catch(e){toast(errMsg(e),{type:'err'});seen.delete(c.id);swiped.delete(c.id);counted.delete(c.id);swipes=counted.size;pinned=c.id;renderStack();renderAll()}
}
async function liveSell(p,why){
  if(p.busy)return;if(why!=='Sold'&&p.snooze&&Date.now()<p.snooze)return;
  const c=byId(p.cid);if(!c)return;
  p.busy=true;
  try{
    const tb=await chain.tokenBalance(c.mint);
    if(tb.raw==='0'){pos.splice(pos.indexOf(p),1);savePos();toast(`No ${c.tick} left in this wallet`);return}
    toast(`${why}: approve selling ${c.tick} in your wallet`);
    const sr=await chain.sell(c,tb.raw,800,s=>{if(s==='sent')toast(`Selling ${c.tick}…`)});
    const r=cur(p),g=p.sol*(r-1);pos.splice(pos.indexOf(p),1);recent.unshift({cid:p.cid,sol:p.sol,r,why,t:Date.now()});
    stats.closed++;stats.net+=g;if(g>0){stats.wins++;streak++}else streak=0;stats.best=Math.max(stats.best,(r-1)*100);save();savePos();
    toast(`${why} · ${c.tick} about ${pct((r-1)*100)}`,{type:g>=0?'ok':'',href:'https://solscan.io/tx/'+sr.sig});refreshBal();
  }catch(e){toast(errMsg(e),{type:'err'});p.snooze=Date.now()+60000}
  finally{p.busy=false;renderAll()}
}
async function liveLaunch(v){
  if(!chain.address()){openWallet();return}
  if(!CFG.platformId||CFG.ready===false){toast('Launches are not open yet. The Rizz platform account still has to be created.',{type:'err'});return}
  const steps=['Saving image and details','Approve in your wallet','Confirming on Solana','Adding to the deck'];
  $('#ovh').textContent=`Launching ${v.tick}`;$('#ovl').innerHTML=steps.map(t=>`<li><i></i>${esc(t)}</li>`).join('')+'<li id="ovErr" style="display:none"></li>';$('#ov').classList.add('on');
  const li=[...document.querySelectorAll('#ovl li')].slice(0,4),set=k=>li.forEach((l,i)=>l.className=i<k?'ok':i===k?'run':'');
  try{
    set(0);const pair=chain.newMint();
    const r=await fetch('/api/metadata',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:v.name,symbol:v.tick,description:v.desc,twitter:v.x||'',mint:pair.publicKey.toBase58(),image:limg,creator:chain.address()})});
    const meta=await r.json();if(!r.ok)throw new Error(meta.error||'Upload failed');
    set(1);
    const res=await chain.launch({platformId:CFG.platformId,name:v.name,symbol:v.tick,uri:meta.uri,buySol:v.buy,solUsd:CFG.solUsd,pair},s=>{if(s==='sent')set(2)});
    set(3);
    await fetch('/api/launched',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({metaId:meta.id,mint:res.mint,poolId:res.poolId,signature:res.sig,creator:chain.address()})});
    await loadLive();
    if(v.buy>0){const c=byId(res.mint);if(c){pos.push({id:'p'+Date.now(),cid:c.id,sol:v.buy,entry:c.mc,t0:Date.now(),tp:S.tpOn?S.tp:0,sl:S.slOn?S.sl:0});savePos()}}
    set(4);await sleep(400);$('#ov').classList.remove('on');
    filter='all';pinned=res.mint;renderTop();renderStack();renderAll();go('trade');setTimeout(toDeck,50);toast(`${v.tick} is live on the curve`);refreshBal();
  }catch(e){const x=$('#ovErr');x.style.display='block';x.innerHTML=`<span style="color:var(--dn)">${esc(errMsg(e))}</span> <button class="sm" id="ovClose">Close</button>`;$('#ovClose').onclick=()=>$('#ov').classList.remove('on')}
}

// ----- wallet modal
function viewCard(id){const c=byId(id);if(!c)return;const w=swiped.get(id),p=pos.find(x=>x.cid===id),can=swipes<S.budget;
  modal(`<div class="cvbox">${ticket(c,'')}</div><div class="cvact">${w?`<span class="sch ${({r:'b',l:'p',u:'s'})[w.d]}">${({r:'Bought',l:'Passed',u:'Saved'})[w.d]}</span>`:''}${p?`<button class="sm" data-sell="${p.id}">Sell</button>`:''}<button class="sm cta2" data-pin="${esc(id)}" ${can?'':'disabled'}>${can?'Put back on the deck':'Deck is done for today'}</button></div>`);
  const el=$('#wm .tk');if(el)drawPage(el,c,0)}
document.addEventListener('click',e=>{if(e.target.closest('.ca'))return;const v=e.target.closest('[data-view]');if(v){viewCard(v.dataset.view);return}
  if(e.target.closest('[data-swl]')){const sl=$('#swl');if(sl&&sl.offsetParent)sl.scrollIntoView({behavior:RM?'auto':'smooth',block:'center'});else{pseg='swiped';document.querySelectorAll('#pseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k==='swiped'));go('positions');renderPos()}return}
  if(e.target.closest('#wm [data-pin],#wm [data-sell]'))$('#wm').classList.remove('on')});
document.addEventListener('click',e=>{const b=e.target.closest('#gseg button');if(!b)return;gsort=b.dataset.gs;document.querySelectorAll('#gseg button').forEach(x=>x.setAttribute('aria-pressed',x===b));renderGrid()});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.swr')){e.preventDefault();viewCard(e.target.dataset.view)}});
function modal(html){const m=$('#wm');m.querySelector('.wmb').innerHTML=html+'<button class="sm" id="wmX" style="margin-top:14px">Close</button>';m.classList.add('on');$('#wmX').onclick=()=>m.classList.remove('on')}
function openWallet(){
  if(!LIVE){modal(`<h3 class="ovh">Practice mode</h3><p class="mute">Switch to Live in the header to connect a wallet and trade with real SOL.</p>`);return}
  const a=chain.address();
  if(a){modal(`<h3 class="ovh">Wallet</h3><p class="num" style="overflow-wrap:anywhere">${esc(a)}</p><p class="mute">${esc(chain.walletName()||'')} · ${bal.toFixed(3)} SOL</p><button class="go" id="wDisc" style="width:100%">Disconnect</button>`);
    $('#wDisc').onclick=async()=>{await chain.disconnect();$('#wm').classList.remove('on')};return}
  const ws=chain.listWallets();
  modal(`<h3 class="ovh">Connect a wallet</h3>${ws.length?`<div class="wl">${ws.map((w,i)=>`<button data-wi="${i}"><img alt="" src="${esc(w.icon)}">${esc(w.name)}</button>`).join('')}</div>`:`<p class="mute">No Solana wallet found in this browser. Install <a href="https://phantom.com" target="_blank" rel="noopener">Phantom</a>, <a href="https://solflare.com" target="_blank" rel="noopener">Solflare</a> or <a href="https://backpack.app" target="_blank" rel="noopener">Backpack</a>, then reload. On a phone, open this site inside your wallet app's browser.</p>`}`);
  document.querySelectorAll('[data-wi]').forEach(b=>b.onclick=async()=>{try{await chain.connect(ws[+b.dataset.wi]);$('#wm').classList.remove('on')}catch(e){toast(errMsg(e),{type:'err'})}});
}
let lastAddr=null;
function walletUi(){const a=chain.address(),w=$('#wallet');w.classList.toggle('need',!a);w.innerHTML=a?`<img alt="" src="${addrAv(a)}">${esc(short(a))}`:'Connect wallet';
  for(const c of coins)if(c.live)c.mine=!!a&&c.creator===a;loadPos();refreshBal();renderHead();if(view==='profile')renderProfile();if(view==='admin')renderAdmin();
  if(a&&a!==lastAddr){let seenOnb=true;try{seenOnb=!!localStorage.getItem('rizz.onb.'+a);localStorage.setItem('rizz.onb.'+a,'1')}catch(e){}
    if(!seenOnb)setTimeout(()=>modal(`<h3 class="ovh">Set your limits</h3><p class="mute" style="margin:0 0 14px">Pick a pace before you start. These cap how many coins you see and hold, and set your exits.</p>${presetBtns()}<button class="sm" id="limTune">Fine-tune in Profile</button>`),120)}
  lastAddr=a}

// ----- creator fees (Limits page) and platform admin
async function renderFees(){const el=$('#fees');if(!el)return;
  if(!LIVE){el.innerHTML='<p class="note">Creator fees are paid in Live mode.</p>';return}
  if(!chain.address()){el.innerHTML='<p class="note">Connect a wallet to see creator fees from coins you launched.</p>';return}
  const owed=await chain.creatorFeesOwed();
  el.innerHTML=`<div class="set"><label>Creator fees to claim<small>0.5% of every curve trade on coins you launched</small></label><span></span><output>${owed.toFixed(4)} SOL</output></div><button class="sm" id="claimC" ${owed>0?'':'disabled'} style="margin-top:12px">Claim creator fees</button>`;
  $('#claimC').onclick=async()=>{try{toast('Approve the claim in your wallet');await chain.claimCreatorFees();toast('Creator fees claimed');renderFees();refreshBal()}catch(e){toast(errMsg(e),{type:'err'})}}}

async function renderAdmin(){const el=$('#adminBody');el.innerHTML='<p class="note">Loading platform…</p>';
  let p;try{p=await (await fetch('/api/platform')).json()}catch(e){el.innerHTML='<p class="note">Could not reach the server.</p>';return}
  const me=chain.address(),isAdmin=me&&me===p.admin;
  if(!p.configured){el.innerHTML='<p class="note">Set ADMIN_WALLET on the server to the wallet that will own the platform, then reload.</p>';return}
  const row=(k,v)=>`<tr><td class="mute">${k}</td><td class="num" style="overflow-wrap:anywhere">${v}</td></tr>`;
  if(!p.exists){
    let cfgs=[];try{cfgs=await (await fetch('/api/cpmm-configs')).json()}catch(e){}
    const opts=(Array.isArray(cfgs)?cfgs:[]).sort((a,b)=>a.tradeFeeRate-b.tradeFeeRate).map(c=>`<option value="${esc(c.id)}" ${c.tradeFeeRate===2500?'selected':''}>${(c.tradeFeeRate/1e4).toFixed(2)}% pool fee${c.creatorFeeRate?` (+${(c.creatorFeeRate/1e4).toFixed(2)}% creator)`:''}</option>`).join('');
    el.innerHTML=`<p>The platform account does not exist yet. Creating it is a one-time transaction from the admin wallet, paid in SOL.</p>
    <div class="scroll"><table>${row('Admin wallet',esc(p.admin))}${row('Platform ID (once created)',esc(p.platformId))}${row('Platform fee','0.75% of every curve buy and sell')}${row('Creator fee','0.5% of every curve buy and sell')}${row('LP at graduation','10% locked to the platform, 90% burned')}${row('Fee wallet','Admin wallet')}</table></div>
    <label style="margin-top:14px">Pool fee tier after graduation<select id="cpCfg" style="height:44px;border:1px solid var(--line);border-radius:9px;padding:0 10px;font-size:16px;background:var(--bg);color:var(--ink)">${opts||'<option value="">Could not load fee tiers</option>'}</select></label>
    ${isAdmin?'<button class="go" id="mkPlat" style="width:100%;margin-top:14px">Create the Rizz platform</button>':`<p class="note">Connect the admin wallet ${esc(p.admin.slice(0,4)+'…'+p.admin.slice(-4))} to create the platform.</p>`}`;
    if(isAdmin)$('#mkPlat').onclick=async()=>{const id=$('#cpCfg').value;if(!id){toast('Pick a pool fee tier');return}
      try{toast('Approve the platform transaction in your wallet');await chain.createPlatform({cpConfigId:id,name:'Rizz',web:location.origin,img:location.origin+'/logo.svg'});toast('Platform created');renderAdmin()}catch(e){toast(errMsg(e),{type:'err'})}};
    return}
  el.innerHTML=`<div class="scroll"><table>${row('Platform ID',esc(p.platformId))}${row('Name',esc(p.name))}${row('Platform fee',(p.feeRate/1e4).toFixed(2)+'%')}${row('Creator fee',(p.creatorFeeRate/1e4).toFixed(2)+'%')}${row('LP to platform at graduation',(p.platformScale/1e4).toFixed(0)+'%')}${row('Fee wallet',esc(p.claimWallet))}${row('Unclaimed platform fees',(p.unclaimedSol||0).toFixed(4)+' SOL')}</table></div>
    ${isAdmin?`<button class="go" id="claimP" style="width:100%;margin-top:14px" ${(p.unclaimedSol||0)>0?'':'disabled'}>Claim platform fees</button>`:'<p class="note">Connect the admin wallet to claim fees.</p>'}`;
  if(isAdmin&&$('#claimP'))$('#claimP').onclick=async()=>{try{toast('Approve the claim in your wallet');await chain.claimPlatformFees(p.platformId);toast('Platform fees claimed');renderAdmin()}catch(e){toast(errMsg(e),{type:'err'})}};
}

// ----- mode switch and boot
document.querySelectorAll('[data-mode]').forEach(b=>{b.setAttribute('aria-pressed',(b.dataset.mode==='live')===LIVE);b.onclick=()=>{try{localStorage.setItem('rizz.mode',b.dataset.mode)}catch(e){}location.reload()}});
document.body.classList.toggle('practice',!LIVE);
if(LIVE){
  bal=0;
  chain.onChange(walletUi);
  fetch('/api/config').then(r=>r.json()).then(j=>{Object.assign(CFG,j);loadLive();if(view==='launch'){renderPrev();drawCurve()}}).catch(()=>loadLive());
  fetch('/api/platform').then(r=>r.json()).then(p=>{CFG.ready=!!p.exists;const n=$('#lNote');if(n)n.hidden=CFG.ready}).catch(()=>{});
  setInterval(loadLive,5000);setInterval(refreshBal,20000);
  const tryAuto=()=>chain.autoConnect().then(a=>{if(a)walletUi()});tryAuto();chain.onWalletsRegistered(()=>{if(!chain.address())tryAuto()});
  walletUi();
}

if(!LIVE){const w=$('#wallet');w.textContent='Profile'}
const roP=new ResizeObserver(()=>drawPnl());roP.observe($('#profBody'));

// ----- page motion: hero parallax, scroll reveals, pulse-feed demo
{const hb=$('.hband');if(hb&&!RM&&matchMedia('(hover:hover)').matches)hb.addEventListener('pointermove',e=>{const r=hb.getBoundingClientRect();hb.style.setProperty('--mx',((e.clientX-r.left)/r.width-.5).toFixed(3));hb.style.setProperty('--my',((e.clientY-r.top)/r.height-.5).toFixed(3))});
 const vr=$('#vroll');if(vr){const rows=NAMES.concat(NAMES.slice(0,6)).map(([n,t],i)=>{const h=(i*47)%360,g=(i*37)%90-40;return `<div class="vr"><span class="ico" style="background:hsl(${h} 40% 92%);color:hsl(${h} 45% 30%)">${t.slice(0,2)}</span><b>${n}</b><span class="num">$${4+(i*13)%60}.${i%10}K</span><em class="num ${g>=0?'up':'dn'}" style="animation-delay:${-(i%7)*.13}s">${g>=0?'+':''}${g}.${i%10}%</em></div>`}).join('');vr.innerHTML=rows+rows}
 if(!RM&&'IntersectionObserver' in window){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{root:$('main'),rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('.band .shd,.bub,.step,.vp,.ftin').forEach((el,i)=>{el.classList.add('rv');el.style.transitionDelay=(el.matches('.step,.vp')?(i%2)*90:0)+'ms';io.observe(el)})}}
