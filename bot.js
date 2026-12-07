/* HONG PLUS bot engine v2 — popular formulas + walk-forward backtest + ensemble bot.
   Shared by the page and the Telegram job (node bot.js data.json). */
(function(G){
const RATE={two:90,three:900},STAKE=20,MINH=10,LONG=150;
const p2=n=>String(n).padStart(2,'0'),p3=n=>String(n).padStart(3,'0');
const top3=r=>r.main.slice(-3),top2=r=>r.main.slice(-2),val=(r,t)=>t==='bot2'?r.bot2:top2(r);
const rev=s=>s[1]+s[0];
const uniq=a=>[...new Set(a)];
/* 19 ประตู: every 2-digit number containing digit d */
const door19=d=>{const o=[];for(let n=0;n<100;n++){const s=p2(n);if(s.includes(d))o.push(s)}return o};
function freq(rows,t,W){const f=Array(100).fill(0);rows.slice(-W).forEach(r=>f[+val(r,t)]++);return f}
function gaps(rows,t){const last=Array(100).fill(-1);rows.forEach((r,i)=>last[+val(r,t)]=i);return last.map(x=>x<0?1e4:rows.length-1-x)}
function topBy(score,k){return score.map((s,n)=>({n:p2(n),s})).sort((a,b)=>b.s-a.s||a.n.localeCompare(b.n)).slice(0,k).map(x=>x.n)}
function hotDigit(rows,t,W){const c=Array(10).fill(0);rows.slice(-W).forEach(r=>[...val(r,t)].forEach(d=>c[+d]++));return String(c.indexOf(Math.max(...c)))}
function seeded(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h^=h<<13;h^=h>>>17;h^=h<<5;return(h>>>0)/4294967296}}
/* Popular Thai number formulas. Each returns the 2-digit numbers it picks for series t (bot2 / top2) from past rows only. */
const FORMULAS=[
 {id:'hot',name:'เลขร้อน (ออกบ่อย 40 งวด)',desc:'5 เลขที่ออกบ่อยที่สุดใน 40 งวดหลัง',fn:(R,t)=>topBy(freq(R,t,40).map((c,n,a)=>c+n*1e-6*0),5)},
 {id:'hot15',name:'เลขร้อนระยะสั้น (15 งวด)',desc:'5 เลขที่ออกบ่อยใน 15 งวดหลัง',fn:(R,t)=>topBy(freq(R,t,15),5)},
 {id:'cold',name:'เลขค้าง (ไม่ออกนานสุด)',desc:'5 เลขที่หายไปนานที่สุด',fn:(R,t)=>topBy(gaps(R,t),5)},
 {id:'digit',name:'หลักสิบ/หลักหน่วยเด่น',desc:'จับคู่หลักสิบกับหลักหน่วยที่ออกบ่อยใน 30 งวด',fn:(R,t)=>{const a=Array(10).fill(0),b=Array(10).fill(0);R.slice(-30).forEach(r=>{const v=val(r,t);a[+v[0]]++;b[+v[1]]++});return topBy(Array.from({length:100},(_,n)=>a[n/10|0]+b[n%10]),5)}},
 {id:'repeat',name:'ตามเลขงวดก่อน',desc:'ซื้อเลขที่เพิ่งออกงวดล่าสุด',fn:(R,t)=>[val(R.at(-1),t)]},
 {id:'reverse',name:'กลับเลขงวดก่อน',desc:'เลขงวดก่อนแบบกลับหน้า-หลัง',fn:(R,t)=>{const v=val(R.at(-1),t);return v[0]===v[1]?[v]:[rev(v)]}},
 {id:'cross',name:'สูตรชนบน-ล่าง',desc:'สลับหลักระหว่าง 2 ตัวบนกับ 2 ตัวล่างของงวดก่อน',fn:(R,t)=>{const r=R.at(-1),a=top2(r),b=r.bot2;return uniq([a[0]+b[1],b[0]+a[1],a[1]+b[0],b[1]+a[0]])}},
 {id:'mitr',name:'เลขคู่มิตร (+5)',desc:'เลขคู่มิตร 1-6 2-7 3-8 4-9 5-0 ของงวดก่อน',fn:(R,t)=>{const v=val(R.at(-1),t),m=d=>String((+d+5)%10);return uniq([m(v[0])+v[1],v[0]+m(v[1]),m(v[0])+m(v[1]),rev(m(v[0])+m(v[1]))])}},
 {id:'double',name:'เลขเบิ้ล',desc:'00 11 22 … 99 (10 ตัว)',fn:()=>[0,1,2,3,4,5,6,7,8,9].map(d=>''+d+d)},
 {id:'sum3',name:'ผลรวม 3 ตัวบน รูด 19 ประตู',desc:'บวกเลข 3 ตัวบนงวดก่อน เอาหลักหน่วยไปรูด 19 ประตู',fn:R=>{const s=[...top3(R.at(-1))].reduce((a,c)=>a+ +c,0)%10;return door19(String(s))}},
 {id:'hot19',name:'เลขเด่นวิ่ง รูด 19 ประตู',desc:'เลขตัวเดียวที่ออกบ่อยที่สุด 20 งวด แล้วรูด 19 ประตู',fn:(R,t)=>door19(hotDigit(R,t,20))},
 {id:'random',name:'สุ่มเลข 5 ตัว (ไว้เทียบ)',desc:'สุ่มล้วนๆ ใช้วัดว่าสูตรอื่นดีกว่าดวงจริงไหม',noVote:1,fn:(R,t)=>{const r=seeded(R.at(-1).d+t),o=new Set();while(o.size<5)o.add(p2(Math.floor(r()*100)));return[...o]}}];
const fname=id=>id==='bot'?'บอทรวมหลายสูตร':(FORMULAS.find(f=>f.id===id)||{name:id}).name;
/* chance of hitting at least h times in n draws if the formula were pure luck (p = expected rate) */
function pAtLeast(h,n,p){if(h<=0)return 1;let lp=n*Math.log(1-p),pm=Math.exp(lp),cdf=0;for(let k=0;k<h;k++){cdf+=pm;pm=pm*(n-k)/(k+1)*p/(1-p)}return Math.max(0,1-cdf)}
function verdict(s){if(s.all.n<20)return{t:'ข้อมูลยังน้อย',c:'mute'};const p=pAtLeast(s.all.h,s.all.n,Math.min(.99,s.expRate/100));if(s.lift>=1&&p<0.01)return{t:'ดีกว่าสุ่มชัดเจน',c:'pos',p};if(s.lift>=1&&p<0.05)return{t:'ดีกว่าสุ่มเล็กน้อย',c:'pos',p};if(s.lift>=0.85)return{t:'พอๆ กับสุ่ม',c:'mute',p};return{t:'แย่กว่าสุ่ม',c:'neg',p}}
/* walk-forward: picks for draw i use rows[0..i-1] only */
function runSeries(rows,t){
  const n=rows.length,res={};
  for(const f of FORMULAS){const P=[];for(let i=MINH;i<=n;i++)P.push(f.fn(rows.slice(0,i),t));res[f.id]=P}
  const actual=i=>val(rows[MINH+i],t);
  /* ensemble: each formula votes for its numbers, weighted by its lift over the previous LONG draws (score per number = sum w/sqrt(k)) */
  const ens=[],steps=n-MINH;
  const hitArr={};for(const f of FORMULAS)hitArr[f.id]=res[f.id].map((p,i)=>i<steps&&p.includes(actual(i))?1:0);
  for(let i=0;i<=steps;i++){
    const sc=Array(100).fill(0),why=Array.from({length:100},()=>[]);
    for(const f of FORMULAS){if(f.noVote)continue;const P=res[f.id];let h=0,e=0;for(let j=Math.max(0,i-LONG);j<i;j++){h+=hitArr[f.id][j];e+=P[j].length/100}
      const w=(h+1)/(e+1);for(const x of P[i]){sc[+x]+=w/Math.sqrt(P[i].length);why[+x].push(f.id)}}
    const top=sc.map((s,k)=>({n:p2(k),s,f:why[k]})).sort((a,b)=>b.s-a.s||a.n.localeCompare(b.n)).slice(0,5);
    ens.push(top)}
  res.bot=ens.map(x=>x.map(y=>y.n));
  const stats=[...FORMULAS.map(f=>f.id),'bot'].map(id=>{const P=res[id],k=Math.round(P.slice(0,Math.max(1,steps)).reduce((s,p)=>s+p.length,0)/Math.max(1,steps));
    const hits=P.slice(0,steps).map((p,i)=>p.includes(actual(i))?1:0);
    const sum=a=>a.reduce((s,x)=>s+x,0),cnt=(m)=>{const a=m?hits.slice(-m):hits;return{h:sum(a),n:a.length}};
    const all=cnt(0),r30=cnt(30),r100=cnt(100),exp=P.slice(0,steps).reduce((s,p)=>s+p.length/100,0);
    const cost=P.slice(0,steps).reduce((s,p)=>s+p.length,0);
    return{id,name:fname(id),desc:id==='bot'?'นับเสียงจากทุกสูตร ให้น้ำหนักสูตรที่ทำได้ดีใน 150 งวดก่อนหน้า แล้วเลือก 5 เลขที่ได้คะแนนสูงสุด':FORMULAS.find(f=>f.id===id).desc,
      next:P[steps],k,all,r30,r100,rate:all.n?all.h/all.n*100:0,expRate:all.n?exp/all.n*100:k,lift:exp?all.h/exp:0,pl:all.h*RATE.two-cost,hits}});
  return{stats,ens,res,steps}}
/* 3 ตัวบน: digit frequency by position over the last 40 draws */
function top3pos(rows){const W=Math.min(40,rows.length),pos=[0,1,2].map(()=>Array(10).fill(0));rows.slice(-W).forEach(r=>[...top3(r)].forEach((c,i)=>pos[i][+c]++));
  const t=[];for(let n=0;n<1000;n++){const s=p3(n);t.push({n:s,c:[pos[0][+s[0]],pos[1][+s[1]],pos[2][+s[2]]],s:(pos[0][+s[0]]+1)*(pos[1][+s[1]]+1)*(pos[2][+s[2]]+1)})}
  return{W,list:t.sort((a,b)=>b.s-a.s||a.n.localeCompare(b.n)).slice(0,3)}}
function digits(rows){const W=Math.min(30,rows.length),c=Array(10).fill(0);rows.slice(-W).forEach(r=>[...top3(r)+r.bot2].forEach(d=>c[+d]++));return{W,list:c.map((n,d)=>({d,c:n})).sort((a,b)=>b.c-a.c).slice(0,3)}}
function numStats(rows,t,n){const W=Math.min(40,rows.length);let fq=0;rows.slice(-W).forEach(r=>{if(val(r,t)===n)fq++});let g=null;for(let i=rows.length-1;i>=0;i--)if(val(rows[i],t)===n){g=rows.length-1-i;break}return{fq,W,gap:g}}
/* full analysis for one lottery */
function analyzeAll(rows){
  if(rows.length<=MINH)return null;
  const B=runSeries(rows,'bot2'),T=runSeries(rows,'top2'),steps=rows.length-MINH;
  const log=[];for(let i=0;i<steps;i++){const r=rows[MINH+i],pr=rows.slice(0,MINH+i),h3=top3pos(pr).list.map(x=>x.n);
    const b=B.res.bot[i],t=T.res.bot[i];log.push({r,b,t,h:h3,hb:b.includes(r.bot2),ht:t.includes(top2(r)),hh:h3.includes(top3(r))})}
  const nb=B.ens[steps],nt=T.ens[steps],h3=top3pos(rows),dg=digits(rows);
  const deco=(x,t)=>({...x,...numStats(rows,t,x.n),fnames:x.f.map(fname)});
  return{log,B,T,next:{b:nb.map(x=>deco(x,'bot2')),t:nt.slice(0,3).map(x=>deco(x,'top2')),h:h3.list,hW:h3.W,dg:dg.list,dW:dg.W}}}
const anyHit=x=>x.hb||x.ht||x.hh;
const hitOf=(x,t)=>t==='b'?x.hb:t==='t'?x.ht:t==='h'?x.hh:anyHit(x);
const base={b:5,t:5,h:0.3,any:100*(1-0.95*0.95*0.997)};
function acc(log,t,n){const L=n?log.slice(-n):log;if(!L.length)return null;const h=L.filter(x=>hitOf(x,t)).length;return{h,n:L.length,p:h/L.length*100}}
function plOf(log){return log.reduce((s,x)=>s+(x.hb?STAKE*RATE.two:0)+(x.ht?STAKE*RATE.two:0)+(x.hh?STAKE*RATE.three:0)-STAKE*13,0)}
function why2(x){const g=x.gap==null?`ไม่เคยออกใน ${x.W} งวด`:x.gap===0?'เพิ่งออกงวดล่าสุด':`ไม่ออกมา ${x.gap} งวด`;return `${x.fnames.length} สูตรชี้ตรงกัน: ${x.fnames.join(', ')} · ออก ${x.fq} ครั้งใน ${x.W} งวด · ${g}`}
function why3(x,W){return `หลักร้อย ${x.n[0]} ออก ${x.c[0]} ครั้ง · หลักสิบ ${x.n[1]} ออก ${x.c[1]} ครั้ง · หลักหน่วย ${x.n[2]} ออก ${x.c[2]} ครั้ง (ใน ${W} งวด)`}
function shares(list){const tot=list.reduce((s,x)=>s+x.s,0)||1;let left=100;return list.map((x,i)=>{const v=i===list.length-1?left:Math.round(x.s/tot*100);left-=v;return v})}
const stars=(s,mx)=>{const k=Math.max(1,Math.min(5,Math.round(s/mx*5)));return '★'.repeat(k)+'☆'.repeat(5-k)};
const fmtRate=s=>`${s.rate.toFixed(1)}% (${s.all.h}/${s.all.n})`;
function message(name,rows,nextDate,link,nextIso,lid,pre){
  const A=(pre&&pre.A)||analyzeAll(rows);let DP=pre&&pre.D!==undefined?pre.D:null;if(!pre||pre.D===undefined){try{DP=deep(rows,nextIso,lid)}catch(e){}}
  const dl=DP?[``,`🧮 ชุดเลขครบทุกแบบ สำหรับงวด ${nextDate} (วิเคราะห์ทีละหลัก ${DP.n} งวด)`,...[6,5,4,3].filter(k=>k<=DP.L).map(k=>`• ${k} ตัว: ${DP.next['e'+k].map(x=>`${x.s} ${anName(x.s)}`).join(' · ')}`),`• 2 ตัวบน: ${DP.next.e2.map(x=>`${x.s} ${anName(x.s)}`).join(' · ')}`,`• 2 ตัวล่าง: ${DP.next.b2.map(x=>`${x.s} ${anName(x.s)}`).join(' · ')}`,`• นามสัตว์: ${DP.next.an.map(x=>`${x.name} (${x.k}) เลข ${x.nums.join(' ')}`).join(' · ')}`,`• วิ่งบน: ${DP.next.ru.map(x=>x.d).join(' · ')} · วิ่งล่าง: ${DP.next.rl.map(x=>x.d).join(' · ')}`,`   ปัจจัยที่ใช้งวดนี้: ${DP.used.join(' + ')} (ทดสอบทุกการผสม 127 แบบย้อนหลัง)`,`   ย้อนหลัง ${DP.log.length} งวด: ทายถูกรายหลัก ${DP.st('pos').p.toFixed(1)}% (สุ่ม 10%) · 2 ตัวบน ${DP.st('e2').p.toFixed(1)}% (สุ่ม 3%)`]:[];if(!A)return `🎯 ${name}\nยังมีผลจริงไม่พอให้บอทวิเคราะห์ (${rows.length} งวด)`;
  const N=A.next,sh=shares(N.b),mx=N.b[0].s,last=A.log.at(-1),ck=v=>v?'✅':'❌';
  const best=s=>s.stats.filter(x=>x.id!=='random'&&x.all.n>=20).sort((a,b)=>b.lift-a.lift)[0];
  const bB=best(A.B),bT=best(A.T),bot=A.B.stats.find(x=>x.id==='bot'),rnd=A.B.stats.find(x=>x.id==='random');
  const a=(n)=>{const x=acc(A.log,'any',n);return x?`${x.p.toFixed(0)}% (${x.h}/${x.n})`:'-'};
  return [`🎯 บอทแนะนำ ${name} งวด ${nextDate}`,`วิเคราะห์จากผลจริง ${rows.length} งวด · ใช้ ${FORMULAS.length-1} สูตรยอดนิยมรวมกัน`,
  ``,`🔢 เลขเด่นวิ่ง: ${N.dg.map(x=>x.d).join(' - ')} (ออกบ่อยสุดใน ${N.dW} งวด)`,
  ...dl,
  ``,`⬇️ 2 ตัวล่าง (ดาว = คะแนน · % = แบ่งเงินแนะนำ)`,...N.b.map((x,i)=>`• ${x.n}  ${stars(x.s,mx)}  ${sh[i]}%\n   ${why2(x)}`),
  ``,`⬆️ 2 ตัวบน: ${N.t.map(x=>x.n).join(' · ')}`,...N.t.map(x=>`   ${x.n}: ${why2(x)}`),
  ``,`🎲 3 ตัวบน: ${N.h.map(x=>x.n).join(' · ')}`,`   ${why3(N.h[0],N.hW)}`,
  ``,`📊 สูตรที่ดีที่สุดย้อนหลัง ${bB?bB.all.n:A.log.length} งวด`,bB?`• 2 ตัวล่าง: ${bB.name} → ${bB.next.slice(0,10).join(' ')}${bB.next.length>10?' …':''} (ถูก ${fmtRate(bB)} · ถ้าสุ่มเลขจำนวนเท่ากันได้ ${bB.expRate.toFixed(1)}%)`:'• สูตรเดี่ยว: ยังมีผลย้อนหลังไม่ถึง 20 งวด',
  bT?`• 2 ตัวบน: ${bT.name} → ${bT.next.slice(0,10).join(' ')}${bT.next.length>10?' …':''} (ถูก ${fmtRate(bT)} · สุ่มได้ ${bT.expRate.toFixed(1)}%)`:'',
  `• บอทรวมสูตร 2 ตัวล่าง: ถูก ${fmtRate(bot)} · สุ่ม 5 ตัวเฉยๆ: ${fmtRate(rnd)}`,
  `• บอทถูกอย่างน้อย 1 อย่าง: 30 งวด ${a(30)} · ทั้งหมด ${a(0)} · ถ้าสุ่มราว ${base.any.toFixed(0)}%`,
  last?`📝 งวดก่อน ${last.r.d}: ออก ${last.r.main} (3บน ${top3(last.r)} · ล่าง ${last.r.bot2}) → 2ล่าง ${ck(last.hb)} 2บน ${ck(last.ht)} 3บน ${ck(last.hh)}`:'',
  ``,`⚠️ เป็นสถิติ ไม่การันตีผล หวยเป็นการสุ่ม เล่นในวงเงินที่เสียได้`,link?`ดูทั้งหมด: ${link}`:''].filter((l,i,arr)=>!(l===''&&arr[i-1]==='')).join('\n').trim()}
/*DEEP*/
/* ---- วิเคราะห์ลึก: ทำนายทีละหลัก แล้วต่อเป็นเลข 6/5/4/3/2/1 ตัว ----
   รวม 7 ปัจจัย: ความถี่ 10/50/200 งวด, ความถี่ทั้งหมดหลายปี, เลขตามงวดก่อน (หลักเดียวกัน),
   งวดที่วัน/เดือนเดียวกันในอดีต, เลขค้างนาน — แล้วให้ระบบเลือกน้ำหนักเองจากผลงานย้อนหลัง (walk-forward) */
const DF=[{k:'w10',n:'ความถี่ 10 งวดล่าสุด'},{k:'w50',n:'ความถี่ 50 งวด'},{k:'w200',n:'ความถี่ 200 งวด'},{k:'all',n:'ความถี่ทั้งหมดทุกปี'},{k:'mk',n:'เลขที่มักตามหลังงวดก่อน'},{k:'cal',n:'งวดวัน/เดือนเดียวกันในอดีต'},{k:'gap',n:'เลขค้างนาน'}];
const WD=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'],MO=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
function calKey(iso,mode){if(!iso)return null;const d=new Date(iso+'T12:00:00Z');return mode==='m'?d.getUTCMonth():d.getUTCDay()}
function calName(k,mode){return k==null?'':mode==='m'?'เดือน '+MO[k]:'วัน'+WD[k]}
/* seq: strings of equal length; keys: cal key per row + one for the next draw */
function seqModel(seq,keys){
  const n=seq.length,L=seq[0].length,C=n+1,Wn=[10,50,200];
  const pre=[new Float64Array(L*10)];for(let t=0;t<n;t++){const a=Float64Array.from(pre[t]);for(let p=0;p<L;p++)a[p*10+(+seq[t][p])]++;pre.push(a)}
  const tr=new Float64Array(L*100),cal={},last=new Int32Array(L*10).fill(-1),F=[];
  for(let t=0;t<C;t++){
    if(t>=MINH){const f={};const nrm=a=>{for(let p=0;p<L;p++){let s=0;for(let d=0;d<10;d++)s+=a[p*10+d];for(let d=0;d<10;d++)a[p*10+d]/=s}return a};
      Wn.forEach(W=>{const a=new Float64Array(L*10),lo=pre[Math.max(0,t-W)];for(let i=0;i<L*10;i++)a[i]=pre[t][i]-lo[i]+.5;f['w'+W]=nrm(a)});
      {const a=new Float64Array(L*10);for(let i=0;i<L*10;i++)a[i]=pre[t][i]+.5;f.all=nrm(a)}
      {const a=new Float64Array(L*10),pv=seq[t-1];for(let p=0;p<L;p++)for(let d=0;d<10;d++)a[p*10+d]=tr[p*100+(+pv[p])*10+d]+.5;f.mk=nrm(a)}
      {const a=new Float64Array(L*10).fill(.5),c=keys[t]!=null&&cal[keys[t]];if(c)for(let i=0;i<L*10;i++)a[i]+=c[i];f.cal=nrm(a)}
      {const a=new Float64Array(L*10);for(let i=0;i<L*10;i++)a[i]=Math.sqrt((last[i]<0?t:t-1-last[i])+1);f.gap=nrm(a)}
      F[t]=f}
    if(t<n){const s=seq[t];for(let p=0;p<L;p++){const d=+s[p];last[p*10+d]=t;if(t>0)tr[p*100+(+seq[t-1][p])*10+d]++}
      const k=keys[t];if(k!=null){const c=cal[k]||(cal[k]=new Float64Array(L*10));for(let p=0;p<L;p++)c[p*10+(+s[p])]++}}}
  /* every on/off mix of the 7 factors; at each draw use the mix with the best log-likelihood on the previous 120 draws */
  const M=[];for(let m=1;m<128;m++)M.push(DF.map((x,i)=>m>>i&1));
  const LG=new Map(),lgOf=f=>{let g=LG.get(f);if(!g){g=DF.map(x=>f[x.k].map(Math.log));LG.set(f,g)}return g};
  const comb=(f,w)=>{const g=lgOf(f),a=new Float64Array(L*10);for(let p=0;p<L;p++){let mx=-1e9;for(let d=0;d<10;d++){let s=0;for(let i=0;i<7;i++)if(w[i])s+=g[i][p*10+d];a[p*10+d]=s;if(s>mx)mx=s}let z=0;for(let d=0;d<10;d++){a[p*10+d]=Math.exp(a[p*10+d]-mx);z+=a[p*10+d]}for(let d=0;d<10;d++)a[p*10+d]/=z}return a};
  const LL=M.map(()=>[]);for(let t=MINH;t<n;t++){const f=F[t];M.forEach((w,j)=>{const a=comb(f,w);let s=0;for(let p=0;p<L;p++)s+=Math.log(a[p*10+(+seq[t][p])]);LL[j][t]=s})}
  const pick=t=>{let bj=M.length-1,bs=-1e18;const lo=Math.max(MINH,t-120);if(t-lo<10)return M.findIndex(w=>w.join('')==='0011100');M.forEach((w,j)=>{let s=0;for(let u=lo;u<t;u++)s+=LL[j][u];if(s>bs){bs=s;bj=j}});return bj};
  const P=[],W=[];for(let t=MINH;t<C;t++){const j=pick(t);W[t]=M[j];P[t]=comb(F[t],M[j])}
  return{L,P,W,F,n,tr,pre}}
/* best k-digit endings from per-position probabilities (beam search) */
function bestEnd(a,L,k,K){let beam=[{s:'',p:1}];for(let p=L-k;p<L;p++){const nb=[];beam.forEach(b=>{for(let d=0;d<10;d++)nb.push({s:b.s+d,p:b.p*a[p*10+d]})});nb.sort((x,y)=>y.p-x.p||x.s.localeCompare(y.s));beam=nb.slice(0,Math.max(K,12))}return beam.slice(0,K)}
function runDigit(a,L,from){const r=[];for(let d=0;d<10;d++){let q=1;for(let p=from;p<L;p++)q*=1-a[p*10+d];r.push({d:String(d),p:1-q})}return r.sort((x,y)=>y.p-x.p)}
const ANM=['ปลาเล็ก','หอย','ห่าน','นกยูง','สิงโต','เสือ','หมู','กระต่าย','ควาย','นาก','สุนัข','ม้า','ช้าง','แมวบ้าน','หนู','ผึ้ง','นกกระยาง','แมวป่า','ผีเสื้อ','ตะขาบ','นกนางแอ่น','นกพิราบ','ลิง','กบ','เหยี่ยว','นาค','เต่า','ไก่','ปลาไหล','ปลาใหญ่','กุ้ง','งู','แมงมุม','กวาง','แพะ','อีเห็น','ตัวนิ่ม','เม่น','ปู','นกอินทรี'];
const anK=n2=>(+String(n2).slice(-2)+39)%40+1,anName=n2=>ANM[anK(n2)-1];
/* rank the 40 animals by the summed probability of their 2-digit numbers (last 2 digits) */
function animalRank(a,L){const s=Array(41).fill(0),nums=Array.from({length:41},()=>[]);for(let n=0;n<100;n++){const k=anK(n),t=p2(n);s[k]+=a[(L-2)*10+(+t[0])]*a[(L-1)*10+(+t[1])];nums[k].push(t)}
  return Array.from({length:40},(_,i)=>({k:i+1,name:ANM[i],p:s[i+1],nums:nums[i+1]})).sort((x,y)=>y.p-x.p)}
function deep(rows,nextIso,lid){
  if(rows.length<=MINH)return null;
  const mode=lid==='th'?'m':'w',n=rows.length,L=rows[0].main.length;
  const keys=rows.map(r=>calKey(r.d,mode)).concat([calKey(nextIso,mode)]);
  const A=seqModel(rows.map(r=>r.main),keys),B=seqModel(rows.map(r=>r.bot2),keys);
  const sizes=[6,5,4,3,2].filter(k=>k<=L);
  const predict=t=>{const a=A.P[t],b=B.P[t],o={};sizes.forEach(k=>o['e'+k]=bestEnd(a,L,k,3));o.b2=bestEnd(b,2,2,3);o.ru=runDigit(a,L,L-3).slice(0,2);o.rl=runDigit(b,2,0).slice(0,2);o.an=animalRank(a,L).slice(0,3);o.dig=[];for(let p=0;p<L;p++){let bd=0;for(let d=1;d<10;d++)if(a[p*10+d]>a[p*10+bd])bd=d;o.dig.push(bd)}return o};
  /* walk-forward: what this method would have predicted before each past draw */
  const log=[];for(let t=MINH;t<n;t++){const o=predict(t),r=rows[t],m=r.main,h={};
    sizes.forEach(k=>h['e'+k]=o['e'+k].some(x=>x.s===m.slice(-k)));h.b2=o.b2.some(x=>x.s===r.bot2);
    h.ru=m.slice(-3).includes(o.ru[0].d);h.rl=r.bot2.includes(o.rl[0].d);h.an=o.an.some(x=>x.k===anK(m.slice(-2)));h.pos=o.dig.filter((d,p)=>String(d)===m[p]).length;h.any=h.e2||h.b2||h.e3||h.ru||h.rl;log.push({r,o,h})}
  const nx=predict(n),w=A.W[n],F=A.F[n],last=rows[n-1];
  const exp={an:7.5,e6:3e-6,e5:3e-5,e4:3e-4,e3:.3,e2:3,b2:3,ru:100*(1-.729),rl:19,pos:10};
  exp.any=100*(1-(1-.03)*(1-.03)*(1-.003)*(1-.271)*(1-.19));
  const st=(key,N)=>{const Lg=N?log.slice(-N):log;if(!Lg.length)return null;if(key==='pos'){const s=Lg.reduce((a,x)=>a+x.h.pos,0);return{h:s,n:Lg.length*L,p:s/(Lg.length*L)*100}}const h=Lg.filter(x=>x.h[key]).length;return{h,n:Lg.length,p:h/Lg.length*100}};
  const used=DF.filter((x,i)=>w[i]).map(x=>x.n);
  const pn=['หลักแสน','หลักหมื่น','หลักพัน','หลักร้อย','หลักสิบ','หลักหน่วย'].slice(6-L);
  /* plain reasons for one digit at one position */
  const why=p=>{const d=nx.dig[p],cnt=A.pre[n][p*10+d],pv=+last.main[p],tt=A.tr.slice(p*100+pv*10,p*100+pv*10+10),tot=tt.reduce((a,b)=>a+b,0);
    return `${pn[p]} ${d}: ออก ${cnt} ครั้งจาก ${n} งวด · หลังงวดที่หลักนี้ออก ${pv} ตามด้วย ${d} ${tt[d]} จาก ${tot} ครั้ง`};
  return{n,L,mode,next:nx,log,st,exp,used,why,calName:calName(keys[n],mode),sizes,w,first:rows[MINH].d,lastRow:last}}

const api={anK,anName,ANM,deep,DF,pAtLeast,verdict,RATE,STAKE,MINH,LONG,FORMULAS,fname,p2,p3,top3,top2,val,analyzeAll,runSeries,anyHit,hitOf,base,acc,plOf,why2,why3,shares,stars,message,door19};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else G.LB=api;
if(typeof require!=='undefined'&&typeof module!=='undefined'&&require.main===module){
  const D=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
  for(const l of Object.keys(D.next)){const rows=(D.rows[l]||[]).slice().sort((a,b)=>a.d.localeCompare(b.d));console.log(message(D.names[l]||l,rows,D.next[l],D.link,(D.nextIso||{})[l],l)+'\n\n-----\n')}}
})(typeof window!=='undefined'?window:globalThis);
