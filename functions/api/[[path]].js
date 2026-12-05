/* HONG PLUS API — Cloudflare Pages Function
   Needs: KV binding HP · secret ADMIN_PASS (admin password) · optional secrets TG_TOKEN, TG_CHAT (Telegram) */
const J=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...h}});
const enc=new TextEncoder();
async function hmac(key,msg){const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,enc.encode(msg));return [...new Uint8Array(s)].map(b=>b.toString(16).padStart(2,'0')).join('')}
function same(a,b){a=String(a);b=String(b);let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0}
async function makeToken(env){const exp=Date.now()+12*3600e3;return exp+'.'+await hmac(env.ADMIN_PASS,'hp-admin.'+exp)}
async function okToken(env,req){const a=req.headers.get('authorization')||'',t=a.replace(/^Bearer\s+/i,'');const [exp,sig]=t.split('.');if(!exp||!sig||!(+exp>Date.now()))return false;return same(sig,await hmac(env.ADMIN_PASS,'hp-admin.'+exp))}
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
export async function onRequest({request:req,env,params}){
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
    const ip=req.headers.get('cf-connecting-ip')||'x',key='rl:'+ip,n=+(await env.HP.get(key)||0);
    if(n>=8)return J({error:'too-many-tries'},429);
    if(!same(body.pass||'',env.ADMIN_PASS)){await env.HP.put(key,String(n+1),{expirationTtl:900});return J({error:'wrong-password'},401)}
    await env.HP.delete(key);return J({token:await makeToken(env)})}
  if(!await okToken(env,req))return J({error:'unauthorized'},401);
  if(path==='/admin/status'){const c=await getCfg(env);return J({ok:true,telegram:!!(env.TG_TOKEN&&env.TG_CHAT),config:c})}
  if(path==='/admin/config'){const c=cleanConfig(body.config);c.updatedAt=new Date().toISOString();await env.HP.put('config',JSON.stringify(c));return J({ok:true,config:c})}
  if(path==='/admin/telegram'){if(typeof body.text!=='string'||!body.text.trim())return J({error:'empty'},400);return J(await tg(env,body.text))}
  return J({error:'not-found'},404)}
