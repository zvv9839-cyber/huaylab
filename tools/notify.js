/* Telegram alerts for HONG PLUS (run by GitHub Actions). Secrets: TG_TOKEN, TG_CHAT */
const fs=require('fs'),cp=require('child_process'),path=require('path');
const LB=require(path.join(__dirname,'..','bot.js'));
const T=process.env.TG_TOKEN,C=process.env.TG_CHAT,mode=process.argv[2]||'schedule',SITE='https://huaylab.pages.dev/';
if(!T||!C){console.log('Telegram secrets not set — skipping');process.exit(0)}
const NAMES={la:'หวยลาวพัฒนา',th:'หวยรัฐบาลไทย',hn:'ฮานอยปกติ',hns:'ฮานอยพิเศษ',hnv:'ฮานอย VIP',my:'มาเลย์ 4D'};
const TH_FIXED=['2026-12-17','2026-12-30'];
const ok=r=>r&&NAMES[r.l]&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&/^\d{3,6}$/.test(r.main)&&/^\d{2}$/.test(r.bot2);
const read=f=>{try{return JSON.parse(f)}catch(e){return null}};
const seed=read(fs.readFileSync(path.join(__dirname,'..','seed.json'),'utf8'))||[];
const cur=read(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8'))||{results:[]};
const store={};for(const r of [...seed,...(cur.results||[])])if(ok(r))store[r.l+'|'+r.d]=r;
const rowsOf=l=>Object.values(store).filter(r=>r.l===l).sort((a,b)=>a.d.localeCompare(b.d));
const iso=d=>d.toISOString().slice(0,10);
const draws=(l,d)=>{const w=new Date(d+'T12:00:00Z').getUTCDay(),day=+d.slice(8);if(l==='la')return w>0&&w<6;if(l==='th')return TH_FIXED.includes(d)||day===1||day===16;if(l==='my')return [0,3,6].includes(w);return true};
const nextAfter=(l,d)=>{let x=new Date(d+'T12:00:00Z');for(let i=0;i<40;i++){x=new Date(x.getTime()+864e5);const s=iso(x);if(draws(l,s))return s}return d};
const thd=s=>new Date(s+'T12:00:00Z').toLocaleDateString('th-TH',{weekday:'short',day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'});
async function send(text){const r=await fetch(`https://api.telegram.org/bot${T}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:C,text:text.slice(0,4000),disable_web_page_preview:true})});const d=await r.json();if(!d.ok)console.log('telegram error',d.description);await new Promise(r=>setTimeout(r,1200))}
(async()=>{
  if(mode==='push'){let prev={results:[]};try{prev=read(cp.execSync('git show HEAD~1:data.json',{encoding:'utf8'}))||prev}catch(e){}
    const had=new Set((prev.results||[]).map(r=>r.l+'|'+r.d+'|'+r.main));
    const fresh=(cur.results||[]).filter(r=>ok(r)&&!had.has(r.l+'|'+r.d+'|'+r.main)).sort((a,b)=>a.d.localeCompare(b.d)).slice(-6);
    for(const r of fresh){const top2=r.main.slice(-2),top3=r.main.slice(-3),nx=nextAfter(r.l,r.d);
      await send(`🎉 ผล${NAMES[r.l]} งวด ${thd(r.d)}\n${r.l==='th'?'รางวัลที่ 1':'เลขรางวัล'}: ${r.main}\n3 ตัวบน ${top3} · 2 ตัวบน ${top2} · 2 ตัวล่าง ${r.bot2}\nนามสัตว์: ${LB.anName(top2)} (${LB.anK(top2)})\n\nเลขแนะนำงวดถัดไป: ${SITE}`);
      const rows=rowsOf(r.l);if(rows.length>LB.MINH)await send(LB.message(NAMES[r.l],rows,thd(nx),SITE,nx,r.l))}
    console.log('sent',fresh.length);return}
  const today=iso(new Date(Date.now()+7*3600e3));let n=0;
  for(const l of Object.keys(NAMES)){if(!draws(l,today))continue;const rows=rowsOf(l);if(rows.length<=LB.MINH)continue;await send(LB.message(NAMES[l],rows,thd(today),SITE,today,l));n++}
  console.log('daily picks sent',n)})();
