/* Builds tg-msgs.json: the bot's picks message for each lottery's next draw (read by /api/hook/*) */
const fs=require('fs'),path=require('path');const LB=require(path.join(__dirname,'..','bot.js'));
const SITE='https://huaylab.pages.dev/';
const NAMES={la:'หวยลาวพัฒนา',th:'หวยรัฐบาลไทย',hn:'ฮานอยปกติ',hns:'ฮานอยพิเศษ',hnv:'ฮานอย VIP',my:'มาเลย์ 4D'};
const TH_FIXED=['2026-12-17','2026-12-30'];
const read=f=>{try{return JSON.parse(fs.readFileSync(path.join(__dirname,'..',f),'utf8'))}catch(e){return null}};
const ok=r=>r&&NAMES[r.l]&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&/^\d{3,6}$/.test(r.main)&&/^\d{2}$/.test(r.bot2);
const store={};for(const r of [...(read('seed.json')||[]),...((read('data.json')||{}).results||[])])if(ok(r))store[r.l+'|'+r.d]=r;
const iso=d=>d.toISOString().slice(0,10);
const draws=(l,d)=>{const w=new Date(d+'T12:00:00Z').getUTCDay(),day=+d.slice(8);if(l==='la')return w>0&&w<6;if(l==='th'){const fx=TH_FIXED.filter(f=>f.slice(0,7)===d.slice(0,7));return fx.length?fx.includes(d)||(day===1&&d<fx[0]):day===1||day===16}if(l==='my')return [0,3,6].includes(w);return true};
const thd=s=>new Date(s+'T12:00:00Z').toLocaleDateString('th-TH',{weekday:'short',day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'});
const today=iso(new Date(Date.now()+7*3600e3)),out={};
for(const l of Object.keys(NAMES)){const rows=Object.values(store).filter(r=>r.l===l).sort((a,b)=>a.d.localeCompare(b.d));if(rows.length<=LB.MINH)continue;
  const last=rows.at(-1).d;let x=new Date((last>today?last:today)+'T12:00:00Z');if(last>=today)x=new Date(x.getTime()+864e5);
  for(let i=0;i<40&&!draws(l,iso(x));i++)x=new Date(x.getTime()+864e5);const draw=iso(x);
  out[l]={after:last,draw,text:LB.message(NAMES[l],rows,thd(draw),SITE,draw,l)}}
fs.writeFileSync(path.join(__dirname,'..','tg-msgs.json'),JSON.stringify(out));console.log(Object.keys(out).map(k=>k+':'+out[k].draw).join(' '));
