/* Zoro Trading live terminal - REAL market data only (Binance public API + WebSocket). No fake or simulated prices. */
(function(){
"use strict";
var HOSTS=[
 {rest:"https://api.binance.com",ws:"wss://stream.binance.com:9443"},
 {rest:"https://data-api.binance.vision",ws:"wss://data-stream.binance.vision"}
];
var SYMS=[["XAUUSDT","Gold XAU/USD",1],["BTCUSDT","Bitcoin"],["ETHUSDT","Ethereum"],["SOLUSDT","Solana"],["BNBUSDT","BNB"],["XRPUSDT","XRP"]];
var TFS=["1m","5m","15m","1h","4h","1d"];
var UP="#18c48f",DN="#ff5470",UPA="rgba(24,196,143,.35)",DNA="rgba(255,84,112,.35)";
var off=-new Date().getTimezoneOffset()*60; /* show candles in your local time */
var S=null;
/* ---------- plans: edit prices and contact link here ---------- */
var PLANS={
 normal:{n:"Normal",cls:"n",price:"Free",feat:["3 signals per day","Live chart, indicators and news","Live buy / sell analysis","Trade plans: locked (Pro and VIP only)"]},
 pro:{n:"Pro",cls:"p",price:"$9 / month",feat:["15 signals per day","Trade plans: entry, TP and SL","Everything in Normal"]},
 vip:{n:"VIP",cls:"v",price:"$29 / month",feat:["Unlimited signals every day","Trade plans: entry, TP and SL","Everything in Pro"]}
};
var BILL={contact:"https://t.me/YOUR_TELEGRAM",pay:"ABA, Wing or KHQR"};
function $(s){return S&&S.el.querySelector(s)}
function fmt(n,p){return Number(n).toLocaleString(undefined,{minimumFractionDigits:p,maximumFractionDigits:p})}
function prec(p){return p>=100?2:p>=1?4:5}
function name(sym){for(var i=0;i<SYMS.length;i++)if(SYMS[i][0]===sym)return SYMS[i][1];return sym}

function ema(cs,n){var k=2/(n+1),out=[],e=null;for(var i=0;i<cs.length;i++){e=e===null?cs[i].close:cs[i].close*k+e*(1-k);if(i>=n-1)out.push({time:cs[i].time,value:e})}return out}

/* ---------- signal engine: transparent rules on real candles (no guarantees) ---------- */
var SKEY="orbit:signals";
function gsig(){try{return JSON.parse(localStorage.getItem(SKEY)||"[]")}catch(e){return []}}
function ssig(l){try{localStorage.setItem(SKEY,JSON.stringify(l))}catch(e){}}
function ea(v,n){var k=2/(n+1),o=[],e=v[0];for(var i=0;i<v.length;i++){e=i?v[i]*k+e*(1-k):v[0];o.push(e)}return o}
function rsiF(c,n){var g=0,l=0,i,d;for(i=1;i<=n;i++){d=c[i]-c[i-1];d>0?g+=d:l-=d}g/=n;l/=n;for(i=n+1;i<c.length;i++){d=c[i]-c[i-1];g=(g*(n-1)+(d>0?d:0))/n;l=(l*(n-1)+(d<0?-d:0))/n}return l===0?100:100-100/(1+g/l)}
function atrF(cs,n){var s=0;for(var i=cs.length-n;i<cs.length;i++){var a=cs[i],p=cs[i-1].close;s+=Math.max(a.high-a.low,Math.abs(a.high-p),Math.abs(a.low-p))}return s/n}
function analyze(cs){
 var c=cs.map(function(x){return x.close}),n=c.length,p=c[n-1],R=[],s=0;
 function chk(v,u,d,f){s+=v;R.push({v:v,t:v>0?u:v<0?d:f})}
 var e20=ea(c,20)[n-1],e50=ea(c,50)[n-1],e200=ea(c,200)[n-1];
 chk(p>e20&&e20>e50?1:p<e20&&e20<e50?-1:0,"Price above EMA20 and EMA50 (short-term uptrend)","Price below EMA20 and EMA50 (short-term downtrend)","Short-term trend is mixed");
 chk(e50>e200?1:-1,"EMA50 above EMA200 (bigger trend up)","EMA50 below EMA200 (bigger trend down)","");
 var e12=ea(c,12),e26=ea(c,26),m=e12.map(function(x,i){return x-e26[i]}),sg=ea(m,9),h=m[n-1]-sg[n-1],h1=m[n-2]-sg[n-2];
 chk(h>0&&h>=h1*0.9?1:h<0&&h<=h1*0.9?-1:0,"MACD momentum rising","MACD momentum falling","MACD momentum flat");
 var r=rsiF(c,14);
 chk(r>=80?-1:r<=20?1:r>52?1:r<48?-1:0,r<=20?"RSI "+r.toFixed(0)+": oversold, bounce likely":r>52&&r<80?"RSI "+r.toFixed(0)+": bullish momentum":"RSI "+r.toFixed(0)+": "+(r>=80?"overbought, pullback risk":"bearish momentum"),r>=80?"RSI "+r.toFixed(0)+": overbought, pullback risk":"RSI "+r.toFixed(0)+": bearish momentum","RSI "+r.toFixed(0)+": neutral");
 var hi=-1e18,lo=1e18;for(var i=n-21;i<n-1;i++){hi=Math.max(hi,cs[i].high);lo=Math.min(lo,cs[i].low)}
 chk(p>hi?1:p<lo?-1:0,"Broke above the last 20-candle high","Broke below the last 20-candle low","Price inside the 20-candle range");
 var a=atrF(cs,14),dir=s>=4?"BUY":s<=-4?"SELL":null,risk=1.5*a,k=dir==="BUY"?1:-1;
 return{dir:dir,score:Math.abs(s),R:R,entry:p,sl:p-k*risk,tp1:p+k*1.5*risk,tp2:p+k*3*risk,sym:S.sym,tf:S.tf,t:Date.now()};
}
function active(sym){return gsig().filter(function(g){return g.sym===sym&&g.status==="active"})[0]}
function track(sym,price){trackPlans(sym,price);
 var l=gsig(),ch=false;
 l.forEach(function(g){if(g.status!=="active"||g.sym!==sym)return;var b=g.dir==="BUY";
  if(b?price<=g.sl:price>=g.sl){g.status="SL hit";g.closed=Date.now();ch=true}
  else if(b?price>=g.tp1:price<=g.tp1){g.status="TP hit";g.closed=Date.now();ch=true}});
 if(ch){ssig(l);drawActive();cards();sgPage()}
}
function clearLines(){(S.lines||[]).forEach(function(x){try{S.candle.removePriceLine(x)}catch(e){}});S.lines=[]}
function drawActive(){
 if(!S||!S.candle)return;clearLines();
 var g=active(S.sym),q=livePlan(S.sym),L=function(t,v,c,ls,w){S.lines.push(S.candle.createPriceLine({price:v,color:c,lineWidth:w||1,lineStyle:ls,axisLabelVisible:true,title:t}))};
 if(g)[["Entry",g.entry,"#7c5cff"],["SL",g.sl,DN],["TP1",g.tp1,UP],["TP2",g.tp2,UP]].forEach(function(x){L(g.dir+" "+x[0],x[1],x[2],2)});
 if(q){var w=q.status==="waiting";[["Entry",q.entry,"#b9a6ff"],["SL",q.sl,DN],["TP1",q.tp1,UP],["TP2",q.tp2,UP]].forEach(function(x){var en=x[0]==="Entry";L("PLAN "+q.dir+" "+x[0]+(en&&w?" (wait)":""),x[1],x[2],en&&w?3:2,en?2:1)})}
 planMarks();
}
function limitMsg(i,pl){
 S.pl=i;planUI();var f=$("#tm-sig2"),pf=$("#tm-plan2"),m="You used all "+i.limit+" signals for today on the "+PLANS[i.plan].n+" plan. Upgrade for more, or try again after the daily reset.";
 if(pl){S.plan={err:m};planUIs();if(pf)pf.hidden=false;if(f)f.hidden=true}else{S.sig={err:m,upg:1};sigUI();if(f)f.hidden=false;if(pf)pf.hidden=true}
}
/* one Generate = one result. A daily use is cut ONLY when the AI gives a signal with entry, stop loss and take profit. WAIT / no plan is free. */
async function genRun(){
 if(!S)return;
 if(!S.cs||S.cs.length<210){S.sig={err:"Waiting for enough live candles. Try again in a moment."};return sigUI()}
 var P=S.pl;if(P&&P.limit!==null&&P.used>=P.limit)return limitMsg(P,0);
 var r=analyze(S.cs);S.sig=r;
 if(r.dir){
  if(active(S.sym))r.dup=1;
  else{
   if(S.H.api){try{S.pl=await S.H.api("use","POST",{});planUI()}catch(e){if(!S)return;if(e.data&&e.data.plan)return limitMsg(e.data,0);if(S.H.toast)S.H.toast(e.message,"bad");return}}
   if(!S)return;var l=gsig();r.id=Date.now();r.status="active";l.push(r);ssig(l);r.cut=1;
  }
 }
 drawActive();sigUI();cards();sgPage();
 var f=$("#tm-sig2");if(f&&r.dir)f.hidden=false;var pf=$("#tm-plan2");if(pf&&r.dir)pf.hidden=true;
}
/* ---------- trade plans (Pro and VIP only). A PLAN waits for its entry price: it is not a live trade ---------- */
var PKEY="orbit:plans",PTTL=24*36e5,STL={waiting:"Waiting for entry",entered:"Entered (active)","TP hit":"TP hit","SL hit":"SL hit",missed:"Missed (no entry)",expired:"Expired"};
function gpl(){try{return JSON.parse(localStorage.getItem(PKEY)||"[]")}catch(e){return[]}}
function spl(l){try{localStorage.setItem(PKEY,JSON.stringify(l))}catch(e){}}
function canPlan(){return !!(S&&S.pl&&(S.pl.plan==="pro"||S.pl.plan==="vip"))}
function livePlan(sym){return gpl().filter(function(g){return g.sym===sym&&(g.status==="waiting"||g.status==="entered")})[0]}
/* BUY/SELL when at least 3 of 5 checks agree. The entry is a limit 0.6 ATR away from the price, so you wait for it instead of chasing. */
function mkPlan(cs){
 var r=analyze(cs),s=0;r.R.forEach(function(x){s+=x.v});
 var p=cs[cs.length-1].close,a=atrF(cs,14),dir=s>=3?"BUY":s<=-3?"SELL":null,k=dir==="BUY"?1:-1;
 var o={dir:dir,score:Math.abs(s),R:r.R,sym:S.sym,tf:S.tf,t:Date.now(),price:p};
 if(dir){var e=p-k*0.6*a,risk=1.5*a;o.entry=e;o.sl=e-k*risk;o.tp1=e+k*1.5*risk;o.tp2=e+k*3*risk}
 return o;
}
function trackPlans(sym,price){
 var l=gpl(),ch=false,now=Date.now(),say=[];
 l.forEach(function(g){
  if(g.sym!==sym||(g.status!=="waiting"&&g.status!=="entered"))return;
  var b=g.dir==="BUY",E=fmt(g.entry,prec(g.entry)),n=name(sym)+" "+g.dir+" plan";
  if(g.status==="waiting"){
   if(now-g.t>PTTL){g.status="expired";g.tx=now;ch=true;say.push([n+" expired: the price did not reach the entry within 24 hours.","bad"])}
   else if(b?price>=g.tp1:price<=g.tp1){g.status="missed";g.tx=now;g.xp=price;ch=true;say.push([n+" cancelled: the price ran to TP1 without touching the entry "+E+".","bad"])}
   else if(b?price<=g.entry:price>=g.entry){g.status="entered";g.te=now;ch=true;say.push([n+": the price reached the entry "+E+". The plan is now active.","ok"])}
  }else if(b?price<=g.sl:price>=g.sl){g.status="SL hit";g.tx=now;g.xp=g.sl;ch=true;say.push([n+": stop loss hit.","bad"])}
  else if(b?price>=g.tp1:price<=g.tp1){g.status="TP hit";g.tx=now;g.xp=g.tp1;ch=true;say.push([n+": TP1 reached.","ok"])}
 });
 if(ch){spl(l);drawActive();planUIs();cards();say.forEach(function(m){if(S&&S.H.toast)S.H.toast(m[0],m[1])})}
}
/* price at the candle: arrows and dots with the price written on the candle where the plan was made, entered and closed */
function snap(ms){var cs=S.cs,t=ms/1000+off,lo=0,hi=cs.length-1,r=-1;if(!cs.length||t<cs[0].time)return null;while(lo<=hi){var m=(lo+hi)>>1;if(cs[m].time<=t){r=m;lo=m+1}else hi=m-1}return r<0?null:cs[r].time}
function planMarks(){
 if(!S||!S.candle)return;var P=function(v){return fmt(v,S.prec)},M=[],t;
 gpl().filter(function(g){return g.sym===S.sym}).slice(-6).forEach(function(g){
  var b=g.dir==="BUY";
  if(t=snap(g.t))M.push({time:t,position:b?"belowBar":"aboveBar",color:b?UP:DN,shape:b?"arrowUp":"arrowDown",text:g.dir+" PLAN "+P(g.entry)});
  if(g.te&&(t=snap(g.te)))M.push({time:t,position:"inBar",color:"#b9a6ff",shape:"circle",text:"ENTRY "+P(g.entry)});
  if(g.tx&&g.xp!=null&&(t=snap(g.tx))){var w=g.status==="TP hit"?"TP":g.status==="SL hit"?"SL":"MISSED";M.push({time:t,position:"inBar",color:w==="TP"?UP:w==="SL"?DN:"#f4d35e",shape:"circle",text:w+" "+P(g.xp)})}
 });
 M.sort(function(a,b){return a.time-b.time});
 try{S.candle.setMarkers(M);S.area.setMarkers(M)}catch(e){}
}
function planNow(){
 if(!S||!S.price)return;var P=function(v){return fmt(v,S.prec)};
 S.el.querySelectorAll(".pl-now").forEach(function(e){
  var g=gpl().filter(function(x){return String(x.id)===e.dataset.id})[0];if(!g||g.sym!==S.sym)return;
  var t="Price now "+P(S.price);
  if(g.status==="waiting"){var d=Math.abs(S.price-g.entry);t+=" \u00b7 "+P(d)+" ("+(d/S.price*100).toFixed(2)+"%) from the entry"}
  e.textContent=t;
 });
}
function planHTML(){
 var r=S.plan,P=function(v){return fmt(v,S.prec)},H='<h3>Trade plan <span class="pl-vip">PRO &middot; VIP</span></h3>';
 if(!S.pl)return H+'<p class="mut">Checking your plan\u2026</p>';
 if(!canPlan()||(r&&r.lock))return H+'<p class="mut">Trade plans (entry, stop loss and take profit, tracked live on the chart) are for Pro and VIP members.</p><p class="mut km" lang="km">ផែនការជួញដូរ (Entry, Stop Loss, Take Profit) សម្រាប់សមាជិក Pro និង VIP ប៉ុណ្ណោះ។</p><button class="tm-gen sm up" data-up="1">View plans</button>';
 if(!r)return H+'<p class="mut">Press Trade plan. The engine reads the live candles and, when the checks agree, gives you a BUY or SELL plan: the entry to wait for, a stop loss and two take profits.</p>';
 if(r.err)return H+'<p class="mut">'+esc(r.err)+'</p>';
 var why=r.R.map(function(x){return'<li class="'+(x.v>0?"up":x.v<0?"dn":"")+'">'+(x.v>0?"&#9650; ":x.v<0?"&#9660; ":"&bull; ")+esc(x.t)+'</li>'}).join("");
 if(!r.dir)return H+'<div class="sg-top"><span class="sg-dir w">NO PLAN</span><span>'+esc(name(r.sym))+' &middot; '+r.tf+'</span><span class="mut">only '+r.score+'/5 checks agree</span></div><p class="mut">No plan is the honest answer when the checks disagree. Try another timeframe or wait for new candles. Nothing was counted from your daily limit.</p><ul class="sg-why">'+why+'</ul>';
 var g=gpl().filter(function(x){return x.id===r.rid})[0]||r,b=g.dir==="BUY",st=g.status,
  tg={waiting:["w","WAITING FOR ENTRY"],entered:["e","ENTRY REACHED \u00b7 ACTIVE"],"TP hit":["g","TP HIT"],"SL hit":["r","SL HIT"],missed:["r","MISSED \u00b7 CANCELLED"],expired:["r","EXPIRED"]}[st]||["w",st];
 var note=st==="waiting"?'<div class="pl-warn"><b>This is a plan, not a trade yet.</b> Do not '+(b?"buy":"sell")+' now. Wait until the price reaches the entry '+P(g.entry)+'. The plan switches to active only when that price is touched. If the price runs to TP1 first, the plan is cancelled. <span class="km" lang="km">នេះគឺជាផែនការ មិនទាន់ជាការជួញដូរទេ។ សូមកុំ'+(b?"ទិញ":"លក់")+'ឥឡូវនេះ។ សូមរង់ចាំតម្លៃដល់ចំណុចចូល '+P(g.entry)+' សិន។</span></div>'
  :st==="entered"?'<div class="pl-warn ok"><b>Entry reached.</b> The plan is now active. Keep the stop loss; TP1 and TP2 are the targets. <span class="km" lang="km">តម្លៃបានដល់ចំណុចចូលហើយ។ ផែនការកំពុងដំណើរការ។ សូមប្រើ Stop Loss។</span></div>'
  :'<div class="pl-warn">This plan is closed: '+STL[st].toLowerCase()+'.</div>';
 var lv='<div class="sg-lv"><div>Entry &middot; '+(b?"buy limit":"sell limit")+'<b>'+P(g.entry)+'</b></div><div class="dn">Stop loss<b>'+P(g.sl)+'</b></div><div class="up">TP1 (1:1.5)<b>'+P(g.tp1)+'</b></div><div class="up">TP2 (1:3)<b>'+P(g.tp2)+'</b></div></div>';
 return H+'<div class="sg-top"><span class="sg-dir '+(b?"b":"s")+'">'+g.dir+'</span><span>'+esc(name(g.sym))+' &middot; '+g.tf+'</span><span class="pl-tag '+tg[0]+'">'+tg[1]+'</span></div>'+note+lv+'<span class="pl-now" data-id="'+g.id+'"></span><ul class="sg-why">'+why+'</ul>'+
  (r.dup?'<p class="mut">You already have an open '+esc(name(g.sym))+' plan (shown above), so no new plan was made and no daily use was counted.</p>':'<p class="mut">Saved in Signals &gt; My trade plans and tracked live. 1 daily signal was used. The chart shows the entry, stop loss and targets with their prices.</p>')+
  '<p class="sg-note">Not financial advice. A plan can fail: no setup is guaranteed to win. Risk only a small part of your balance. <span class="km" lang="km">មិនមែនជាដំបូន្មានវិនិយោគទេ។</span></p>';
}
function planUIs(){
 if(!S)return;
 [["#tm-plan1",0],["#tm-plan2",1]].forEach(function(x){var e=$(x[0]);if(!e)return;
  e.innerHTML=planHTML()+(x[1]?'<button class="sg-x" id="pl-x" aria-label="Close">&times;</button>':"");
  if(x[1]){if(!S.plan)e.hidden=true;var c=$("#pl-x");if(c)c.onclick=function(){e.hidden=true}}});
 planNow();sgPage();
}
function planTable(){
 var l=gpl().slice().reverse(),P=function(g,v){return fmt(v,prec(g.entry))};
 var rows=l.length?l.map(function(g){var c=g.status==="TP hit"?"up":g.status==="SL hit"||g.status==="missed"?"dn":"";return'<tr><td>'+esc(name(g.sym))+'</td><td>'+g.tf+'</td><td class="'+(g.dir==="BUY"?"up":"dn")+'">'+g.dir+'</td><td>'+P(g,g.entry)+'</td><td>'+P(g,g.sl)+'</td><td>'+P(g,g.tp1)+'</td><td>'+P(g,g.tp2)+'</td><td class="'+c+'">'+esc(STL[g.status]||g.status)+'</td><td>'+new Date(g.t).toLocaleString()+'</td></tr>'}).join(""):'<tr><td colspan="9">'+(canPlan()?"No trade plans yet. Press Trade plan.":"Trade plans are for Pro and VIP members.")+'</td></tr>';
 return'<div class="sg-pg"><div class="sg-hd"><h3>My trade plans <span class="pl-vip">PRO &middot; VIP</span></h3><button class="tm-gen sm" id="pl-clr">Clear plans</button></div><div class="tw"><table><thead><tr><th>Symbol</th><th>TF</th><th>Side</th><th>Entry</th><th>SL</th><th>TP1</th><th>TP2</th><th>Status</th><th>Time</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
}
async function planGen(){
 if(!S)return;
 var pf=$("#tm-plan2"),show=function(){planUIs();if(pf)pf.hidden=false;var sf=$("#tm-sig2");if(sf)sf.hidden=true};
 if(!S.pl){S.plan={err:"Checking your plan. Try again in a moment."};return show()}
 if(!canPlan()){S.plan={lock:1};return show()}
 var q=livePlan(S.sym);
 if(q){S.plan=Object.assign({},q,{dup:1,rid:q.id});return show()}
 if(!S.cs||S.cs.length<210){S.plan={err:"Waiting for enough live candles. Try again in a moment."};return show()}
 if(S.pl.limit!==null&&S.pl.used>=S.pl.limit)return limitMsg(S.pl,1);
 var r=mkPlan(S.cs);S.plan=r;
 if(r.dir){
  if(S.H.api){
   try{S.pl=await S.H.api("tradeplan","POST",{});planUI()}
   catch(e){
    if(!S)return;
    if(e.status===403){if(e.data&&e.data.plan)S.pl=e.data;S.plan={lock:1};planUI();return show()}
    if(e.data&&e.data.plan)return limitMsg(e.data,1);
    if(S.H.toast)S.H.toast(e.message,"bad");
    return;
   }
  }
  if(!S)return;r.id=Date.now();r.rid=r.id;r.status="waiting";r.cut=1;var l=gpl();l.push(r);spl(l);
 }
 drawActive();cards();show();
}
function sigHTML(){
 var r=S.sig,P=function(v){return fmt(v,S.prec)};
 if(!r)return '<h3>Signal</h3><p class="mut">Press Generate signal. The engine reads the live candles of the selected symbol and timeframe.</p>';
 if(r.err)return '<h3>Signal</h3><p class="mut">'+r.err+'</p>'+(r.upg?'<button class="tm-gen sm up" data-up="1">View plans</button>':"");
 var why=r.R.map(function(x){return '<li class="'+(x.v>0?"up":x.v<0?"dn":"")+'">'+(x.v>0?"&#9650; ":x.v<0?"&#9660; ":"&bull; ")+x.t+'</li>'}).join("");
 var head=r.dir?'<div class="sg-top"><span class="sg-dir '+(r.dir==="BUY"?"b":"s")+'">'+r.dir+'</span><span>'+name(r.sym)+' &middot; '+r.tf+'</span><span class="mut">'+r.score+'/5 checks agree</span></div>':'<div class="sg-top"><span class="sg-dir w">WAIT</span><span>'+name(r.sym)+' &middot; '+r.tf+'</span><span class="mut">only '+r.score+'/5 checks agree</span></div>';
 var lv=r.dir?'<div class="sg-lv"><div>Entry<b>'+P(r.entry)+'</b></div><div class="dn">Stop loss<b>'+P(r.sl)+'</b></div><div class="up">TP1 (1:1.5)<b>'+P(r.tp1)+'</b></div><div class="up">TP2 (1:3)<b>'+P(r.tp2)+'</b></div></div>'+(r.dup?'<p class="mut">You already have an active '+name(r.sym)+' signal, so no new one was saved and nothing was counted.</p>':'<p class="mut">Saved to My Signals and tracked live against real prices. 1 daily signal was used.</p>'):'<p class="mut">No trade is the honest answer when the checks disagree. Try another timeframe or wait for the next candles. Nothing was counted from your daily limit.</p>';
 return head+lv+'<ul class="sg-why">'+why+'</ul><p class="sg-note">Not financial advice. No signal is guaranteed to win. Use the stop loss and risk only a small part of your balance.</p>';
}
function sigUI(){["#tm-sig1","#tm-sig2"].forEach(function(q){var e=$(q);if(e){e.innerHTML=sigHTML()+(q==="#tm-sig2"?'<button class="sg-x" id="sg-x" aria-label="Close">&times;</button>':"");if(q==="#tm-sig2"){e.hidden=!S.sig||!!S.sig.err&&false;var x=$("#sg-x");if(x)x.onclick=function(){e.hidden=true}}}})}
function stat(){var l=gsig(),cl=l.filter(function(g){return g.status!=="active"}),w=cl.filter(function(g){return g.status==="TP hit"}).length;return{act:l.length-cl.length,tot:l.length,wr:cl.length?Math.round(w/cl.length*100)+"%":"--",cl:cl.length}}
function cards(){
 var e=$("#ov-cards");if(!e)return;var t=S.tick[S.sym],ch=t&&t.o?(t.c-t.o)/t.o*100:null,s=stat(),best="--",bv=-1e9;
 SYMS.forEach(function(x){var k=S.tick[x[0]];if(k&&k.o){var v=(k.c-k.o)/k.o*100;if(v>bv){bv=v;best=(x[2]?"XAUUSD":x[0].replace("USDT",""))+" "+(v>=0?"+":"")+v.toFixed(2)+"%"}}});
 var C=[[name(S.sym),S.price?fmt(S.price,S.prec):"--",ch===null?"live price":(ch>=0?"+":"")+ch.toFixed(2)+"% today"],["Active signals",s.act,"being tracked live"],["Win rate",s.wr,s.cl?s.cl+" closed signals":"no closed signals yet"],["Signals made",s.tot,"all time"],["Top mover",best,"last 24h"]];
 e.innerHTML=C.map(function(x){return '<div class="ov-c"><small>'+x[0]+'</small><b>'+x[1]+'</b><span>'+x[2]+'</span></div>'}).join("");
}
function sgPage(){
 var e=$("#pg-sg");if(!e)return;var l=gsig().slice().reverse(),P=function(g,v){return fmt(v,prec(g.entry))};
 e.innerHTML='<div class="sg-pg"><div class="sg-hd"><h3>My signals</h3><button class="tm-gen sm" id="sg-clr">Clear all</button></div><div class="tw"><table><thead><tr><th>Symbol</th><th>TF</th><th>Side</th><th>Entry</th><th>SL</th><th>TP1</th><th>Status</th><th>Time</th></tr></thead><tbody>'+
 (l.length?l.map(function(g){return '<tr><td>'+name(g.sym)+'</td><td>'+g.tf+'</td><td class="'+(g.dir==="BUY"?"up":"dn")+'">'+g.dir+'</td><td>'+P(g,g.entry)+'</td><td>'+P(g,g.sl)+'</td><td>'+P(g,g.tp1)+'</td><td class="'+(g.status==="TP hit"?"up":g.status==="SL hit"?"dn":"")+'">'+g.status+'</td><td>'+new Date(g.t).toLocaleString()+'</td></tr>'}).join(""):'<tr><td colspan="8">No signals yet. Press Generate signal.</td></tr>')+'</tbody></table></div></div>'+planTable();
 var pc=$("#pl-clr");if(pc)pc.onclick=function(){spl([]);S.plan=null;drawActive();planUIs()};
 var b=$("#sg-clr");if(b)b.onclick=function(){ssig([]);drawActive();cards();sgPage()};
}
function page(id){["ov","tm","sg","nw","bl"].forEach(function(k){var p=$("#pg-"+k);if(p)p.hidden=k!==id;var b=S.el.querySelector('[data-pg="'+k+'"]');if(b)b.classList.toggle("on",k===id)});if(id==="sg")sgPage();if(id==="nw")newsUI();if(id==="bl"){blPage();loadPlan()}if(id==="tm"&&S.chart){var bx=$("#tm-chart");S.chart.resize(bx.clientWidth,bx.clientHeight)}}
function ovHTML(){return '<div class="va" id="ov-va"></div><div class="ov-cards" id="ov-cards"></div><div class="ov-grid"><div class="ov-gen"><h3>Generate a signal</h3><p>Reads the live candles and checks trend, momentum, RSI and breakouts. It gives BUY or SELL only when at least 4 of 5 checks agree, with entry, stop loss and take profit. Otherwise it says WAIT.</p><div class="ov-sel"><select id="ov-sym" aria-label="Symbol">'+SYMS.map(function(s){return '<option value="'+s[0]+'">'+s[1]+'</option>'}).join("")+'</select><select id="ov-tf" aria-label="Timeframe">'+TFS.map(function(x){return '<option>'+x+'</option>'}).join("")+'</select></div><button class="tm-gen" id="ov-gen">&#9889; Generate signal</button></div><div class="sig" id="tm-sig1"></div></div><div class="ov-grid"><div class="ov-gen"><h3>&#127919; Trade plan <span class="pl-vip">PRO &middot; VIP</span></h3><p>Builds a BUY or SELL plan for the selected symbol and timeframe: an entry to wait for, a stop loss and two take profits. It is a plan, not a live trade: you wait until the price reaches the entry. Every level is drawn on the chart with its price.</p><button class="tm-gen" id="ov-plan">&#127919; Trade plan</button></div><div class="sig" id="tm-plan1"></div></div><h3 class="ov-h">Live indicators</h3><div class="tm-ind big" id="ov-ind"></div><h3 class="ov-h">AI news reading <span class="km" lang="km">ការវិភាគព័ត៌មាន</span></h3><div class="ai" id="ov-ai"></div><h3 class="ov-h ov-hn">Latest news <span class="km" lang="km">ព័ត៌មានថ្មីៗ</span><button class="nw-more" data-go="nw">All news \u2192 <span class="km" lang="km">ទាំងអស់</span></button></h3><div class="nw-feed" id="ov-news"></div>'}

function mount(el,me,H){
 unmount();
 S={H:H||{},me:me||{},pl:null,el:el,sym:"XAUUSDT",tf:"15m",tok:0,ws:null,timer:null,retry:0,tick:{},price:0,prec:2,host:0,ema_on:true,area_on:false,cs:[],feed:[],hist:{},dir:{},nt:0,nt0:0,ntok:0,news:{items:[],sum:null,st:"load",loaded:{},sym:""},nseen:{},nf:{l:"all",t:"all"}};
 el.innerHTML='<div class="tm-tape" id="tm-tape"></div><div class="tm-shell"><nav class="tm-nav"><button data-pg="ov" class="on"><i>&#127968;</i>Overview</button><button data-pg="tm"><i>&#128200;</i>Terminal</button><button data-pg="sg"><i>&#9889;</i>Signals</button><button data-pg="nw"><i>&#128240;</i>News</button><button data-pg="bl"><i>&#128179;</i>Billing</button></nav><div class="tm-pages"><div class="tm-page" id="pg-ov">'+ovHTML()+'</div><div class="tm-page" id="pg-tm" hidden><div class="tm"><aside class="tm-side"><div class="tm-h">Watchlist</div><div class="tm-list" id="tm-list"></div><div class="tm-h tm-fh">Live trades<span class="pres" id="tm-pr" title="Buy vs sell pressure"><i></i></span></div><div class="tm-feed" id="tm-feed"></div><p class="tm-src">Live data: Binance / Bybit WebSocket.</p></aside>'+
 '<section class="tm-main"><div class="tm-bar"><div class="tm-title"><b id="tm-name"></b><span class="tm-price" id="tm-price">--</span><span id="tm-chg"></span></div>'+
 '<div class="tm-stats"><span>24h high<b id="tm-h">--</b></span><span>24h low<b id="tm-l">--</b></span><span>24h volume<b id="tm-v">--</b></span></div><span class="tm-sp"></span>'+
 '<div class="tm-tfs" id="tm-tfs">'+TFS.map(function(t){return '<button data-tf="'+t+'">'+t+'</button>'}).join("")+'</div>'+
 '<div class="tm-zoom"><button data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button data-z="out" aria-label="Zoom out" title="Zoom out">&minus;</button><button data-z="fit" title="Show all loaded candles">Fit</button><button data-z="now" title="Jump to latest candle">Latest</button></div>'+
 '<button class="tm-gen" id="tm-gen">&#9889; Generate signal</button><button class="tm-gen" id="tm-plan">&#127919; Trade plan</button><div class="tm-zoom" id="tm-opts"><button data-o="type" title="Switch candles / area">Area</button><button data-o="ema" class="on" title="EMA 20 and 50">EMA</button><button data-o="bb" title="Bollinger Bands (20, 2)">BB</button><button data-o="full" title="Fullscreen" aria-label="Fullscreen">&#x26F6;</button></div><span class="tm-live" id="tm-live">Connecting</span><span class="tm-tps" id="tm-tps"></span></div>'+
 '<div class="tm-ind" id="tm-ind"></div><div class="tm-wrap"><div class="tm-chart" id="tm-chart"></div><div class="tm-leg" id="tm-leg"></div><div class="sig sig-float" id="tm-sig2" hidden></div><div class="sig sig-float pl-float" id="tm-plan2" hidden></div><div class="tm-err" id="tm-err" hidden><p id="tm-errt"></p><button id="tm-retry">Retry</button></div></div>'+
 '<div class="tm-foot">Scroll or pinch to zoom, drag to pan, or use the + / &minus; buttons. Prices stream tick by tick over WebSocket from Binance, Bybit or Bitget (whichever your network can reach). If sockets are blocked it falls back to polling every 2 seconds. Gold is the XAUUSDT contract: it tracks the gold price but is not the interbank spot quote. Times are in your local time.</div></section></div></div><div class="tm-page" id="pg-sg" hidden></div><div class="tm-page" id="pg-nw" hidden></div><div class="tm-page" id="pg-bl" hidden></div></div></div>';

 $("#tm-list").onclick=function(e){var b=e.target.closest("[data-sym]");if(b&&b.dataset.sym!==S.sym){S.sym=b.dataset.sym;S.price=0;S.sig=null;S.plan=null;sigUI();planUIs();load();loadNews()}};
 $("#tm-tfs").onclick=function(e){var b=e.target.closest("[data-tf]");if(b&&b.dataset.tf!==S.tf){S.tf=b.dataset.tf;load()}};
 el.querySelector(".tm-zoom").onclick=function(e){var b=e.target.closest("[data-z]");if(b)zoom(b.dataset.z)};
 $("#tm-retry").onclick=load;
 $("#tm-gen").onclick=gen;$("#ov-gen").onclick=gen;$("#tm-plan").onclick=planGen;$("#ov-plan").onclick=planGen;
 $("#ov-sym").onchange=function(){S.sym=this.value;S.price=0;S.sig=null;S.plan=null;sigUI();planUIs();load();loadNews()};$("#ov-tf").onchange=function(){S.tf=this.value;load()};
 S.el.querySelector(".tm-nav").onclick=function(e){var b=e.target.closest("[data-pg]");if(b)page(b.dataset.pg)};
 S.el.addEventListener("click",function(e){if(e.target.closest("[data-up]"))page("bl")});
 S.el.addEventListener("click",function(e){var f=e.target.closest("[data-nf]"),r=e.target.closest("[data-nr]"),g=e.target.closest("[data-go]");if(f){var p=f.dataset.nf.split(":");S.nf[p[0]]=p[1];newsUI()}else if(r)loadNews();else if(g)page(g.dataset.go)});
 sigUI();planUIs();cards();
 $("#tm-opts").onclick=function(e){var b=e.target.closest("[data-o]");if(!b||!S.chart)return;var o=b.dataset.o;
  if(o==="type"){S.area_on=!S.area_on;S.candle.applyOptions({visible:!S.area_on});S.area.applyOptions({visible:S.area_on});b.textContent=S.area_on?"Candles":"Area"}
  else if(o==="ema"){S.ema_on=!S.ema_on;S.e20.applyOptions({visible:S.ema_on});S.e50.applyOptions({visible:S.ema_on});b.classList.toggle("on",S.ema_on)}
  else if(o==="bb"){S.bb_on=!S.bb_on;[S.bbu,S.bbm,S.bbl].forEach(function(x){x.applyOptions({visible:S.bb_on})});b.classList.toggle("on",S.bb_on)}
  else if(o==="full"){var x=S.el.querySelector(".tm");if(document.fullscreenElement)document.exitFullscreen();else if(x.requestFullscreen)x.requestFullscreen()}};
 S.key=function(e){var k=e.key;if(k==="+"||k==="=")zoom("in");else if(k==="-")zoom("out");else if(k==="f"||k==="F")zoom("fit");else if(k==="l"||k==="L")zoom("now")};
 document.addEventListener("keydown",S.key);
 S.clk=setInterval(function(){var c=document.getElementById("clk");if(c)c.textContent=new Date().toLocaleTimeString();newsTick();if(S){var t=$("#tm-tps");if(t)t.textContent=S.mode==="ws"?(S.nt-S.nt0)+" ticks/s":"";S.nt0=S.nt}},1000);

 if(!window.LightweightCharts){showErr("The chart library could not be loaded. Check your internet connection and refresh the page.");setLive("Offline","bad");list();return}
 var box=$("#tm-chart");
 S.chart=LightweightCharts.createChart(box,{width:box.clientWidth||600,height:box.clientHeight||400,
  layout:{background:{color:"rgba(0,0,0,0)"},textColor:"#9aa3c7",fontFamily:"Inter, system-ui, sans-serif"},
  grid:{vertLines:{color:"#151a2b"},horzLines:{color:"#151a2b"}},
  crosshair:{mode:0,vertLine:{color:"rgba(124,92,255,.7)",labelBackgroundColor:"#7c5cff"},horzLine:{color:"rgba(124,92,255,.7)",labelBackgroundColor:"#7c5cff"}},rightPriceScale:{borderColor:"#1d2338"},
  timeScale:{borderColor:"#1d2338",timeVisible:true,secondsVisible:false,rightOffset:6},
  handleScroll:true,handleScale:true,watermark:{visible:true,text:"ZORO",color:"rgba(124,92,255,.08)",fontSize:90,horzAlign:"center",vertAlign:"center"}});
 S.candle=S.chart.addCandlestickSeries({upColor:UP,downColor:DN,borderVisible:false,wickUpColor:UP,wickDownColor:DN});
 S.vol=S.chart.addHistogramSeries({priceFormat:{type:"volume"},priceScaleId:""});
 S.vol.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});
 S.area=S.chart.addAreaSeries({lineColor:"#7c5cff",topColor:"rgba(124,92,255,.45)",bottomColor:"rgba(124,92,255,0)",lineWidth:2,visible:false});
 var lo={lineWidth:1.5,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false};
 S.e20=S.chart.addLineSeries(Object.assign({color:"#f4d35e"},lo));S.e50=S.chart.addLineSeries(Object.assign({color:"#4cc9f0"},lo));
 S.bbu=S.chart.addLineSeries(Object.assign({color:"rgba(190,170,255,.85)",lineStyle:2,visible:false},lo));S.bbm=S.chart.addLineSeries(Object.assign({color:"rgba(190,170,255,.45)",lineStyle:2,visible:false},lo));S.bbl=S.chart.addLineSeries(Object.assign({color:"rgba(190,170,255,.85)",lineStyle:2,visible:false},lo));
 S.ro=new ResizeObserver(function(){if(S&&S.chart)S.chart.resize(box.clientWidth,box.clientHeight)});S.ro.observe(box);S.chart.subscribeCrosshairMove(function(p){S.hover=!!(p&&p.time);var d=S.hover&&p.seriesData.get(S.candle);if(d)leg(d)});
 list();load();loadNews();S.nwi=setInterval(function(){if(!document.hidden)loadNews()},NEWS_EVERY);S.vis=function(){if(S&&!document.hidden&&Date.now()-(S.news.t||0)>NEWS_EVERY/2)loadNews()};document.addEventListener("visibilitychange",S.vis);loadPlan();
}

