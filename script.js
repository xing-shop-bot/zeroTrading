(function(){
"use strict";
/* ---------- API layer: uses the Node server if it is running, otherwise saves in this browser ---------- */
var LOCAL=null;
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
async function sha(pw,salt){
 try{var b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(salt+pw));return Array.from(new Uint8Array(b)).map(function(x){return x.toString(16).padStart(2,"0")}).join("")}
 catch(e){var h=5381;(salt+pw).split("").forEach(function(c){h=((h<<5)+h+c.charCodeAt(0))>>>0});return "x"+h.toString(16)}
}
function lerr(m,f,data){var e=new Error(m);e.field=f;if(data){e.data=data;e.status=429}return e}
function pub(u){return{id:u.id,name:u.name,email:u.email,created_at:new Date(u.created||Date.now()).toISOString()}}
async function local(path,body){
 var list=LS.get("orbit:users",[]);body=body||{};
 if(path==="stats")return{users:list.length};
 if(path==="register"){
  var n=String(body.name||"").trim(),m=String(body.email||"").trim().toLowerCase(),p=String(body.password||"");
  if(n.length<2)throw lerr("Enter your full name.","name");
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m))throw lerr("Enter a valid email.","email");
  if(p.length<8)throw lerr("Use at least 8 characters.","pw");
  if(list.some(function(u){return u.email===m}))throw lerr("This email already has an account. Try logging in.","email");
  var salt=Math.random().toString(36).slice(2,10),u={id:Date.now().toString(36)+salt,name:n,email:m,salt:salt,hash:await sha(p,salt),created:Date.now()};
  list.push(u);LS.set("orbit:users",list);LS.set("orbit:session",{email:m});return{user:pub(u)};
 }
 if(path==="login"){
  var em=String(body.email||"").trim().toLowerCase(),f=list.filter(function(u){return u.email===em})[0];
  if(!f||await sha(String(body.password||""),f.salt)!==f.hash)throw lerr("Email or password is incorrect.","pw");
  LS.set("orbit:session",{email:em});return{user:pub(f)};
 }
 if(path==="logout"){LS.set("orbit:session",null);return{ok:true}}
 var ss=LS.get("orbit:session",null),me=ss&&list.filter(function(u){return u.email===ss.email})[0];
 if(!me)throw lerr("Please log in.");
 var LIM={normal:3,pro:15,vip:null};
  function lday(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate()}
  function linfo(u){var pl=u.plan||"normal";if(pl!=="normal"&&u.until&&u.until<Date.now())pl="normal";var n=u.use&&u.use.d===lday()?u.use.n:0,t=new Date();t.setHours(24,0,0,0);
   return{plan:pl,limit:LIM[pl],used:n,until:pl==="normal"?null:new Date(u.until).toISOString(),resets_at:t.getTime(),history:u.hist||[],local:true}}
  if(path==="plan")return linfo(me);
  if(path==="use"){var inf=linfo(me);if(inf.limit!==null&&inf.used>=inf.limit)throw lerr("Daily limit reached.","",inf);me.use={d:lday(),n:inf.used+1};LS.set("orbit:users",list);return linfo(me)}
  if(path==="tradeplan"){var i2=linfo(me);if(i2.plan==="normal"){var e3=new Error("Trade plans are for Pro and VIP members. Upgrade your plan to use them.");e3.status=403;e3.data=Object.assign({locked:true},i2);throw e3}if(i2.limit!==null&&i2.used>=i2.limit)throw lerr("Daily limit reached.","",i2);me.use={d:lday(),n:i2.used+1};LS.set("orbit:users",list);return linfo(me)}
  if(path==="redeem")throw lerr("Redeeming codes needs the backend server (cd backend, npm start). Local mode cannot verify codes.");
  if(path==="demo"){var k=String(body.plan);if(!LIM.hasOwnProperty(k))throw lerr("Unknown plan.");me.plan=k;me.until=k==="normal"?null:Date.now()+30*864e5;if(k!=="normal"){me.hist=me.hist||[];me.hist.unshift({plan:k,days:30,at:new Date().toISOString(),code:"DEMO"})}LS.set("orbit:users",list);return linfo(me)}
  if(path==="me")return{user:pub(me)};
 if(path==="members")return{members:list.map(pub).reverse()};
 throw lerr("Unknown request.");
}
async function api(path,method,body){
 if(LOCAL===null){try{var t=await fetch("/api/stats",{credentials:"same-origin"});var j=await t.json();LOCAL=!(t.ok&&typeof j.users==="number")}catch(e){LOCAL=true}}
 if(LOCAL)return local(path,body);
 var r=await fetch("/api/"+path,{method:method||"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined,credentials:"same-origin"});
 var d={};try{d=await r.json()}catch(e){}
 if(!r.ok){var er=new Error(d.error||"Something went wrong. Try again.");er.field=d.field;er.data=d;er.status=r.status;throw er}
 return d;
}
/* ---------- helpers ---------- */
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
function toast(t,k){var d=document.createElement("div");d.className="t "+(k||"ok");d.textContent=t;$("#toasts").appendChild(d);setTimeout(function(){d.remove()},3200)}
function field(id,label,type,extra){return '<div class="field" id="f-'+id+'"><input id="'+id+'" type="'+type+'" placeholder=" " '+(extra||"")+'><label for="'+id+'">'+label+'</label>'+(type==="password"?'<button type="button" class="eye" data-eye="'+id+'" aria-label="Show password">👁</button>':"")+'</div><div class="msg" id="m-'+id+'"></div>'}
function setErr(id,m){var f=$("#f-"+id);f.classList.toggle("err",!!m);$("#m-"+id).textContent=m||""}
function score(p){var s=0;if(p.length>=8)s++;if(p.length>=12)s++;if(/[A-Z]/.test(p)&&/[a-z]/.test(p))s++;if(/\d/.test(p))s++;if(/[^A-Za-z0-9]/.test(p))s++;return Math.min(s,4)}
/* ---------- views ---------- */
function showLogin(){
 setTab(false);
 $("#view").innerHTML='<form id="frm" novalidate><h2>Welcome back</h2><p class="sub">Log in to open your dashboard.</p>'+
 field("email","Email","email",'autocomplete="email"')+field("pw","Password","password",'autocomplete="current-password"')+
 '<div class="row"><label><input type="checkbox" id="rem" checked> Keep me signed in</label></div>'+
 '<button class="go" type="submit">Log in</button></form><div class="swap">New here? <button class="link" id="to">Create an account</button></div>';
 $("#to").onclick=showReg;

 $("#frm").onsubmit=onLogin;wire();
}
function showReg(){
 setTab(true);
 $("#view").innerHTML='<form id="frm" novalidate><h2>Create your account</h2><p class="sub">It takes less than a minute.</p>'+
 field("name","Full name","text",'autocomplete="name"')+field("email","Email","email",'autocomplete="email"')+field("pw","Password","password",'autocomplete="new-password"')+
 '<div class="meter"><b id="bar"></b></div><p class="hint" id="hint">Use 8+ characters with a number and a symbol.</p>'+
 field("pw2","Confirm password","password",'autocomplete="new-password"')+
 '<button class="go" type="submit">Create account</button></form><div class="swap">Already a member? <button class="link" id="to">Log in</button></div>';
 $("#to").onclick=showLogin;
 $("#pw").oninput=function(){var s=score(this.value),c=["#ff6b81","#ff9f5c","#f4d35e","#2de2c5"],t=["Too weak","Weak","Okay","Strong"];
  var b=$("#bar");b.style.width=this.value?(s*25||12)+"%":"0";b.style.background=c[Math.max(s-1,0)];$("#hint").textContent=this.value?t[Math.max(s-1,0)]:"Use 8+ characters with a number and a symbol."};
 $("#frm").onsubmit=onReg;wire();
}
function setTab(reg){$("#tabs").classList.toggle("reg",reg);$("#t-login").setAttribute("aria-selected",!reg);$("#t-reg").setAttribute("aria-selected",reg)}
function wire(){
 document.querySelectorAll("[data-eye]").forEach(function(b){b.onclick=function(){var i=$("#"+b.dataset.eye),s=i.type==="password";i.type=s?"text":"password";b.textContent=s?"🙈":"👁";b.setAttribute("aria-label",s?"Hide password":"Show password")}});
 document.querySelectorAll(".field input").forEach(function(i){i.addEventListener("input",function(){setErr(i.id,"")})});
 var f=document.querySelector(".field input");if(f)f.focus();
}
function bad(){var b=$("#board");b.classList.remove("shake");void b.offsetWidth;b.classList.add("shake")}
async function busy(fn){var b=$(".go");b.disabled=true;var o=b.textContent;b.textContent="Working…";try{await fn()}finally{if(b){b.disabled=false;b.textContent=o}}}
/* ---------- actions ---------- */
function fail(e){if(e.field&&$("#f-"+e.field))setErr(e.field,e.message);else toast(e.message,"bad");bad()}
async function onReg(e){
 e.preventDefault();
 var n=$("#name").value.trim(),m=$("#email").value.trim().toLowerCase(),p=$("#pw").value,p2=$("#pw2").value,ok=true;
 if(n.length<2){setErr("name","Enter your full name.");ok=false}
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)){setErr("email","Enter a valid email, like you@example.com.");ok=false}
 if(p.length<8||score(p)<2){setErr("pw","Use at least 8 characters with a mix of letters and numbers.");ok=false}
 if(p2!==p){setErr("pw2","Passwords don't match.");ok=false}
 if(!ok)return bad();
 await busy(async function(){
  try{var d=await api("register","POST",{name:n,email:m,password:p});toast("Account created. Welcome, "+d.user.name.split(" ")[0]+"!");openDash()}catch(er){fail(er)}
 });
}
async function onLogin(e){
 e.preventDefault();
 var m=$("#email").value.trim().toLowerCase(),p=$("#pw").value,ok=true;
 if(!m){setErr("email","Enter your email.");ok=false}
 if(!p){setErr("pw","Enter your password.");ok=false}
 if(!ok)return bad();
 await busy(async function(){
  try{var d=await api("login","POST",{email:m,password:p,remember:$("#rem").checked});toast("Logged in. Good to see you, "+d.user.name.split(" ")[0]+".");openDash()}catch(er){fail(er)}
 });
}
function stats(){api("stats").then(function(d){var n=d.users;$("#st-users").textContent=n+(n===1?" member":" members")}).catch(function(){})}
async function openDash(){
 var me,list;
 try{me=(await api("me")).user;list=(await api("members")).members}
 catch(e){$("#dash").style.display="none";$("#board").style.display="grid";stats();return showLogin()}
 $("#board").style.display="none";var d=$("#dash");d.style.display="block";
 var rows=list.map(function(x){return '<tr class="'+(x.id===me.id?"me":"")+'"><td>'+esc(x.name)+(x.id===me.id?" (you)":"")+'</td><td>'+esc(x.email)+'</td><td>'+esc(x.created_at.slice(0,10))+'</td></tr>'}).join("");
 d.innerHTML='<header><div class="who"><div class="av">'+esc(me.name.charAt(0).toUpperCase())+'</div><div><h2>'+greet()+', '+esc(me.name.split(" ")[0])+'</h2><p>'+esc(me.email)+' &middot; <span id="clk"></span></p></div></div><div class="hbtn"><span class="plan-slot" id="plan-slot"></span><button class="out" id="fs">&#x26F6; Full screen</button><button class="out" id="out">Log out</button></div></header><div id="term"></div>';
 d.classList.add("wide");OrbitTerminal.mount(document.getElementById("term"),me,{api:api,toast:toast});
 document.getElementById("fs").onclick=function(){var r=document.documentElement;if(document.fullscreenElement)document.exitFullscreen();else if(r.requestFullscreen)r.requestFullscreen()};
 $("#out").onclick=async function(){OrbitTerminal.unmount();$("#dash").classList.remove("wide");try{await api("logout","POST",{})}catch(e){}toast("Logged out");openDash()};
}
$("#t-login").onclick=showLogin;$("#t-reg").onclick=showReg;
$("#theme").onclick=function(){var r=document.documentElement,l=getComputedStyle(r).getPropertyValue("--bg").trim()==="#f1eeff";r.dataset.theme=l?"dark":"light"};
/* ---------- particle background ---------- */
var cv=$("#fx"),cx=cv.getContext("2d"),P=[],W,H,mx=-999,my=-999;
function size(){W=cv.width=innerWidth;H=cv.height=innerHeight;P=Array.from({length:Math.min(70,Math.floor(W/16))},function(){return{x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.4,vy:(Math.random()-.5)*.4}})}
addEventListener("resize",size);addEventListener("pointermove",function(e){mx=e.clientX;my=e.clientY});size();
(function loop(){
 cx.clearRect(0,0,W,H);cx.fillStyle="rgba(150,130,255,.8)";
 P.forEach(function(a,i){a.x=(a.x+a.vx+W)%W;a.y=(a.y+a.vy+H)%H;cx.beginPath();cx.arc(a.x,a.y,1.6,0,6.3);cx.fill();
  for(var j=i+1;j<P.length;j++){var b=P[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d<120){cx.strokeStyle="rgba(150,130,255,"+(.25*(1-d/120))+")";cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(b.x,b.y);cx.stroke()}}
  var dm=Math.hypot(a.x-mx,a.y-my);if(dm<160){cx.strokeStyle="rgba(45,226,197,"+(.5*(1-dm/160))+")";cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(mx,my);cx.stroke()}});
 requestAnimationFrame(loop);
})();
function greet(){var h=new Date().getHours();return h<12?"Good morning":h<18?"Good afternoon":"Good evening"}
if(!matchMedia("(prefers-reduced-motion:reduce)").matches){var bd=$("#board");addEventListener("pointermove",function(e){if(bd.style.display==="none")return;var x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;bd.style.transform="perspective(1200px) rotateY("+(x*6)+"deg) rotateX("+(-y*6)+"deg)"})}
/* ---------- start ---------- */
stats();openDash();
})();
