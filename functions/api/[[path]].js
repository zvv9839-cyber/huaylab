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
async function makeToken(env,a){const exp=Date.now()+8*3600e3;return exp+'.'+await hmac(env.ADMIN_PASS+'|'+a.totp,'hp-admin.'+a.user+'.'+exp)}
async function okToken(env,req){const a=await getAuth(env);if(!a)return false;const t=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');const [exp,sig]=t.split('.');if(!exp||!sig||!(+exp>Date.now()))return false;return same(sig,await hmac(env.ADMIN_PASS+'|'+a.totp,'hp-admin.'+a.user+'.'+exp))}
async function rlCheck(env,req){const ip=req.headers.get('cf-connecting-ip')||'x',key='rl:'+ip,n=+(await env.HP.get(key)||0);return{key,n}}
async function rlFail(env,r){await env.HP.put(r.key,String(r.n+1),{expirationTtl:900})}
const LIDS=['la','th','hn','hns','hnv','my'];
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
async function tg(env,text){if(!env.TG_TOKEN||!env.TG_CHAT)return{ok:false,error:'telegram-not-set'};
  const r=await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:env.TG_CHAT,text:String(text).slice(0,4000),disable_web_page_preview:true})});
  const d=await r.json().catch(()=>({}));return{ok:!!d.ok,error:d.ok?undefined:(d.description||'telegram-error')}}
export async function onRequest({request:req,env:env0,params}){
  const env={...env0,ADMIN_PASS:env0.ADMIN_PASS||env0.HONG}; /* the owner saved the password secret under the name HONG */
  const path='/'+(params.path||[]).join('/'),m=req.method;
  if(m==='OPTIONS')return new Response(null,{status:204});
  if(!env.HP)return J({error:'kv-missing'},503);
  if(path==='/config'&&m==='GET'){const c=await getCfg(env);return J(c,200,{'cache-control':'public, max-age=30'})}
  if(!path.startsWith('/admin/'))return J({error:'not-found'},404);
  if(m!=='POST')return J({error:'method'},405);
  if((req.headers.get('content-type')||'').indexOf('application/json')<0)return J({error:'json-only'},415);
  const len=+(req.headers.get('content-length')||0);if(len>200000)return J({error:'too-large'},413);
  let body={};try{body=await req.json()}catch(e){return J({error:'bad-json'},400)}
  if(!env.ADMIN_PASS||String(env.ADMIN_PASS).length<8)return J({error:'admin-pass-not-set'},503);
  if(path==='/admin/login'){
    const r=await rlCheck(env,req);if(r.n>=8)return J({error:'too-many-tries'},429);
    const user=cleanUser(body.user),a=await getAuth(env);
    if(!same(body.pass||'',env.ADMIN_PASS)||(a&&!same(user,a.user))){await rlFail(env,r);return J({error:'wrong-login'},401)}
    if(!a){ /* first time: choose the username and bind 2FA */
      if(!/^[a-z0-9._-]{3,32}$/.test(user))return J({error:'bad-user'},400);
      const secret=b32enc(crypto.getRandomValues(new Uint8Array(20))),exp=Date.now()+15*60e3;
      const setup=btoa(JSON.stringify({user,secret,exp}));const sig=await hmac(env.ADMIN_PASS,'hp-setup.'+setup);
      return J({setup:true,user,secret,otpauth:`otpauth://totp/HONG%20PLUS:${encodeURIComponent(user)}?secret=${secret}&issuer=HONG%20PLUS&digits=6&period=30`,setupToken:setup+'.'+sig})}
    if(!body.code)return J({need2fa:true});
    if(!await totpOk(a.totp,body.code)){await rlFail(env,r);return J({error:'wrong-2fa'},401)}
    await env.HP.delete(r.key);return J({token:await makeToken(env,a)})}
  if(path==='/admin/setup2fa'){
    const r=await rlCheck(env,req);if(r.n>=8)return J({error:'too-many-tries'},429);
    if(await getAuth(env))return J({error:'already-set'},409);
    const [setup,sig]=String(body.setupToken||'').split('.');if(!setup||!sig||!same(sig,await hmac(env.ADMIN_PASS,'hp-setup.'+setup)))return J({error:'unauthorized'},401);
    let d;try{d=JSON.parse(atob(setup))}catch(e){return J({error:'unauthorized'},401)}
    if(!(d.exp>Date.now()))return J({error:'setup-expired'},401);
    if(!await totpOk(d.secret,body.code)){await rlFail(env,r);return J({error:'wrong-2fa'},401)}
    const a={user:d.user,totp:d.secret,created:new Date().toISOString()};await env.HP.put('auth',JSON.stringify(a));await env.HP.delete(r.key);
    return J({token:await makeToken(env,a)})}
  if(!await okToken(env,req))return J({error:'unauthorized'},401);
  if(path==='/admin/status'){const c=await getCfg(env);return J({ok:true,telegram:!!(env.TG_TOKEN&&env.TG_CHAT),config:c})}
  if(path==='/admin/config'){const c=cleanConfig(body.config);c.updatedAt=new Date().toISOString();await env.HP.put('config',JSON.stringify(c));return J({ok:true,config:c})}
  if(path==='/admin/telegram'){if(typeof body.text!=='string'||!body.text.trim())return J({error:'empty'},400);return J(await tg(env,body.text))}
  return J({error:'not-found'},404)}