function unmount(){
 if(!S)return;
 S.tok++;clearTimeout(S.timer);closeWs();document.removeEventListener("keydown",S.key);clearInterval(S.clk);clearInterval(S.nwi);document.removeEventListener("visibilitychange",S.vis);
 try{S.ro&&S.ro.disconnect();S.chart&&S.chart.remove()}catch(e){}
 S=null;
}
function closeWs(){if(S){clearInterval(S.pk);clearInterval(S.pt);clearTimeout(S.timer);if(S.raf){cancelAnimationFrame(S.raf);S.raf=0}if(S.ws){S.ws.onclose=null;try{S.ws.close()}catch(e){}S.ws=null}}}
function setLive(t,c){var e=$("#tm-live");if(e){e.textContent=t;e.className="tm-live "+(c||"")}}
function showErr(t){var e=$("#tm-err");if(e){$("#tm-errt").textContent=t;e.hidden=false}}
function hideErr(){var e=$("#tm-err");if(e)e.hidden=true}

var TF={y:{"1m":"1","5m":"5","15m":"15","1h":"60","4h":"240","1d":"D"},o:{"1m":"1m","5m":"5m","15m":"15m","1h":"1H","4h":"4H","1d":"1D"}};
function isFut(sym){for(var i=0;i<SYMS.length;i++)if(SYMS[i][0]===sym)return !!SYMS[i][2];return false}
async function jget(u){var r=await fetch(u);if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}
/* every provider returns candles as [ms, open, high, low, close, volume], oldest first */
var PV=[
 {id:"binance",n:"Binance",
  k:async function(s,tf,n){var d=await jget((isFut(s)?"https://fapi.binance.com/fapi/v1/klines":"https://api.binance.com/api/v3/klines")+"?symbol="+s+"&interval="+tf+"&limit="+n);return d.map(function(x){return[x[0],+x[1],+x[2],+x[3],+x[4],+x[5]]})},
  t:async function(s){var d=await jget((isFut(s)?"https://fapi.binance.com/fapi/v1/ticker/24hr":"https://api.binance.com/api/v3/ticker/24hr")+"?symbol="+s);return{c:+d.lastPrice,o:+d.openPrice,h:+d.highPrice,l:+d.lowPrice,v:+d.volume}}},
 {id:"bybit",n:"Bybit",
  k:async function(s,tf,n){var d=await jget("https://api.bybit.com/v5/market/kline?category=linear&symbol="+s+"&interval="+TF.y[tf]+"&limit="+n);if(d.retCode!==0)throw new Error(d.retMsg||"bad reply");return d.result.list.map(function(x){return[+x[0],+x[1],+x[2],+x[3],+x[4],+x[5]]}).reverse()},
  t:async function(s){var d=await jget("https://api.bybit.com/v5/market/tickers?category=linear&symbol="+s),x=d.result&&d.result.list&&d.result.list[0];if(d.retCode!==0||!x)throw new Error("no ticker");return{c:+x.lastPrice,o:+x.prevPrice24h,h:+x.highPrice24h,l:+x.lowPrice24h,v:+x.volume24h}}},
 {id:"okx",n:"OKX",
  k:async function(s,tf,n){if(isFut(s))throw new Error("no gold here");var d=await jget("https://www.okx.com/api/v5/market/candles?instId="+s.replace("USDT","-USDT")+"&bar="+TF.o[tf]+"&limit="+Math.min(n,300));if(d.code!=="0")throw new Error(d.msg||"bad reply");return d.data.map(function(x){return[+x[0],+x[1],+x[2],+x[3],+x[4],+x[5]]}).reverse()},
  t:async function(s){if(isFut(s))throw new Error("no gold here");var d=await jget("https://www.okx.com/api/v5/market/ticker?instId="+s.replace("USDT","-USDT")),x=d.data&&d.data[0];if(d.code!=="0"||!x)throw new Error("no ticker");return{c:+x.last,o:+x.open24h,h:+x.high24h,l:+x.low24h,v:+x.vol24h}}},
 {id:"bitget",n:"Bitget",
  k:async function(s,tf,n){var d=await jget("https://api.bitget.com/api/v2/mix/market/candles?symbol="+s+"&productType=USDT-FUTURES&granularity="+TF.o[tf]+"&limit="+Math.min(n,1000));if(d.code!=="00000")throw new Error(d.msg||"bad reply");return d.data.map(function(x){return[+x[0],+x[1],+x[2],+x[3],+x[4],+x[5]]}).sort(function(a,b){return a[0]-b[0]})},
  t:async function(s){var d=await jget("https://api.bitget.com/api/v2/mix/market/ticker?symbol="+s+"&productType=USDT-FUTURES"),x=d.data&&d.data[0];if(d.code!=="00000"||!x)throw new Error("no ticker");return{c:+x.lastPr,o:+(x.open24h||x.openUtc||x.lastPr),h:+x.high24h,l:+x.low24h,v:+x.baseVolume}}},
 {id:"gate",n:"Gate.io (XAUT gold proxy)",
  k:async function(s,tf,n){var d=await jget("https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair="+gp(s)+"&interval="+tf+"&limit="+Math.min(n,1000));if(!Array.isArray(d))throw new Error("bad reply");return d.map(function(x){return[+x[0]*1000,+x[5],+x[3],+x[4],+x[2],+x[6]]})},
  t:async function(s){var d=await jget("https://api.gateio.ws/api/v4/spot/tickers?currency_pair="+gp(s)),x=d&&d[0];if(!x)throw new Error("no ticker");var c=+x.last;return{c:c,o:c/(1+(+x.change_percentage)/100),h:+x.high_24h,l:+x.low_24h,v:+x.base_volume}}}
];
function gp(s){return isFut(s)?"XAUT_USDT":s.replace("USDT","_USDT")}
function pname(){for(var i=0;i<PV.length;i++)if(S&&PV[i].id===S.prov)return PV[i].n;return"Market"}
/* try the working provider first, then the others; report every failure so you can see what is blocked */
async function ask(kind,args){
 var errs=[],ord=PV.slice().sort(function(a,b){return (b.id===(S&&S.prov))-(a.id===(S&&S.prov))});
 for(var i=0;i<ord.length;i++){
  try{var r=await ord[i][kind].apply(null,args);if(S)S.prov=ord[i].id;return r}
  catch(e){errs.push(ord[i].n+": "+(e&&e.message||e))}
 }
 throw new Error(errs.join(" | "));
}
async function getKlines(sym,tf){var d=await ask("k",[sym,tf,500]);if(!d.length)throw new Error("empty response");return d}
function fill(rows){
 var cs=[],vs=[];
 rows.forEach(function(k){var t=k[0]/1000+off,o=+k[1],c=+k[4];cs.push({time:t,open:o,high:+k[2],low:+k[3],close:c});vs.push({time:t,value:+k[5],color:c>=o?UPA:DNA})});
 S.price=cs[cs.length-1].close;S.prec=prec(S.price);S.hist[S.sym]=cs.slice(-40).map(function(c){return c.close});
 S.candle.applyOptions({priceFormat:{type:"price",precision:S.prec,minMove:Math.pow(10,-S.prec)}});
 S.candle.setData(cs);S.vol.setData(vs);S.cs=cs;S.area.setData(cs.map(function(c){return{time:c.time,value:c.close}}));S.e20.setData(ema(cs,20));S.e50.setData(ema(cs,50));bbFull(cs);
 return cs.length;
}
async function load(){
 var tok=++S.tok;clearTimeout(S.timer);closeWs();hideErr();S.feed=[];S.retry=0;S.hover=0;setLive("Loading","wait");head();list();
 try{
  var rows=await getKlines(S.sym,S.tf);
  if(!S||tok!==S.tok)return;
  var n=fill(rows);
  S.chart.timeScale().setVisibleLogicalRange({from:Math.max(0,n-120),to:n+8});
  drawActive();head();connect(tok);
 }catch(e){
  if(S&&tok===S.tok){showErr("No live data source could be reached. "+e.message+". Your network or an ad-blocker may be blocking these exchanges: test it by opening https://api.binance.com/api/v3/ping in a new tab; if that fails too, try a VPN or turn the blocker off, then press Retry. No placeholder data is shown.");setLive("Offline","bad")}
 }
}
/* ---------- real-time layer: WebSocket first, polling only as a fallback ---------- */
var WSP=[
 {n:"Binance",url:function(s,tf){var l=s.toLowerCase();return(isFut(s)?"wss://fstream.binance.com":"wss://stream.binance.com:9443")+"/stream?streams="+l+"@kline_"+tf+"/"+l+"@aggTrade"},
  msg:function(m){var d=m.data;if(!d)return;if(d.e==="kline"){var k=d.k;return{k:[k.t,+k.o,+k.h,+k.l,+k.c,+k.v]}}if(d.e==="aggTrade")return{p:+d.p,q:+d.q,b:!d.m}}},
 {n:"Bybit",url:function(){return"wss://stream.bybit.com/v5/public/linear"},
  sub:function(s,tf){return{op:"subscribe",args:["kline."+TF.y[tf]+"."+s,"publicTrade."+s]}},
  msg:function(m){if(!m.topic||!m.data)return;if(m.topic.indexOf("kline")===0){var k=m.data[0];return{k:[+k.start,+k.open,+k.high,+k.low,+k.close,+k.volume]}}if(m.topic.indexOf("publicTrade")===0){var t=m.data[m.data.length-1];return{p:+t.p,q:+t.v,b:t.S==="Buy"}}}}
,
 {n:"Bitget",url:function(){return"wss://ws.bitget.com/v2/ws/public"},
  sub:function(s,tf){var a={instType:"USDT-FUTURES",instId:s};return{op:"subscribe",args:[Object.assign({channel:"candle"+TF.o[tf]},a),Object.assign({channel:"trade"},a)]}},
  msg:function(m){if(!m.arg||!m.data||!m.data.length)return;if(m.arg.channel.indexOf("candle")===0){var k=m.data[m.data.length-1];return{k:[+k[0],+k[1],+k[2],+k[3],+k[4],+k[5]]}}if(m.arg.channel==="trade"){var t=m.data[m.data.length-1];return{p:+t.price,q:+t.size,b:t.side==="buy"}}}}
];
function connect(tok){
 if(!S||tok!==S.tok)return;
 closeWs();S.fail=0;
 var tt=function(){SYMS.forEach(async function(s){
  try{var x=await ask("t",[s[0]]);if(!S||tok!==S.tok)return;var pv=S.tick[s[0]];S.dir[s[0]]=pv?(x.c>pv.c?"fu":x.c<pv.c?"fd":""):"";S.tick[s[0]]=x;
   if(s[0]!==S.sym||S.mode!=="ws"){var h=S.hist[s[0]]||(S.hist[s[0]]=[]);h.push(x.c);if(h.length>40)h.shift()}
   track(s[0],x.c);list();if(s[0]===S.sym)head()}catch(e){}
 })};
 S.pt=setInterval(tt,3000);tt();
 openWs(tok,0);
}
function startPoll(tok){
 var kt=async function(){
  try{var rows=await ask("k",[S.sym,S.tf,3]);if(!S||tok!==S.tok)return;rows.forEach(candleMsg);S.fail=0;setLive("Live \u00b7 "+pname()+" \u00b7 polling","ok")}
  catch(e){if(S&&tok===S.tok){S.fail++;if(S.fail>2)setLive("Reconnecting","wait")}}
 };
 S.pk=setInterval(kt,2000);kt();
}
function openWs(tok,i){
 if(!S||tok!==S.tok)return;
 if(i>=WSP.length||typeof WebSocket==="undefined"){S.mode="poll";return startPoll(tok)}
 var p=WSP[i],ws,got=false,t0=Date.now();
 try{ws=new WebSocket(p.url(S.sym,S.tf))}catch(e){return openWs(tok,i+1)}
 S.ws=ws;
 var dead=setTimeout(function(){if(!got){try{ws.close()}catch(e){}}},7000);
 ws.onopen=function(){if(p.sub)ws.send(JSON.stringify(p.sub(S.sym,S.tf)))};
 ws.onmessage=function(ev){
  if(!S||tok!==S.tok)return;var m;try{m=JSON.parse(ev.data)}catch(e){return}
  var r=p.msg(m);if(!r)return;
  if(!got){got=true;clearTimeout(dead);S.mode="ws";S.retry=0;clearInterval(S.pk);S.pk=setInterval(function(){if(S.ws&&Date.now()-S.last>12000)try{S.ws.close()}catch(e){}},4000);setLive("Live \u00b7 "+p.n+" \u00b7 WebSocket","ok")}
  S.last=Date.now();
  if(r.k)candleMsg(r.k);else tradeMsg(r);
 };
 ws.onclose=function(){
  clearTimeout(dead);if(!S||tok!==S.tok)return;
  if(!got)return openWs(tok,i+1);
  setLive("Reconnecting","wait");S.timer=setTimeout(function(){openWs(tok,i)},Math.min(8000,1000*(++S.retry)));
 };
 ws.onerror=function(){try{ws.close()}catch(e){}};
}
function tradeMsg(t){
 if(!S||!S.cs.length)return;
 var L=S.cs[S.cs.length-1],cn={time:L.time,open:L.open,high:Math.max(L.high,t.p),low:Math.min(L.low,t.p),close:t.p};
 S.cs[S.cs.length-1]=cn;S.pend=cn;S.price=t.p;S.nt++;
 S.feed.unshift(t);if(S.feed.length>60)S.feed.pop();
 if(!S.raf)S.raf=requestAnimationFrame(paint);
}
function paint(){
 if(!S)return;S.raf=0;var c=S.pend;if(!c)return;S.pend=null;
 S.candle.update(c);S.area.update({time:c.time,value:c.close});bbLive();
 var n=Date.now();if(n-(S.hs||0)>1000){S.hs=n;var h=S.hist[S.sym]||(S.hist[S.sym]=[]);h.push(c.close);if(h.length>40)h.shift();list()}
 track(S.sym,c.close);head();feedUI();
}
function feedUI(){
 var e=$("#tm-feed");if(!e)return;var f=S.feed,bv=0,tv=0;
 f.forEach(function(t){tv+=t.q;if(t.b)bv+=t.q});
 e.innerHTML=f.slice(0,12).map(function(t){return'<div class="fd '+(t.b?"up":"dn")+'"><span>'+fmt(t.p,S.prec)+'</span><span>'+(t.q>=1?t.q.toFixed(2):t.q.toFixed(4))+'</span></div>'}).join("");
 var b=$("#tm-pr i");if(b&&tv)b.style.width=Math.round(bv/tv*100)+"%";
}
function leg(d){
 var e=$("#tm-leg");if(!e)return;var P=function(v){return fmt(v,S.prec)};
 e.className="tm-leg "+(d.close>=d.open?"up":"dn");
 e.innerHTML="O <b>"+P(d.open)+"</b> H <b>"+P(d.high)+"</b> L <b>"+P(d.low)+"</b> C <b>"+P(d.close)+"</b>";
}
function spk(sym,up){
 var h=S.hist[sym]||[];if(h.length<2)return"<span class=\"spk\"></span>";
 var mn=Math.min.apply(0,h),mx=Math.max.apply(0,h),r=mx-mn||1;
 var pts=h.map(function(v,i){return(i/(h.length-1)*60).toFixed(1)+","+(15-(v-mn)/r*14).toFixed(1)}).join(" ");
 return'<svg class="spk" viewBox="0 0 60 16" preserveAspectRatio="none"><polyline points="'+pts+'" fill="none" stroke="'+(up?UP:DN)+'" stroke-width="1.5" stroke-linejoin="round"/></svg>';
}
/* ---------- indicators ---------- */
function bbAt(cs,i){var w=cs.slice(i-19,i+1),m=0,v=0;w.forEach(function(x){m+=x.close});m/=20;w.forEach(function(x){v+=Math.pow(x.close-m,2)});var d=Math.sqrt(v/20);return{u:m+2*d,m:m,l:m-2*d}}
function bbFull(cs){var U=[],M=[],L=[];for(var i=19;i<cs.length;i++){var b=bbAt(cs,i),t=cs[i].time;U.push({time:t,value:b.u});M.push({time:t,value:b.m});L.push({time:t,value:b.l})}S.bbu.setData(U);S.bbm.setData(M);S.bbl.setData(L)}
function bbLive(){var n=S.cs.length;if(n<20)return;var b=bbAt(S.cs,n-1),t=S.cs[n-1].time;S.bbu.update({time:t,value:b.u});S.bbm.update({time:t,value:b.m});S.bbl.update({time:t,value:b.l})}
function chip(l,v,c,sub,bar){return'<div class="ic"><small>'+l+'</small><b class="'+c+'">'+v+'</b><span>'+sub+'</span>'+(bar!=null?'<i class="ib"><u style="left:'+Math.max(0,Math.min(100,bar))+'%"></u></i>':"")+'</div>'}
function indUI(){
 var A=$("#tm-ind"),B=$("#ov-ind");if(!S||!S.cs||S.cs.length<35||(!A&&!B))return;
 var cs=S.cs,c=cs.map(function(x){return x.close}),n=c.length,p=c[n-1],P=function(v){return fmt(v,S.prec)};
 var r=rsiF(c,14),e12=ea(c,12),e26=ea(c,26),m=e12.map(function(x,i){return x-e26[i]}),sg=ea(m,9),h=m[n-1]-sg[n-1],h1=m[n-2]-sg[n-2];
 var b=bbAt(cs,n-1),pb=b.u>b.l?(p-b.l)/(b.u-b.l)*100:50,at=atrF(cs,14),e20=ea(c,20)[n-1],e50=ea(c,50)[n-1],e200=n>=200?ea(c,200)[n-1]:null;
 var tr=p>e20&&e20>e50?1:p<e20&&e20<e50?-1:0,bias=null,sum=0;
 if(n>=210){analyze(cs).R.forEach(function(x){sum+=x.v});bias=sum}
 var bl=bias===null?"Loading":bias>=4?"Strong buy":bias>=2?"Buy":bias<=-4?"Strong sell":bias<=-2?"Sell":"Neutral";
 var H=[
  chip("Overall bias",bl,bias===null?"":bias>=2?"up":bias<=-2?"dn":"",bias===null?"needs 210 candles":"score "+(bias>0?"+":"")+bias+" of 5",bias===null?null:50+bias*10),
  chip("RSI (14)",r.toFixed(1),r>=55?"up":r<=45?"dn":"",r>=70?"Overbought":r<=30?"Oversold":r>=55?"Bullish momentum":r<=45?"Bearish momentum":"Neutral",r),
  chip("MACD histogram",(h>0?"+":"")+h.toFixed(Math.max(S.prec,2)),h>0?"up":"dn",h>h1?"Momentum rising":"Momentum falling"),
  chip("Bollinger %B",pb.toFixed(0)+"%",pb>=80?"dn":pb<=20?"up":"",pb>=80?"Near upper band":pb<=20?"Near lower band":"Inside the bands",pb),
  chip("Trend",tr>0?"Up":tr<0?"Down":"Mixed",tr>0?"up":tr<0?"dn":"",e200===null?"EMA20 "+P(e20):(p>e200?"Above":"Below")+" EMA200"),
  chip("ATR (14)",P(at),"",(at/p*100).toFixed(2)+"% of price")
 ].join("");
 if(A)A.innerHTML=H;if(B)B.innerHTML=H;vaUI();
}
/* ---------- plans + billing ---------- */
async function loadPlan(){if(!S||!S.H.api)return;try{S.pl=await S.H.api("plan");planUI()}catch(e){}}
function planUI(){
 var P=S&&S.pl;if(!P)return;var d=PLANS[P.plan],slot=document.getElementById("plan-slot");
 var use=P.limit===null?"Unlimited":P.used+"/"+P.limit+" today";
 if(slot){slot.innerHTML='<button class="pb pb-'+d.cls+'" id="pb" title="Open Plan Billing">'+d.n.toUpperCase()+'<small>'+use+'</small></button>';var b=document.getElementById("pb");if(b)b.onclick=function(){page("bl")}}
 var left=P.limit===null?"":" ("+Math.max(0,P.limit-P.used)+" left)";
 ["#tm-gen","#ov-gen"].forEach(function(q){var e=$(q);if(e){e.innerHTML="&#9889; Generate signal"+left;e.classList.toggle("lock",P.limit!==null&&P.used>=P.limit)}});
 var ok=canPlan();["#tm-plan","#ov-plan"].forEach(function(q){var e=$(q);if(e){e.innerHTML=ok?"&#127919; Trade plan"+left:"&#128274; Trade plan &middot; Pro / VIP";e.classList.toggle("lock",!ok||(P.limit!==null&&P.used>=P.limit))}});
 planUIs();blPage();
}
async function gen(){if(S)return genRun()}
function untilTxt(ms){var m=Math.max(0,Math.round((ms-Date.now())/6e4));return Math.floor(m/60)+"h "+m%60+"m"}
function buyLink(k){var c=BILL.contact;return c+(c.indexOf("t.me")>-1?"?text="+encodeURIComponent("Hi, I want the "+PLANS[k].n+" plan for Zoro Trading. My email: "+(S.me.email||"")):"")}
function blPage(){
 var e=$("#pg-bl");if(!e||!S)return;var P=S.pl;
 if(!P){e.innerHTML='<div class="sg-pg"><p class="mut">Loading your plan\u2026</p></div>';return}
 var cur=PLANS[P.plan],pct=P.limit===null?100:Math.min(100,Math.round(P.used/P.limit*100));
 var cards=["normal","pro","vip"].map(function(k){var d=PLANS[k],on=k===P.plan;
  return'<div class="pl pl-'+d.cls+(on?" on":"")+'"><h4>'+d.n+'</h4><div class="pl-p">'+esc(d.price)+'</div><ul>'+d.feat.map(function(x){return"<li>"+esc(x)+"</li>"}).join("")+'</ul>'+(on?'<span class="pl-cur">Current plan</span>':k==="normal"?"":'<a class="tm-gen" target="_blank" rel="noopener noreferrer" href="'+esc(buyLink(k))+'">Get '+d.n+'</a>')+'</div>'}).join("");
 var hist=(P.history||[]).length?P.history.map(function(h){return"<tr><td>"+esc(PLANS[h.plan]?PLANS[h.plan].n:h.plan)+"</td><td>"+h.days+" days</td><td>"+esc(h.code)+"</td><td>"+(h.at?new Date(h.at).toLocaleDateString():"")+"</td></tr>"}).join(""):'<tr><td colspan="4">No purchases yet.</td></tr>';
 var demo=P.local?'<div class="bl-box"><h4>Preview a plan (local mode only)</h4><p class="mut">You opened the app without the backend, so plans cannot be sold or enforced. Use these to see how each plan looks. Run the backend for real billing.</p><div class="bl-demo"><button class="tm-gen sm" data-d="normal">Normal</button><button class="tm-gen sm" data-d="pro">Pro</button><button class="tm-gen sm" data-d="vip">VIP</button></div></div>':"";
 e.innerHTML='<div class="sg-pg bl"><div class="sg-hd"><h3>Plan Billing</h3><span class="pb pb-'+cur.cls+'">'+cur.n.toUpperCase()+'</span></div>'+
  '<div class="bl-use"><div><b>'+(P.limit===null?"Unlimited signals":P.used+" of "+P.limit+" signals used today")+'</b><span class="mut">'+(P.limit===null?"No daily limit on the VIP plan.":"Resets in "+untilTxt(P.resets_at)+".")+(P.until?" Plan active until "+new Date(P.until).toLocaleDateString()+".":"")+'</span></div><div class="bl-bar"><i class="pb-'+cur.cls+'" style="width:'+pct+'%"></i></div></div>'+
  '<div class="pl-grid">'+cards+'</div>'+
  '<div class="bl-two"><div class="bl-box"><h4>How to get Pro or VIP</h4><ol><li>Press <b>Get Pro</b> or <b>Get VIP</b>. It opens a chat with the seller.</li><li>Pay with '+esc(BILL.pay)+' as the seller tells you.</li><li>You receive a code that looks like <code>ZORO-PRO-XXXXXXXX-XXXXXXXX</code>.</li><li>Paste it below and press Redeem. Your plan switches on right away and the badge at the top changes.</li></ol></div>'+
  '<div class="bl-box"><h4>Redeem a code</h4><div class="bl-red"><input id="bl-code" placeholder="ZORO-PRO-..." autocomplete="off" spellcheck="false"><button class="tm-gen" id="bl-go">Redeem</button></div><p class="bl-msg" id="bl-msg"></p></div></div>'+
  demo+
  '<h4 class="bl-h">Billing history</h4><div class="tw"><table><thead><tr><th>Plan</th><th>Length</th><th>Code</th><th>Date</th></tr></thead><tbody>'+hist+'</tbody></table></div></div>';
 var go=$("#bl-go");if(go)go.onclick=async function(){var c=$("#bl-code").value,m=$("#bl-msg");m.className="bl-msg";m.textContent="Checking\u2026";
  try{S.pl=await S.H.api("redeem","POST",{code:c});planUI();if(S.H.toast)S.H.toast("Plan activated: "+PLANS[S.pl.plan].n)}catch(er){m.className="bl-msg bad";m.textContent=er.message}};
 e.querySelectorAll("[data-d]").forEach(function(b){b.onclick=async function(){try{S.pl=await S.H.api("demo","POST",{plan:b.dataset.d});planUI()}catch(er){}}});
}
/* ---------- news: live world + asset feed, English + Khmer, with the AI reading ---------- */
function esc(x){return String(x).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
var AI=window.ZoroNewsAI||{analyzeItem:function(){return{s:0,dir:"NEUTRAL",why:[]}},summarize:function(){return null},explain:function(){return{en:"",km:""}},combine:function(){return{cls:"w",en:"",km:""}},key:function(t){return String(t).toLowerCase().slice(0,90)}};
var NQ={XAUUSDT:["gold price XAUUSD","តម្លៃមាស"],BTCUSDT:["bitcoin","រូបិយប័ណ្ណគ្រីបតូ"],ETHUSDT:["ethereum","រូបិយប័ណ្ណគ្រីបតូ"],SOLUSDT:["solana","រូបិយប័ណ្ណគ្រីបតូ"],BNBUSDT:["BNB binance coin","រូបិយប័ណ្ណគ្រីបតូ"],XRPUSDT:["XRP ripple","រូបិយប័ណ្ណគ្រីបតូ"]};
var WQ=['"Federal Reserve" OR inflation OR "stock market" OR "oil prices" OR ceasefire OR tariffs OR "US dollar" when:1d',"សេដ្ឋកិច្ចពិភពលោក when:7d"]; /* world news that moves markets (used when the backend is not running) */
var NEWS_EVERY=90000; /* refresh every 90 seconds while the tab is visible */
function parseItems(arr){
 return arr.map(function(x){var t=x.t,src=x.s||"",i=t.lastIndexOf(" - ");if(i>0){src=src||t.slice(i+3);t=t.slice(0,i)}return{t:t,u:x.u,d:x.d,s:src}}).filter(function(x){return /^https?:\/\//.test(x.u)&&x.t});
}
async function rss(url){
 try{var d=await jget("https://api.rss2json.com/v1/api.json?rss_url="+encodeURIComponent(url));
  if(d.status==="ok")return parseItems(d.items.map(function(x){return{t:x.title,u:x.link,d:new Date(String(x.pubDate).replace(" ","T")+"Z"),s:""}}))}catch(e){}
 var r=await fetch("https://api.allorigins.win/raw?url="+encodeURIComponent(url));if(!r.ok)throw new Error("news HTTP "+r.status);
 var x=new DOMParser().parseFromString(await r.text(),"text/xml"),q=function(i,n){var e=i.querySelector(n);return e?e.textContent:""};
 return parseItems([].map.call(x.querySelectorAll("item"),function(i){return{t:q(i,"title"),u:q(i,"link"),d:new Date(q(i,"pubDate")),s:q(i,"source")}}));
}
/* One feed: topic is a symbol or "world". The Zoro server is tried first (reliable, cached); the free relays are the fallback. */
async function feed(topic,lang){
 if(S&&!S.noApi&&/^https?:/.test(location.protocol)){
  try{var d=await jget("/api/news?topic="+encodeURIComponent(topic)+"&lang="+lang);
   return d.items.map(function(x){return{t:x.t,u:x.u,s:x.s||"",d:x.d?new Date(x.d):new Date(NaN)}})}
  catch(e){if(S&&/HTTP 404/.test(e.message))S.noApi=1}
 }
 var en=lang==="en",w=topic==="world"?WQ:(NQ[topic]||[name(topic),"រូបិយប័ណ្ណគ្រីបតូ"]),q=w[en?0:1]+(topic==="world"?"":en?" when:2d":" when:14d");
 return rss("https://news.google.com/rss/search?q="+encodeURIComponent(q)+"&hl="+(en?"en-US":"km")+"&gl="+(en?"US":"KH")+"&ceid="+(en?"US:en":"KH:km"));
}
async function loadNews(){
 if(!S)return;var tok=++S.ntok,sym=S.sym,N=S.news;
 if(N.sym!==sym){N.items=[];N.sum=null;N.sym=sym;N.st="load"}
 N.busy=1;newsUI();
 var jobs=[feed(sym,"en"),feed(sym,"km"),feed("world","en"),feed("world","km")],tags=[["asset","en"],["asset","km"],["world","en"],["world","km"]];
 var R=await Promise.all(jobs.map(function(p){return p.catch(function(){return null})}));
 if(!S||tok!==S.ntok)return;
 var all=[],dup={},ok=0;
 R.forEach(function(list,i){if(!list)return;ok++;list.forEach(function(n){var k=AI.key(n.t);if(dup[k])return;dup[k]=1;n.k=tags[i][0];n.l=tags[i][1];n.id=sym+"|"+k;all.push(n)})});
 N.busy=0;
 if(!ok){N.err=1;N.t=Date.now();if(!N.items.length)N.st="err";newsUI();return}
 var first=!N.loaded[sym];N.loaded[sym]=1;N.err=0;
 all.sort(function(a,b){return(+b.d||0)-(+a.d||0)});all=all.slice(0,60);
 all.forEach(function(n){n.a=AI.analyzeItem(n,sym);n.isNew=!first&&!S.nseen[n.id];S.nseen[n.id]=1});
 N.items=all;N.nnew=all.filter(function(n){return n.isNew}).length;N.sum=AI.summarize(all,sym);N.st="ok";N.t=Date.now();
 newsUI();vaUI();
}
function ago(d){var m=Math.round((Date.now()-d)/6e4);if(isNaN(m))return"";return m<1?"now":m<60?m+" min":m<1440?Math.round(m/60)+" h":Math.round(m/1440)+" d"}
var SGN={BUY:["b","BUY","ទិញ"],SELL:["s","SELL","លក់"],NEUTRAL:["w","NEUTRAL","អព្យាក្រឹត"]};
function card(n,full){
 var a=n.a||{s:0,dir:"NEUTRAL",why:[]},g=SGN[a.dir],arrow=a.dir==="NEUTRAL"&&a.lean?(a.lean==="up"?" \u25b2":" \u25bc"):"",
  tag=n.k==="world"?'World <span class="km" lang="km">\u1796\u17b7\u1797\u1796\u179b\u17c4\u1780</span>':esc(name(S.sym)),
  why=a.why.slice(0,full?2:1).map(function(x){return'<div class="nw-r '+(x.w>0?"up":"dn")+'"><span>'+(x.w>0?"\u25b2 ":"\u25bc ")+esc(x.en)+'</span><em class="km" lang="km">'+esc(x.km)+'</em></div>'}).join("");
 return'<article class="nw-card '+g[0]+(n.isNew?" new":"")+'"><div class="nw-meta"><span class="nw-src">'+esc(n.s||"News")+(ago(n.d)?" \u00b7 "+ago(n.d):"")+'</span><span class="nw-tag">'+tag+'</span><span class="nw-tag lg">'+(n.l==="km"?"\u1781\u17d2\u1798\u17c2\u179a":"EN")+'</span>'+(n.isNew?'<span class="nw-new">NEW</span>':"")+'</div>'+
  '<a class="nw-t'+(n.l==="km"?" km":"")+'" lang="'+n.l+'" href="'+esc(n.u)+'" target="_blank" rel="noopener noreferrer">'+esc(n.t)+'</a>'+
  '<div class="nw-ai"><span class="nw-pill '+g[0]+'">'+g[1]+arrow+' <span class="km" lang="km">'+g[2]+'</span></span>'+(why?'<div class="nw-why">'+why+'</div>':"")+'</div></article>';
}
function techSum(){if(!S.cs||S.cs.length<210)return null;var r=analyze(S.cs),s=0;r.R.forEach(function(x){s+=x.v});return s}
function aiHTML(combo){
 var sm=S.news.sum;
 if(!sm)return S.news.st==="err"?'<p class="mut">The AI reading needs headlines first. <span class="km" lang="km">ការវិភាគត្រូវការព័ត៌មានជាមុនសិន។</span></p>':'<p class="mut">Reading the news\u2026 <span class="km" lang="km">កំពុងអានព័ត៌មាន…</span></p>';
 var g=sm.dir==="BUY"?SGN.BUY:sm.dir==="SELL"?SGN.SELL:["w","WAIT","រង់ចាំ"],ex=AI.explain(sm,S.sym),pos=Math.max(4,Math.min(96,50+sm.avg/4*46)),t=combo?techSum():null,cb=t===null?"":AI.combine(sm,t);
 return'<div class="va-top"><div class="va-dir '+g[0]+'">'+g[1]+'<span class="km" lang="km">'+g[2]+'</span></div><div class="va-meta"><b>AI news reading \u00b7 '+esc(name(S.sym))+'</b><span>Confidence '+sm.conf+'% <span class="km" lang="km">ទំនុកចិត្ត '+sm.conf+'%</span></span><span>Read '+sm.n+' headlines <span class="km" lang="km">បានអាន '+sm.n+' ព័ត៌មាន</span></span></div><div class="va-gauge" title="Sell to Buy"><i style="left:'+pos+'%"></i></div></div>'+
  '<div class="ai-say"><p>'+esc(ex.en)+'</p><p class="km" lang="km">'+esc(ex.km)+'</p></div>'+
  '<div class="ai-cnt"><span class="up">\u25b2 '+sm.up+' bullish <span class="km" lang="km">ឡើង</span></span><span class="dn">\u25bc '+sm.dn+' bearish <span class="km" lang="km">ធ្លាក់</span></span><span>\u2022 '+sm.neu+' neutral <span class="km" lang="km">អព្យាក្រឹត</span></span></div>'+
  (cb?'<div class="ai-comb '+cb.cls+'"><b>News + chart \u00b7 ព័ត៌មាន + ក្រាហ្វិក</b><span>'+esc(cb.en)+'</span><span class="km" lang="km">'+esc(cb.km)+'</span></div>':"")+
  '<p class="sg-note">A rule-based news reader: it scores headlines with keywords and market logic, so it can miss sarcasm or fresh stories. Not financial advice. <span class="km" lang="km">ជាកម្មវិធីអានព័ត៌មានតាមច្បាប់ អាចខុសបាន។ មិនមែនជាដំបូន្មានវិនិយោគទេ។</span></p>';
}
function feedHTML(list,lim,full){
 var N=S.news;
 if(N.st==="load"&&!N.items.length)return'<p class="mut nw-empty">Loading news\u2026 <span class="km" lang="km">កំពុងផ្ទុកព័ត៌មាន…</span></p>';
 if(N.st==="err")return'<p class="mut nw-empty">News could not be loaded. A news source may be blocked or busy; it retries every 90 seconds. <span class="km" lang="km">មិនអាចទាញយកព័ត៌មានបានទេ។ នឹងព្យាយាមម្ដងទៀតរៀងរាល់ ៩០ វិនាទី។</span></p>';
 return list.length?list.slice(0,lim).map(function(n){return card(n,full)}).join(""):'<p class="mut nw-empty">No headlines for this filter. <span class="km" lang="km">មិនមានព័ត៌មានតាមតម្រងនេះទេ។</span></p>';
}
function filtersHTML(){
 var f=S.nf,c=function(k,v,t){var on=f[k]===v;return'<button class="nw-chip'+(on?" on":"")+'" data-nf="'+k+":"+v+'" aria-pressed="'+on+'">'+t+'</button>'};
 return'<div class="nw-chips" role="group" aria-label="Language">'+c("l","all","All \u00b7 <span class=\"km\" lang=\"km\">ទាំងអស់</span>")+c("l","en","English")+c("l","km","<span class=\"km\" lang=\"km\">ខ្មែរ</span>")+'</div>'+
  '<div class="nw-chips" role="group" aria-label="Topic">'+c("t","all","All news")+c("t","asset",esc(name(S.sym)))+c("t","world","World \u00b7 <span class=\"km\" lang=\"km\">ពិភពលោក</span>")+'</div>';
}
function newsTick(){
 var e=$("#nw-st");if(!e||!S)return;var N=S.news;
 if(N.busy){e.innerHTML='Updating\u2026 <span class="km" lang="km">កំពុងធ្វើបច្ចុប្បន្នភាព…</span>';return}
 if(!N.t){e.textContent="";return}
 var left=Math.max(0,Math.round((N.t+NEWS_EVERY-Date.now())/1000));
 e.innerHTML=(N.err?'Could not refresh, showing earlier news \u00b7 ':'Updated '+new Date(N.t).toLocaleTimeString()+(N.nnew?' \u00b7 <b>'+N.nnew+' new</b>':'')+' \u00b7 ')+'next in '+left+'s <span class="km" lang="km">ព័ត៌មានថ្មីក្នុង '+left+' វិនាទី</span>';
}
function newsPage(){
 return'<div class="sg-pg nw-pg"><div class="nw-head"><h3 id="nw-ttl"></h3><div class="nw-live"><span class="nw-stw"><span class="nw-dot" aria-hidden="true"></span><span class="nw-st" id="nw-st"></span></span><button class="tm-gen sm" data-nr="1">Refresh <span class="km" lang="km">ផ្ទុកឡើងវិញ</span></button></div></div><div class="ai" id="nw-ai"></div><div class="nw-filters" id="nw-fl"></div><div class="nw-feed" id="nw-feed" aria-live="polite"></div><p class="sg-note">World and asset headlines come from Google News in English and Khmer and refresh every 90 seconds. Each headline is read by the news reader above. Click a headline to open the publisher.</p></div>';
}
function newsUI(){
 if(!S)return;var N=S.news,o=$("#ov-news"),oa=$("#ov-ai"),pg=$("#pg-nw");
 if(oa)oa.innerHTML=aiHTML(false);
 if(o)o.innerHTML=feedHTML(N.items,6,false);
 if(pg&&!pg.hidden){
  if(!$("#nw-feed"))pg.innerHTML=newsPage();
  var f=S.nf,list=N.items.filter(function(n){return(f.l==="all"||n.l===f.l)&&(f.t==="all"||n.k===f.t)});
  $("#nw-ttl").innerHTML='News <span class="km" lang="km">ព័ត៌មាន</span> \u00b7 '+esc(name(S.sym))+' + World';
  $("#nw-ai").innerHTML=aiHTML(true);$("#nw-fl").innerHTML=filtersHTML();$("#nw-feed").innerHTML=feedHTML(list,40,true);
 }
 newsTick();
}
/* ---------- buy / sell analysis (English + Khmer) ---------- */
function kmR(i,v,t){
 if(i===0)return v>0?"តម្លៃនៅលើ EMA20 និង EMA50 (និន្នាការឡើងរយៈពេលខ្លី)":v<0?"តម្លៃនៅក្រោម EMA20 និង EMA50 (និន្នាការចុះរយៈពេលខ្លី)":"និន្នាការរយៈពេលខ្លីចម្រុះ";
 if(i===1)return v>0?"EMA50 លើ EMA200 (និន្នាការធំឡើង)":"EMA50 ក្រោម EMA200 (និន្នាការធំចុះ)";
 if(i===2)return v>0?"សន្ទុះ MACD កំពុងកើន":v<0?"សន្ទុះ MACD កំពុងថយ":"សន្ទុះ MACD មិនប្រែប្រួល";
 if(i===3){var n=(t.match(/\d+/)||[""])[0];return"RSI "+n+": "+(/oversold/.test(t)?"លើសកម្រិតលក់ (អាចងើបឡើង)":/overbought/.test(t)?"លើសកម្រិតទិញ (ហានិភ័យធ្លាក់)":/bullish/.test(t)?"សន្ទុះឡើង":/bearish/.test(t)?"សន្ទុះចុះ":"អព្យាក្រឹត")}
 return v>0?"ទម្លុះកម្រិតខ្ពស់ក្នុង ២០ ទៀន":v<0?"ធ្លាក់ក្រោមកម្រិតទាបក្នុង ២០ ទៀន":"តម្លៃស្ថិតក្នុងចន្លោះ ២០ ទៀន";
}
function vaUI(){
 var e=$("#ov-va");if(!e||!S)return;
 if(!S.cs||S.cs.length<210){e.innerHTML='<p class="mut">Loading candles for the analysis\u2026 <span class="km" lang="km">កំពុងផ្ទុកទិន្នន័យ…</span></p>';return}
 var r=analyze(S.cs),sum=0;r.R.forEach(function(x){sum+=x.v});
 var dir=sum>=2?"BUY":sum<=-2?"SELL":"WAIT",cl=dir==="BUY"?"b":dir==="SELL"?"s":"w",km=dir==="BUY"?"ទិញ":dir==="SELL"?"លក់":"រង់ចាំ",conf=Math.round(Math.abs(sum)/5*100);
 var kk=dir==="BUY"?"ការវិភាគបង្ហាញថាគួរទិញ":dir==="SELL"?"ការវិភាគបង្ហាញថាគួរលក់":"សញ្ញាមិនទាន់ច្បាស់ ត្រូវរង់ចាំ";
 var en=dir==="WAIT"?"Signals disagree. Wait for a clearer setup.":"The checks lean "+dir.toLowerCase()+"."+(Math.abs(sum)<4?" Moderate strength: the signal generator only saves a trade at 4 of 5.":" Strong agreement.");
 var p=S.price||S.cs[S.cs.length-1].close,P=function(v){return fmt(v,S.prec)},a=atrF(S.cs,14),k=dir==="BUY"?1:-1;
 var lv=dir==="WAIT"?"":'<div class="sg-lv"><div>Entry · តម្លៃចូល<b>'+P(p)+'</b></div><div class="dn">Stop loss · កាត់ខាត<b>'+P(p-k*1.5*a)+'</b></div><div class="up">TP1 · យកចំណេញ ១<b>'+P(p+k*2.25*a)+'</b></div><div class="up">TP2 · យកចំណេញ ២<b>'+P(p+k*4.5*a)+'</b></div></div>';
 var why=r.R.map(function(x,i){return'<li class="'+(x.v>0?"up":x.v<0?"dn":"")+'">'+(x.v>0?"&#9650; ":x.v<0?"&#9660; ":"&bull; ")+esc(x.t)+'<em class="km" lang="km">'+kmR(i,x.v,x.t)+'</em></li>'}).join("");
 var N=S.news.sum,cb=N?AI.combine(N,sum):null,nt=cb?'<div class="ai-comb '+cb.cls+'"><b>AI news + chart \u00b7 ព័ត៌មាន + ក្រាហ្វិក</b><span>'+esc(cb.en)+'</span><span class="km" lang="km">'+esc(cb.km)+'</span></div>':"";
 e.innerHTML='<div class="va-top"><div class="va-dir '+cl+'">'+dir+'<span class="km" lang="km">'+km+'</span></div><div class="va-meta"><b>'+esc(name(S.sym))+' \u00b7 '+S.tf+'</b><span>Confidence '+conf+'% <span class="km" lang="km">ទំនុកចិត្ត '+conf+'%</span></span><span>'+en+'</span><span class="km" lang="km">'+kk+'</span></div><div class="va-gauge" title="Sell to Buy"><i style="left:'+(50+sum*10)+'%"></i></div></div>'+lv+'<ul class="sg-why va-why">'+why+'</ul>'+nt+'<p class="sg-note">Based on the selected chart and timeframe, updated live. Not financial advice; no signal is guaranteed. <span class="km" lang="km">មិនមែនជាដំបូន្មានវិនិយោគទេ។ គ្មានសញ្ញាណាធានាថាឈ្នះឡើយ។ សូមប្រើ Stop Loss ហើយប្រថុយតែផ្នែកតូចនៃទុន។</span></p>';
}
function candleMsg(k){
 if(!S||!S.cs.length)return;
 var t=k[0]/1000+off,L=S.cs[S.cs.length-1];if(t<L.time)return;
 var o=k[1],c=k[4],cn={time:t,open:o,high:k[2],low:k[3],close:c};
 S.candle.update(cn);S.vol.update({time:t,value:k[5],color:c>=o?UPA:DNA});
 if(L.time===t)S.cs[S.cs.length-1]=cn;else S.cs.push(cn);
 S.area.update({time:t,value:c});var a=ema(S.cs,20),b=ema(S.cs,50);if(a.length)S.e20.update(a[a.length-1]);if(b.length)S.e50.update(b[b.length-1]);
 S.price=c;bbLive();track(S.sym,c);head();
}
function tape(){
 var e=$("#tm-tape");if(!e)return;
 if(!e.firstChild){var h=SYMS.map(function(s){return '<span class="tp" data-s="'+s[0]+'"><b>'+(s[2]?"XAUUSD":s[0].replace("USDT",""))+'</b><i>--</i><u></u></span>'}).join("");e.innerHTML='<div class="tp-in">'+h+h+'</div>'}
 e.querySelectorAll(".tp").forEach(function(x){var q=S.tick[x.dataset.s];if(!q)return;var ch=q.o?(q.c-q.o)/q.o*100:0,u=x.querySelector("u");x.querySelector("i").textContent=fmt(q.c,prec(q.c));u.textContent=(ch>=0?"+":"")+ch.toFixed(2)+"%";u.className=ch>=0?"up":"dn"});
}
function head(){
 if(!S||!$("#tm-name"))return;
 var t=S.tick[S.sym],p=S.prec;
 $("#tm-name").textContent=name(S.sym);
 $("#tm-price").textContent=S.price?fmt(S.price,p):"--";
 var ch=t&&t.o?(t.c-t.o)/t.o*100:null,e=$("#tm-chg");
 e.textContent=ch===null?"":(ch>=0?"+":"")+ch.toFixed(2)+"%";e.className=ch===null?"":(ch>=0?"up":"dn");
 $("#tm-price").className="tm-price "+(ch===null?"":ch>=0?"up":"dn");
 var pe=$("#tm-price");if(S.price&&S.pp&&S.price!==S.pp){pe.classList.remove("fu","fd");void pe.offsetWidth;pe.classList.add(S.price>S.pp?"fu":"fd")}S.pp=S.price;if(Date.now()-(S.ti||0)>600){S.ti=Date.now();indUI();planNow()}if(!S.hover&&S.cs.length)leg(S.cs[S.cs.length-1]);
 $("#tm-h").textContent=t?fmt(t.h,p):"--";$("#tm-l").textContent=t?fmt(t.l,p):"--";$("#tm-v").textContent=t?fmt(t.v,0)+" "+S.sym.replace("USDT",""):"--";
 var os=$("#ov-sym"),ot=$("#ov-tf");if(os)os.value=S.sym;if(ot)ot.value=S.tf;cards();
 var bs=S.el.querySelectorAll("[data-tf]");for(var i=0;i<bs.length;i++)bs[i].classList.toggle("on",bs[i].dataset.tf===S.tf);
}
function list(){
 tape();var el=$("#tm-list");if(!el)return;
 el.innerHTML=SYMS.map(function(s){
  var t=S.tick[s[0]],ch=t&&t.o?(t.c-t.o)/t.o*100:null;
  return '<button class="tm-row'+(s[0]===S.sym?" on":"")+'" data-sym="'+s[0]+'"><span><b>'+(s[2]?"XAUUSD":s[0].replace("USDT",""))+'</b><small>'+s[1]+'</small></span>'+spk(s[0],ch===null||ch>=0)+'<span class="r"><em class="'+(S.dir[s[0]]||"")+'">'+(t?fmt(t.c,prec(t.c)):"--")+'</em><small class="'+(ch===null?"":ch>=0?"up":"dn")+'" style="display:block">'+(ch===null?"":(ch>=0?"+":"")+ch.toFixed(2)+"%")+'</small></span></button>';
 }).join("");
}
function zoom(a){
 if(!S||!S.chart)return;
 var ts=S.chart.timeScale();
 if(a==="fit")return ts.fitContent();
 if(a==="now")return ts.scrollToRealTime();
 var r=ts.getVisibleLogicalRange();if(!r)return;
 var c=(r.from+r.to)/2,half=(r.to-r.from)/2*(a==="in"?.65:1.5);
 ts.setVisibleLogicalRange({from:c-half,to:c+half});
}
window.OrbitTerminal={mount:mount,unmount:unmount};
})();
