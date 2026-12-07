/* HONG PLUS API — Cloudflare Pages Function
   Needs: KV binding HP · secret ADMIN_PASS (admin password) · optional secrets TG_TOKEN, TG_CHAT (Telegram) */
const J=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...h}});
const enc=new TextEncoder();
async function hmac(key,msg){const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,enc.encode(msg));return [...new Uint8Array(s)].map(b=>b.toString(16).padStart(2,'0')).join('')}
function same(a,b){a=String(a);b=String(b);let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0}
/* ---- TOTP (RFC 6238) ---- */
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(b){let bits=0,v=0,o='';for(const x of b){v=(v<<8)|x;bits+=8;while(bits>=5){o+=B32[(v>>>(bits-5))&31];bits-=5}}if(bits>0)o+=B32[(v<<(5-bits))&31];return o}
function b32dec(s){s=String(s).toUpperCase().replace(/[^A-Z2-7]/g,'');let bits=0,v=0;const o=[];for(const c of s){v=(v<<5)|B32.indexOf(c);bits+=5;if(bits>=8){o.push((v>>>(bits-8))&255);bits-=8}}return new Uint8Array(o)}
async function hotp(secret,ctr){const k=await crypto.subtle.importKey('raw',b32dec(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);const m=new Uint8Array(8);let c=ctr;for(let i=7;i>=0;i--){m[i]=c&255;c=Math.floor(c/256)}const h=new Uint8Array(await crypto.subtle.sign('HMAC',k,m));const o=h[19]&15;const n=((h[o]&127)<<24|h[o+1]<<16|h[o+2]<<8|h[o+3])%1e6;return String(n).padStart(6,'0')}
async function totpOk(secret,code){code=String(code||'').replace(/\D/g,'');if(code.length!==6)return false;const t=Math.floor(Date.now()/30000);for(const d of [-1,0,1])if(same(await hotp(secret,t+d),code))return true;return false}
const cleanUser=u=>String(u||'').trim().toLowerCase();
async function getAuth(env){try{return JSON.parse(await env.HP.get('auth')||'null')}catch(e){return null}}
const tkKey=(env,a)=>env.ADMIN_PASS+'|'+a.totp+'|'+(a.epoch||0);
async function makeToken(env,a){const exp=Date.now()+8*3600e3;return exp+'.'+await hmac(tkKey(env,a),'hp-admin.'+a.user+'.'+exp)}
async function okToken(env,req){const a=await getAuth(env);if(!a)return false;const t=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');const [exp,sig]=t.split('.');if(!exp||!sig||!(+exp>Date.now()))return false;return same(sig,await hmac(tkKey(env,a),'hp-admin.'+a.user+'.'+exp))}
async function rlCheck(env,req){const ip=req.headers.get('cf-connecting-ip')||'x',key='rl:'+ip,n=+(await env.HP.get(key)||0);return{key,n}}
async function rlFail(env,r){await env.HP.put(r.key,String(r.n+1),{expirationTtl:900})}
const LIDS=['la','th','hn','hns','hnv','my'];
/* best-effort per-isolate rate limit for public endpoints (no storage cost) */
const RL=new Map();function limited(req,bucket,max,winMs){const ip=req.headers.get('cf-connecting-ip')||'x',k=bucket+'|'+ip,now=Date.now();let e=RL.get(k);if(!e||now>e.r){e={n:0,r:now+winMs};RL.set(k,e)}e.n++;if(RL.size>5000)for(const [kk,v] of RL)if(now>v.r)RL.delete(kk);return e.n>max}
/* ---- D1 analytics ---- */
let dbReady=false;
async function db(env){if(!env.DB)return null;if(!dbReady){await env.DB.batch([
  env.DB.prepare('CREATE TABLE IF NOT EXISTS hits(ts INTEGER,day TEXT,hour INTEGER,vid TEXT,view TEXT,lang TEXT,dev TEXT,lid TEXT)'),
  env.DB.prepare('CREATE INDEX IF NOT EXISTS hits_day ON hits(day)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS orders(ts INTEGER,day TEXT,vid TEXT,lid TEXT,type TEXT,num TEXT,amt INTEGER,paid INTEGER)'),
  env.DB.prepare('CREATE INDEX IF NOT EXISTS orders_day ON orders(day)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS logins(ts INTEGER,ip TEXT,country TEXT,ua TEXT,user TEXT,ok INTEGER,step TEXT)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS tglog(ts INTEGER,ok INTEGER,text TEXT)')]);dbReady=true}return env.DB}
const bkk=(t=Date.now())=>new Date(t+7*3600e3);
const dayOf=t=>bkk(t).toISOString().slice(0,10);
const cut=(v,n)=>String(v==null?'':v).slice(0,n);
const VIEWS=['home','buy','history','results','wallet','menu','formulas','track','demo','about','check','settings','promo'];
async function logLogin(env,req,user,ok,step){try{const d=await db(env);if(!d)return;const ip=req.headers.get('cf-connecting-ip')||'';await d.prepare('INSERT INTO logins VALUES(?,?,?,?,?,?,?)').bind(Date.now(),ip.replace(/(\d+)\.(\d+)$/,'x.x').replace(/:[0-9a-f]*:[0-9a-f]*$/i,':x:x'),cut((req.cf||{}).country,4),cut(req.headers.get('user-agent'),160),cut(user,40),ok?1:0,cut(step,12)).run()}catch(e){}}

const httpsUrl=u=>typeof u==='string'&&u.length<=400&&/^https:\/\/[^\s<>"']+$/.test(u);
function cleanConfig(c){const o={};c=c&&typeof c==='object'?c:{};
  o.announce=typeof c.announce==='string'?c.announce.slice(0,400):'';
  o.announceOn=!!c.announceOn;
  o.links={};if(c.links&&typeof c.links==='object')for(const k of LIDS){const u=c.links[k];if(httpsUrl(u))o.links[k]=u}
  o.tgJoin=httpsUrl(c.tgJoin)&&/^https:\/\/t\.me\//.test(c.tgJoin)?c.tgJoin:'';
  o.contact=httpsUrl(c.contact)?c.contact:'';
  o.live=httpsUrl(c.live)?c.live:'';
  o.updatedAt=typeof c.updatedAt==='string'?c.updatedAt.slice(0,40):'';
  o.hide=Array.isArray(c.hide)?c.hide.filter(x=>LIDS.includes(x)):[];
  o.results=(Array.isArray(c.results)?c.results:[]).filter(r=>r&&LIDS.includes(r.l)&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&/^\d{3,6}$/.test(r.main)&&/^\d{2}$/.test(r.bot2)).slice(-500).map(r=>({l:r.l,d:r.d,main:r.main,bot2:r.bot2}));
  return o}
async function getCfg(env){const s=await env.HP.get('config');try{return cleanConfig(JSON.parse(s||'{}'))}catch(e){return cleanConfig({})}}
async function tgCfg(env){let k={};try{k=JSON.parse(await env.HP.get('tg')||'{}')}catch(e){}return{token:env.TG_TOKEN||k.token||'',chat:env.TG_CHAT||k.chat||'',chatTitle:k.chatTitle||'',bot:k.bot||'',results:k.results!==false,daily:k.daily!==false,fromEnv:!!env.TG_TOKEN}}
async function tgApi(token,method,body){const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});return r.json().catch(()=>({ok:false,description:'bad-response'}))}
async function tg(env,text){const c=await tgCfg(env);if(!c.token||!c.chat)return{ok:false,error:'telegram-not-set'};
  const r=await fetch(`https://api.telegram.org/bot${c.token}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:c.chat,text:String(text).slice(0,4000),disable_web_page_preview:true})});
  const d=await r.json().catch(()=>({}));return{ok:!!d.ok,error:d.ok?undefined:(d.description||'telegram-error')}}
const TNAME={la:'หวยลาวพัฒนา',th:'หวยรัฐบาลไทย',hn:'ฮานอยปกติ',hns:'ฮานอยพิเศษ',hnv:'ฮานอย VIP',my:'มาเลย์ 4D'};
const ANM=['ปลาเล็ก','หอย','ห่าน','นกยูง','สิงโต','เสือ','หมู','กระต่าย','ควาย','นาก','สุนัข','ม้า','ช้าง','แมวบ้าน','หนู','ผึ้ง','นกกระยาง','แมวป่า','ผีเสื้อ','ตะขาบ','นกนางแอ่น','นกพิราบ','ลิง','กบ','เหยี่ยว','นาค','เต่า','ไก่','ปลาไหล','ปลาใหญ่','กุ้ง','งู','แมงมุม','กวาง','แพะ','อีเห็น','ตัวนิ่ม','เม่น','ปู','นกอินทรี'];
const thDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
async function asset(req,env,p){try{const u=new URL(p,req.url);const r=env.ASSETS?await env.ASSETS.fetch(new Request(u)):await fetch(u);return r.ok?await r.json():null}catch(e){return null}}
async function hook(path,req,env){const t=await tgCfg(env);if(!t.token||!t.chat)return{ok:false,error:'telegram-not-set'};
  const msgs=await asset(req,env,'/tg-msgs.json')||{};const site=new URL('/',req.url).origin+'/';const out=[];
  if(path==='/hook/notify'){if(!t.results)return{ok:true,skipped:'results-off'};
    const data=await asset(req,env,'/data.json')||{},cfg=await getCfg(env);const rows=[...(data.results||[]),...(cfg.results||[])].filter(r=>r&&TNAME[r.l]&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&/^\d{3,6}$/.test(r.main));
    let sent=null;try{sent=JSON.parse(await env.HP.get('tgsent')||'null')}catch(e){}
    const key=r=>r.l+'|'+r.d+'|'+r.main;
    if(!sent){await env.HP.put('tgsent',JSON.stringify(rows.map(key).slice(-400)));return{ok:true,init:true}}
    const set=new Set(sent),n0=set.size,recent=dayOf(Date.now()-10*864e5);
    for(const r of rows.filter(r=>!set.has(key(r))&&r.d>=recent).sort((a,b)=>a.d.localeCompare(b.d)).slice(0,20)){
      const t2=r.main.slice(-2),a=ANM[((+t2)+39)%40];
      const x=await tg(env,`🎉 ผล${TNAME[r.l]} งวด${thDate(r.d)}\n${r.l==='th'?'รางวัลที่ 1':'เลขรางวัล'}: ${r.main}\n3 ตัวบน ${r.main.slice(-3)} · 2 ตัวบน ${t2} · 2 ตัวล่าง ${r.bot2}\nนามสัตว์: ${a} (${((+t2)+39)%40+1})\n\nดูผลและเลขแนะนำงวดถัดไป: ${site}`);
      out.push({r:key(r),ok:x.ok});if(x.ok){set.add(key(r));const m=msgs[r.l];if(m&&m.after===r.d)await tg(env,m.text)}}
    if(set.size!==n0)await env.HP.put('tgsent',JSON.stringify([...set].slice(-400)));return{ok:true,sent:out}}
  if(!t.daily)return{ok:true,skipped:'daily-off'};const today=dayOf(),flag='daily:'+today;if(await env.HP.get(flag))return{ok:true,already:true};
  for(const l of Object.keys(TNAME)){const m=msgs[l];if(m&&m.draw===today){const x=await tg(env,m.text);out.push({l,ok:x.ok})}}
  await env.HP.put(flag,'1',{expirationTtl:3*86400});return{ok:true,sent:out}}
export async function onRequest({request:req,env:env0,params}){
  const env={...env0,ADMIN_PASS:env0.ADMIN_PASS||env0.HONG}; /* the owner saved the password secret under the name HONG */
  const path='/'+(params.path||[]).join('/'),m=req.method;
  if(m==='OPTIONS')return new Response(null,{status:204});
  if(!env.HP)return J({error:'kv-missing'},503);
  if(path==='/config'&&m==='GET'){const c=await getCfg(env);return J(c,200,{'cache-control':'public, max-age=30'})}
  if(path==='/track'){if(m!=='POST')return J({error:'method'},405);if(limited(req,'t',90,60e3))return J({ok:false},429);const d=await db(env).catch(()=>null);if(!d)return J({ok:false});let b={};try{b=JSON.parse((await req.text()).slice(0,4000))}catch(e){return J({ok:false},400)}
    const vid=/^[a-z0-9]{8,24}$/.test(b.vid)?b.vid:'',t=Date.now(),day=dayOf(t),lid=LIDS.includes(b.l)?b.l:'';if(!vid)return J({ok:false},400);
    if(b.k==='hit'){await d.prepare('INSERT INTO hits VALUES(?,?,?,?,?,?,?,?)').bind(t,day,bkk(t).getUTCHours(),vid,VIEWS.includes(b.v)?b.v:'other',['th','lo','en'].includes(b.lang)?b.lang:'',b.dev==='m'?'m':'d',lid).run()}
    else if(b.k==='order'&&lid&&Array.isArray(b.items)){const st=d.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)');const rows=b.items.slice(0,60).filter(x=>x&&/^\d{1,6}$/.test(x.num)).map(x=>st.bind(t,day,vid,lid,cut(x.type,20),x.num,Math.max(0,Math.min(1e9,Math.round(+x.amt||0))),b.paid?1:0));if(rows.length)await d.batch(rows)}
    return J({ok:true})}
  if(path==='/hook/notify'||path==='/hook/daily'){if(m!=='POST')return J({error:'method'},405);if(limited(req,'h',6,60e3))return J({ok:false},429);return J(await hook(path,req,env))}
  if(!path.startsWith('/admin/'))return J({error:'not-found'},404);
  if(limited(req,'a',120,60e3))return J({error:'too-many-requests'},429);
  if(m!=='POST')return J({error:'method'},405);
  if((req.headers.get('content-type')||'').indexOf('application/json')<0)return J({error:'json-only'},415);
  const len=+(req.headers.get('content-length')||0);if(len>200000)return J({error:'too-large'},413);
  let body={};try{body=await req.json()}catch(e){return J({error:'bad-json'},400)}
  if(!env.ADMIN_PASS||String(env.ADMIN_PASS).length<8)return J({error:'admin-pass-not-set'},503);
  if(path==='/admin/login'){
    const r=await rlCheck(env,req);if(r.n>=8)return J({error:'too-many-tries'},429);
    const user=cleanUser(body.user),a=await getAuth(env);
    if(!same(body.pass||'',env.ADMIN_PASS)||(a&&!same(user,a.user))){await rlFail(env,r);await logLogin(env,req,user,0,'password');return J({error:'wrong-login'},401)}
    if(!a){ /* first time: choose the username and bind 2FA */
      if(!/^[a-z0-9._-]{3,32}$/.test(user))return J({error:'bad-user'},400);
      const secret=b32enc(crypto.getRandomValues(new Uint8Array(20))),exp=Date.now()+15*60e3;
      const setup=btoa(JSON.stringify({user,secret,exp}));const sig=await hmac(env.ADMIN_PASS,'hp-setup.'+setup);
      return J({setup:true,user,secret,otpauth:`otpauth://totp/HONG%20PLUS:${encodeURIComponent(user)}?secret=${secret}&issuer=HONG%20PLUS&digits=6&period=30`,setupToken:setup+'.'+sig})}
    if(!body.code)return J({need2fa:true});
    if(!await totpOk(a.totp,body.code)){await rlFail(env,r);await logLogin(env,req,user,0,'2fa');return J({error:'wrong-2fa'},401)}
    await env.HP.delete(r.key);await logLogin(env,req,user,1,'login');return J({token:await makeToken(env,a),user:a.user})}
  if(path==='/admin/setup2fa'){
    const r=await rlCheck(env,req);if(r.n>=8)return J({error:'too-many-tries'},429);
    if(await getAuth(env))return J({error:'already-set'},409);
    const [setup,sig]=String(body.setupToken||'').split('.');if(!setup||!sig||!same(sig,await hmac(env.ADMIN_PASS,'hp-setup.'+setup)))return J({error:'unauthorized'},401);
    let d;try{d=JSON.parse(atob(setup))}catch(e){return J({error:'unauthorized'},401)}
    if(!(d.exp>Date.now()))return J({error:'setup-expired'},401);
    if(!await totpOk(d.secret,body.code)){await rlFail(env,r);return J({error:'wrong-2fa'},401)}
    const a={user:d.user,totp:d.secret,created:new Date().toISOString()};await env.HP.put('auth',JSON.stringify(a));await env.HP.delete(r.key);
    await logLogin(env,req,a.user,1,'setup');return J({token:await makeToken(env,a),user:a.user})}
  if(!await okToken(env,req))return J({error:'unauthorized'},401);
  if(path==='/admin/status'){const c=await getCfg(env),t=await tgCfg(env);return J({ok:true,telegram:!!(t.token&&t.chat),config:c})}
  if(path==='/admin/tg/info'){const t=await tgCfg(env);return J({hasToken:!!t.token,bot:t.bot,chat:t.chat?String(t.chat):'',chatTitle:t.chatTitle,results:t.results,daily:t.daily,fromEnv:t.fromEnv})}
  if(path==='/admin/tg/settoken'){const tok=String(body.token||'').trim();if(!/^\d{5,12}:[A-Za-z0-9_-]{30,50}$/.test(tok))return J({error:'bad-token'},400);const me=await tgApi(tok,'getMe');if(!me.ok)return J({error:'bad-token'},400);
    await tgApi(tok,'deleteWebhook',{drop_pending_updates:false});const k={token:tok,bot:me.result.username||''};await env.HP.put('tg',JSON.stringify(k));return J({ok:true,bot:k.bot})}
  if(path==='/admin/tg/chats'){const t=await tgCfg(env);if(!t.token)return J({error:'telegram-not-set'},400);const u=await tgApi(t.token,'getUpdates',{limit:100,allowed_updates:['message','my_chat_member','channel_post']});if(!u.ok)return J({error:u.description||'telegram-error'},400);
    const m={};for(const x of u.result||[]){const c=(x.my_chat_member||x.message||x.channel_post||{}).chat;if(c&&c.type!=='private')m[c.id]={id:String(c.id),title:cut(c.title||c.username||c.id,80),type:c.type}}return J({chats:Object.values(m)})}
  if(path==='/admin/tg/setchat'){let k={};try{k=JSON.parse(await env.HP.get('tg')||'{}')}catch(e){}if(!k.token)return J({error:'telegram-not-set'},400);const id=String(body.chat||'');if(!/^-?\d{5,20}$/.test(id))return J({error:'bad-chat'},400);
    const r=await tgApi(k.token,'sendMessage',{chat_id:id,text:'✅ เชื่อมบอท HONG PLUS กับกลุ่มนี้แล้ว\nต่อจากนี้จะแจ้งผลหวยออก และเลขแนะนำประจำวันในกลุ่มนี้'});if(!r.ok)return J({error:r.description||'telegram-error'},400);
    k.chat=id;k.chatTitle=cut(body.title||'',80);await env.HP.put('tg',JSON.stringify(k));return J({ok:true})}
  if(path==='/admin/tg/options'){let k={};try{k=JSON.parse(await env.HP.get('tg')||'{}')}catch(e){}k.results=!!body.results;k.daily=!!body.daily;await env.HP.put('tg',JSON.stringify(k));return J({ok:true})}
  if(path==='/admin/tg/remove'){await env.HP.delete('tg');return J({ok:true})}
  if(path==='/admin/config'){const c=cleanConfig(body.config);c.updatedAt=new Date().toISOString();await env.HP.put('config',JSON.stringify(c));return J({ok:true,config:c})}
  if(path==='/admin/telegram'){if(typeof body.text!=='string'||!body.text.trim())return J({error:'empty'},400);const r=await tg(env,body.text);try{const d=await db(env);if(d)await d.prepare('INSERT INTO tglog VALUES(?,?,?)').bind(Date.now(),r.ok?1:0,cut(body.text,300)).run()}catch(e){}return J(r)}
  if(path==='/admin/me'){const a=await getAuth(env);return J({user:a&&a.user,created:a&&a.created})}
  if(path==='/admin/logoutall'){const a=await getAuth(env);a.epoch=(a.epoch||0)+1;await env.HP.put('auth',JSON.stringify(a));return J({ok:true})}
  if(path==='/admin/security'){const d=await db(env);if(!d)return J({error:'db-missing'},503);const L=await d.prepare('SELECT ts,ip,country,ua,user,ok,step FROM logins ORDER BY ts DESC LIMIT 50').all();const T=await d.prepare('SELECT ts,ok,text FROM tglog ORDER BY ts DESC LIMIT 30').all();const a=await getAuth(env);return J({logins:L.results,tg:T.results,user:a.user,created:a.created,epoch:a.epoch||0})}
  if(path==='/admin/stats'){const d=await db(env);if(!d)return J({error:'db-missing'},503);
    const days=Math.max(1,Math.min(365,+body.days||30)),from=dayOf(Date.now()-(days-1)*864e5),today=dayOf(),now=Date.now();
    if(Math.random()<.05)await d.batch([d.prepare('DELETE FROM hits WHERE ts<?').bind(now-400*864e5),d.prepare('DELETE FROM logins WHERE ts<?').bind(now-180*864e5)]);
    const q=(sql,...a)=>d.prepare(sql).bind(...a).all().then(r=>r.results);
    const [daily,ord,hours,langs,devs,views,lids,online,tday,tord,topn,recent,total,totalOrd,newv]=await Promise.all([
      q('SELECT day,COUNT(*) pv,COUNT(DISTINCT vid) uv FROM hits WHERE day>=? GROUP BY day ORDER BY day',from),
      q('SELECT day,COUNT(*) n,SUM(amt) amt,COUNT(DISTINCT vid) buyers FROM orders WHERE day>=? GROUP BY day',from),
      q('SELECT hour,COUNT(DISTINCT vid||day) n FROM hits WHERE day>=? GROUP BY hour',from),
      q('SELECT lang k,COUNT(DISTINCT vid) n FROM hits WHERE day>=? GROUP BY lang',from),
      q('SELECT dev k,COUNT(DISTINCT vid) n FROM hits WHERE day>=? GROUP BY dev',from),
      q('SELECT view k,COUNT(*) n FROM hits WHERE day>=? GROUP BY view ORDER BY n DESC LIMIT 12',from),
      q('SELECT lid k,COUNT(*) n,SUM(amt) amt FROM orders WHERE day>=? GROUP BY lid ORDER BY n DESC',from),
      q('SELECT COUNT(DISTINCT vid) n FROM hits WHERE ts>?',now-5*60e3),
      q('SELECT COUNT(*) pv,COUNT(DISTINCT vid) uv FROM hits WHERE day=?',today),
      q('SELECT COUNT(*) n,SUM(amt) amt,COUNT(DISTINCT vid) buyers FROM orders WHERE day=?',today),
      q('SELECT lid,num,COUNT(*) n,SUM(amt) amt FROM orders WHERE day>=? GROUP BY lid,num ORDER BY n DESC LIMIT 40',from),
      q('SELECT ts,lid,type,num,amt,paid,vid FROM orders ORDER BY ts DESC LIMIT 30'),
      q('SELECT COUNT(*) pv,COUNT(DISTINCT vid) uv,MIN(day) first FROM hits'),
      q('SELECT COUNT(*) n,SUM(amt) amt FROM orders'),
      q('SELECT day,COUNT(*) n FROM (SELECT vid,MIN(day) day FROM hits GROUP BY vid) WHERE day>=? GROUP BY day',from)]);
    return J({days,from,today,daily,ord,hours,langs,devs,views,lids,online:online[0].n,tday:tday[0],tord:tord[0],topn,recent:recent.map(x=>({...x,vid:x.vid.slice(0,4)+'…'})),total:total[0],totalOrd:totalOrd[0],newv})}
  return J({error:'not-found'},404)}
