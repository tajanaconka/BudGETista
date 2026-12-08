'use strict';
{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=n=>(Number(n)||0).toLocaleString('hr-HR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
const eur0=n=>Math.round(Number(n)||0).toLocaleString('hr-HR')+' €';
const r2=n=>Math.round(n*100)/100;
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const MJ=['siječanj','veljača','ožujak','travanj','svibanj','lipanj','srpanj','kolovoz','rujan','listopad','studeni','prosinac'];
const fmtD=s=>{if(!s)return '—';const[y,m,d]=s.split('-');return +d+'. '+(+m)+'. '+y+'.'};
const fmtM=s=>{if(!s)return '—';const[y,m]=s.split('-');return MJ[m-1]+' '+y};
const monName=k=>fmtM(k);
const cap=s=>s.replace(/^./,c=>c.toUpperCase());
const shiftM=(k,n)=>{let[y,m]=k.split('-').map(Number);m+=n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+pad(m)};
const dim=k=>{const[y,m]=k.split('-').map(Number);return new Date(y,m,0).getDate()};
function addMonth(s,dan){let[y,m]=s.split('-').map(Number);m++;if(m>12){m=1;y++}const d=new Date(y,m,0).getDate();return y+'-'+pad(m)+'-'+pad(Math.min(+dan||1,d))}
const CATS=['Hrana i namirnice','Kafić i izlasci','Prijevoz i gorivo','Kućanstvo i režije','Zdravlje','Odjeća i osobno','Snažna.hr / Luyo','Pokloni','Ostalo'];
const WANTS=['Kafić i izlasci','Odjeća i osobno','Pokloni'];
const DEF_SRCS=['Plaća','Honorari','Ostalo'];
const isSal=c=>c==='Plaća'||c==='Plaća (drugi iznos)';
const SHADES=['#111214','#3a3d42','#5f636a','#868a91','#a9adb3','#4b4f55','#73777e','#9a9ea4'];
const num=v=>{const n=parseFloat(String(v??'').replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));return isFinite(n)?n:NaN};
const sum=(a,f=x=>x.a)=>r2(a.reduce((s,x)=>s+(+f(x)||0),0));
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const clone=o=>JSON.parse(JSON.stringify(o));

/* ---- lokalna pohrana (na mobitelu) ---- */
const PFX='budgetista:';
const store={
  get(p){try{const v=localStorage.getItem(PFX+p);return v?JSON.parse(v):null}catch{return null}},
  set(p,v){localStorage.setItem(PFX+p,JSON.stringify(v))},
  keys(){const out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(PFX))out.push(k.slice(PFX.length))}return out}
};
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

let zoki=store.get('debts/zoki')?.items||[],zkind='posudba',salary=store.get('config/salary')||{},loans=store.get('config/loans')?.items||[];
let SRCS=(()=>{const v=localStorage.getItem('budgetista:config/sources');try{const a=v&&JSON.parse(v).items;return Array.isArray(a)&&a.length?a:DEF_SRCS.slice()}catch{return DEF_SRCS.slice()}})(),srcEdit=false;
if(!SRCS.includes('Plaća'))SRCS.unshift('Plaća');
let curM=today().slice(0,7),viewM=curM,cat=CATS[0],src=SRCS[0],editId=null,delArm=null;
const months={};
const loadM=k=>{if(!months[k]){const d=store.get('expenses/'+k);months[k]={items:d?.items||[],income:d?.income||[]}}return months[k]};
const M=k=>loadM(k);
const safe=fn=>{try{fn()}catch(e){flash('Spremanje nije uspjelo — memorija mobitela je možda puna.')}};
const saveLoans=()=>safe(()=>store.set('config/loans',{items:clone(loans),updated:new Date().toISOString()}));
const saveMonth=k=>safe(()=>store.set('expenses/'+k,clone(months[k])));
const saveSrcs=()=>safe(()=>store.set('config/sources',{items:SRCS.slice()}));
const saveZoki=()=>safe(()=>store.set('debts/zoki',{items:clone(zoki),updated:new Date().toISOString()}));
let ft;function flash(t){const f=$('#flash');f.textContent=t;f.classList.add('on');clearTimeout(ft);ft=setTimeout(()=>f.classList.remove('on'),2600)}

/* ---- otplata ---- */
function payOne(l){
  const r=(+l.kamata||0)/1200,int=r2(l.glavnica*r);
  const pr=l.ostalo<=1?l.glavnica:Math.max(0,Math.min(l.glavnica,r2(l.rata-int)));
  const prev={g:l.glavnica,o:l.ostalo,n:l.nextDue};
  l.glavnica=r2(l.glavnica-pr);l.ostalo--;
  if(l.glavnica<=0.005){l.glavnica=0;l.ostalo=0}
  (l.hist=l.hist||[]).push({d:l.nextDue,t:'rata',iznos:l.rata,kam:int,gl:pr,prev});
  if(l.hist.length>36)l.hist.shift();
  l.nextDue=addMonth(l.nextDue,l.dan);
}
function processDue(){const t=today();let ch=false;for(const l of loans){if(l.tip==='fiksni'||!(l.rata>0))continue;let g=0;while(l.ostalo>0&&l.glavnica>0&&l.nextDue&&l.nextDue<=t&&g++<60){payOne(l);ch=true}}return ch}
function extraPay(l,x){
  const prev={g:l.glavnica,o:l.ostalo,n:l.nextDue};x=Math.min(x,l.glavnica);l.glavnica=r2(l.glavnica-x);
  const r=(+l.kamata||0)/1200;
  if(l.glavnica<=0){l.glavnica=0;l.ostalo=0}
  else if(l.rata>0){if(r===0)l.ostalo=Math.ceil(l.glavnica/l.rata);else if(l.rata>l.glavnica*r)l.ostalo=Math.ceil(-Math.log(1-r*l.glavnica/l.rata)/Math.log(1+r))}
  (l.hist=l.hist||[]).push({d:today(),t:'izvanredna',iznos:x,kam:0,gl:x,prev});
}
const lastDue=l=>{if(!l.nextDue||!(l.ostalo>0))return null;let d=l.nextDue;for(let i=1;i<l.ostalo;i++)d=addMonth(d,l.dan);return d};
function fixedFor(k){let paid=0,pend=0,fx=0;for(const l of loans){if(l.tip==='fiksni'){fx+=+l.rata||0;continue}for(const h of l.hist||[])if(h.t==='rata'&&h.d.slice(0,7)===k)paid+=+h.iznos||0;if(l.ostalo>0&&l.nextDue&&l.nextDue.slice(0,7)===k)pend+=+l.rata||0}return{paid:r2(paid),pend:r2(pend),fx:r2(fx),all:r2(paid+pend+fx)}}
function salFor(k){const man=sum(M(k).income.filter(e=>isSal(e.c)));return man>0?{a:man,man:true}:{a:r2(+salary.iznos||0),man:false}}
const extraFor=k=>sum(M(k).income.filter(e=>!isSal(e.c)));
const zBal=()=>r2(sum(zoki.filter(e=>e.t==='posudba'))-sum(zoki.filter(e=>e.t==='povrat')));
const zRepaidFor=k=>sum(zoki.filter(e=>e.t==='povrat'&&e.d.slice(0,7)===k));
const who=e=>e.o||'Bez imena';
const people=()=>{const m={};for(const e of zoki){const k=who(e);m[k]=r2((m[k]||0)+(e.t==='posudba'?+e.a:-e.a))}return Object.entries(m).sort((a,b)=>b[1]-a[1])};
const zBorrowFor=k=>sum(zoki.filter(e=>e.t==='posudba'&&e.d.slice(0,7)===k));
const incFor=k=>r2(salFor(k).a+extraFor(k));
function simulate(g,kam,rata,extra){const r=(+kam||0)/1200;let n=0,int=0;const pay=rata+extra;if(pay<=g*r)return null;while(g>0.005&&n<600){const i=g*r;int+=i;g=g+i-pay;n++}return{n,int:r2(int)}}

/* ---- analiza ---- */
function analysis(k){
  const m=M(k),items=m.items,V=sum(items),prevK=shiftM(k,-1),pm=M(prevK);
  const isCur=k===curM,days=isCur?+today().slice(8):dim(k),avg=days?V/days:0,proj=isCur?r2(avg*dim(k)):V;
  const by={};for(const e of items)by[e.c]=(by[e.c]||0)+(+e.a||0);
  const top=Object.entries(by).sort((a,b)=>b[1]-a[1]);
  const inc=incFor(k),fix=r2(fixedFor(k).all+zRepaidFor(k));
  const tips=[];
  if(!items.length){tips.push({h:1,t:`Za ${monName(k)} još nema unesenih troškova. Savjeti se pune kako unosiš troškove.`})}
  else{
    if(isCur&&days<dim(k))tips.push({t:`Prosječno trošiš <b>${eur(avg)}</b> dnevno. Ako tako nastaviš, mjesec ćeš završiti na oko <b>${eur0(proj)}</b> svakodnevnih troškova.`});
    if(top[0]){const [c,a]=top[0];tips.push({h:1,t:`Najviše odlazi na <b>${esc(c)}</b>: ${eur(a)} (${Math.round(a/V*100)} % svakodnevnih troškova). Ako to smanjiš za 15 %, uštediš oko <b>${eur0(a*.15*(isCur?dim(k)/days:1))}</b> mjesečno.`})}
    const small=items.filter(e=>e.a<10);if(small.length>=5)tips.push({t:`Imaš <b>${small.length} sitnih kupnji</b> ispod 10 € koje zajedno iznose <b>${eur(sum(small))}</b>. To su obično kave i usputne kupnje — lako ih je prepoloviti.`});
    const w=sum(items.filter(e=>WANTS.includes(e.c)));if(w>0)tips.push({t:`Na želje (izlasci, odjeća, pokloni) ode <b>${eur(w)}</b>, tj. ${Math.round(w/V*100)} % svakodnevnih troškova. Odredi si unaprijed mjesečni iznos za to.`});
    if(pm.items.length){const pb={};for(const e of pm.items)pb[e.c]=(pb[e.c]||0)+(+e.a||0);
      const up=top.filter(([c,a])=>(a-(pb[c]||0))>10&&a>(pb[c]||0)*1.15).slice(0,3);
      if(up.length)tips.push({t:`U odnosu na ${monName(prevK)} porasli su: ${up.map(([c,a])=>`<b>${esc(c)}</b> (+${eur0(a-(pb[c]||0))})`).join(', ')}.`});}
  }
  const zb=zBal();if(zb>0){const ow=people().filter(([,v])=>v>0);tips.push({t:`Posudbe: dug <b>${eur(zb)}</b> (${ow.map(([n,v])=>esc(n)+' '+eur(v)).join(', ')})${zBorrowFor(k)?`, od toga ${eur(zBorrowFor(k))} posuđeno u ${monName(k)}`:''}. Dogovori fiksni mjesečni povrat i vodi ga kao ratu, da posudbe ne postanu stalni izvor za svakodnevne troškove.`})}
  const card=loans.find(l=>l.tip==='kartica'&&l.glavnica>0);
  if(card)tips.push({h:1,t:`<b>${esc(card.naziv)}: ${eur(card.glavnica)}</b>. Ako kartica nosi kamatu, isplati se zatvoriti je prije bilo koje izvanredne uplate kredita.`});
  const soon=loans.filter(l=>l.tip!=='fiksni'&&l.ostalo>0&&l.ostalo<=12).sort((a,b)=>a.ostalo-b.ostalo);
  if(soon.length){let acc=0;tips.push({t:`Uskoro se oslobađa novac: ${soon.map(l=>{acc+=+l.rata;return `<b>${esc(l.naziv)}</b> završava ${fmtM(lastDue(l))} (+${eur(l.rata)}/mj)`}).join('; ')}. Preusmjeri tih <b>${eur(acc)}</b> mjesečno na kredit s najvećom kamatom.`})}
  if(inc>0||items.length){const bal=r2(inc-sum(items)-fix);if(inc===0)tips.push({t:`Još nisi upisala plaću — upiši je u kartici „Mjesec” da vidiš koliko ti stvarno ostaje.`});else if(bal<0)tips.push({h:1,t:`Ovaj mjesec rashodi su veći od prihoda za <b class="neg">${eur(-bal)}</b>. Prvo reži kategorije s vrha popisa.`});else tips.push({t:`Ostaje ti <b class="pos">${eur(bal)}</b>. Ako bar polovicu odvojiš na izvanrednu otplatu kredita s prioritetom 1, dug pada brže.`})}
  return{tips,V,avg,proj,top,inc,fix};
}


/* ---- redoslijed otplate ---- */
const ORD=[
 ['kamata','Kamata','Najveća kamata prvo. Ovako platiš najmanje kamata ukupno — matematički najisplativije.',(a,b)=>(+b.kamata||0)-(+a.kamata||0)||a.glavnica-b.glavnica],
 ['glavnica','Glavnica','Najmanji dug prvo. Brzo zatvaraš kredite jedan po jedan i oslobađaš rate — dobro za motivaciju.',(a,b)=>a.glavnica-b.glavnica],
 ['rata','Rata','Najveća rata prvo. Kad ga zatvoriš, mjesečno se oslobađa najviše novca.',(a,b)=>(+b.rata||0)-(+a.rata||0)],
 ['ostalo','Preostalo rata','Najkraće preostalo prvo. Kredit koji ionako uskoro završava zatvoriš izvanrednom uplatom i odmah dobiješ slobodnu ratu.',(a,b)=>(+a.ostalo||0)-(+b.ostalo||0)]
];
let ordBy=store.get('meta/ordBy')||'kamata';
const intLeft=l=>{const s=simulate(l.glavnica,l.kamata,+l.rata||0,0);return s?s.int:null};
function orderedLoans(){const o=ORD.find(x=>x[0]===ordBy)||ORD[0];return loans.filter(l=>l.tip!=='fiksni'&&l.glavnica>0).sort(o[3])}
function renderOrder(){
  $('#ordBy').innerHTML=ORD.map(([k,t])=>`<button type="button" class="chip" data-ord="${k}" aria-pressed="${k===ordBy}">${t}</button>`).join('');
  const L=orderedLoans(),o=ORD.find(x=>x[0]===ordBy)||ORD[0];
  if(!L.length){$('#ordTop').textContent='—';$('#ordWhy').textContent='Unesi kredite i kartice u kartici Dugovi (glavnica, rata, kamata, broj rata) i ovdje ćeš dobiti preporuku.';$('#ordList').innerHTML='';$('#ordApply').hidden=true;return}
  const f=L[0],hi=loans.filter(l=>l.tip!=='fiksni'&&l.glavnica>0).sort(ORD[0][3])[0];
  $('#ordTop').textContent='Prvo: '+f.naziv;
  let why=o[2];
  if(ordBy!=='kamata'&&hi&&hi.id!==f.id&&(+hi.kamata||0)>(+f.kamata||0))why+=` Napomena: najveću kamatu ima ${hi.naziv} (${hi.kamata} %), pa po kamati ostaje najisplativiji izbor.`;
  $('#ordWhy').textContent=why;
  $('#ordList').innerHTML=L.map((l,i)=>{const il=intLeft(l);return `<li><span><b>${i+1}. ${esc(l.naziv)}</b><br><span class="sub">kamata ${esc(+l.kamata||0)} % · rata ${eur(l.rata)} · još ${esc(l.ostalo||0)} rata${il!=null?' · kamate do kraja ~'+eur0(il):''}</span></span><span class="a neg">${eur(l.glavnica)}</span></li>`}).join('');
  $('#ordApply').hidden=false;
}


/* ---- slanje Claudeu ---- */
async function sendClaude(){
  const k=viewM,m=M(k),a=analysis(k),S=salFor(k),f=fixedFor(k);
  const L=loans.filter(l=>l.tip!=='fiksni'&&l.glavnica>0).map(l=>`- ${l.naziv}: glavnica ${eur(l.glavnica)}, rata ${eur(l.rata)}, kamata ${+l.kamata||0} %, još ${l.ostalo||0} rata`).join('\n')||'- nema';
  const F=loans.filter(l=>l.tip==='fiksni'&&l.rata>0).map(l=>`- ${l.naziv}: ${eur(l.rata)}`).join('\n')||'- nema';
  const C=a.top.map(([c,x])=>`- ${c}: ${eur(x)}`).join('\n')||'- nema';
  const I=m.income.map(e=>`- ${e.c}${e.n?' ('+e.n+')':''}: ${eur(e.a)}`).join('\n')||'- nema';
  const P=people().filter(([,v])=>v>0).map(([n,v])=>`- ${n}: ${eur(v)}`).join('\n')||'- nema';
  const t=`Pomozi mi s kućnim budžetom. Podaci iz moje aplikacije Budgetista za ${monName(k)}:

Plaća: ${eur(S.a)}
Ostali prihodi:
${I}
Svakodnevni troškovi po kategorijama (ukupno ${eur(a.V)}):
${C}
Rate i fiksni troškovi ovaj mjesec: ${eur(f.all)}
Krediti:
${L}
Fiksni troškovi:
${F}
Posudbe (dugujem):
${P}

Napiši kratko i konkretno: 1) gdje mogu uštedjeti ovaj mjesec, s iznosima, 2) kojim redom isplaćivati kredite i zašto, 3) 2–3 ideje kako povećati prihode.`;
  try{await navigator.clipboard.writeText(t);flash('Kopirano — ako Claude ne prikaže tekst, samo ga zalijepi.')}catch{}
  location.href='https://claude.ai/new?q='+encodeURIComponent(t);
}

/* ---- render ---- */
const signed=(el,v)=>{el.textContent=(v>0?'+':v<0?'−':'')+eur(Math.abs(v));el.className='read '+(v<0?'neg':v>0?'pos':'')};
function render(){
  const t=today();
  $('#hdr').textContent=cap(new Date().toLocaleDateString('hr-HR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
  $('#cats').innerHTML=CATS.map(c=>`<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c===cat}">${esc(c)}</button>`).join('');
  if(!SRCS.includes(src))src=SRCS[0];
  $('#srcs').innerHTML=SRCS.map(c=>srcEdit&&c!=='Plaća'?`<button type="button" class="chip" data-srcdel="${esc(c)}" aria-label="Obriši izvor ${esc(c)}">${esc(c)} <span class="neg">×</span></button>`:`<button type="button" class="chip" data-src="${esc(c)}" aria-pressed="${!srcEdit&&c===src}">${esc(c)}</button>`).join('')+`<button type="button" class="chip" data-act="srcedit" style="border-style:dashed">${srcEdit?'Gotovo':'+ Uredi izvore'}</button>`;
  $('#srcAdd').hidden=!srcEdit;
  const td=M(curM).items.filter(e=>e.d===t);
  $('#tdTot').textContent=eur(sum(td));$('#tdTot').className='read '+(sum(td)>0?'neg':'');
  $('#tdStat').textContent=td.length?`${td.length} ${td.length===1?'unos':'unosa'} danas`:'Danas još nema unosa.';
  $('#tdList').innerHTML=td.slice().reverse().map(e=>li(e,curM,false)).join('');
  const day=+t.slice(8),last=day>=dim(curM),early=day<=5,bk=last?curM:shiftM(curM,-1);
  $('#banner').classList.toggle('on',(last||early)&&M(bk).items.length>0);
  $('#bannerTxt').textContent=last?`Zadnji dan mjeseca — preuzmi pregled za ${monName(curM)}.`:`Mjesec ${monName(bk)} je završen — preuzmi ga u Excelu.`;
  $('#bannerBtn').dataset.m=bk;
  $('#zkind').innerHTML=[['posudba','Posudila sam'],['povrat','Vratila sam']].map(([v,t])=>`<button type="button" class="chip" data-zk="${v}" aria-pressed="${v===zkind}">${t}</button>`).join('');
  const zb=zBal();$('#zTot').textContent=eur(Math.max(0,zb));$('#zTot').className='read '+(zb>0?'neg':'');
  $('#znames').innerHTML=people().map(([n])=>`<option value="${esc(n)}">`).join('');
  $('#zKv').innerHTML=people().filter(([,v])=>v!==0).map(([n,v])=>`<div><span class="sub">${esc(n)}</span><b class="${v>0?'neg':'pos'}">${v<0?'više vraćeno ':''}${eur(Math.abs(v))}</b></div>`).join('')+`<div><span class="sub">Ukupno posuđeno</span><b>${eur(sum(zoki.filter(e=>e.t==='posudba')))}</b></div><div><span class="sub">Ukupno vraćeno</span><b class="pos">${eur(sum(zoki.filter(e=>e.t==='povrat')))}</b></div>`+(zb<0?`<div><span class="sub">Više vraćeno za</span><b>${eur(-zb)}</b></div>`:'');
  $('#zList').innerHTML=zoki.slice().sort((a,b)=>b.d.localeCompare(a.d)||b.id.localeCompare(a.id)).map(e=>`<li><span>${fmtD(e.d)} · <b>${esc(who(e))}</b> · ${e.t==='posudba'?'posudba':'povrat'}${e.n?' · <span class="sub">'+esc(e.n)+'</span>':''}</span><span><span class="a ${e.t==='posudba'?'neg':'pos'}">${e.t==='posudba'?'+':'−'}${eur(e.a)}</span> <button class="x" data-zdel="${esc(e.id)}" aria-label="Obriši">×</button></span></li>`).join('')||'<li class="sub">Još nema unosa.</li>';
  renderMonth();renderSalary();renderLoans();renderAnalysis();renderOrder();
  const lb=store.get('meta/lastBackup');$('#lastBackup').textContent=lb?'Zadnja kopija: '+fmtD(lb):'Kopija još nije spremljena.';
}
const li=(e,k,showDate,inc)=>`<li><span>${showDate?fmtD(e.d)+' · ':''}${esc(e.c)}${e.n?' · <span class="sub">'+esc(e.n)+'</span>':''}</span><span><span class="a ${inc?'pos':'neg'}">${inc?'+':'−'}${eur(e.a)}</span> <button class="x" data-del="${esc(e.id)}" data-m="${esc(k)}" ${inc?'data-inc="1"':''} aria-label="Obriši">×</button></span></li>`;
function renderMonth(){
  const m=M(viewM),items=m.items;
  $('#mTitle').textContent=cap(monName(viewM));
  const v=sum(items),f=fixedFor(viewM);
  $('#mKv').innerHTML=`<div><span class="sub">Svakodnevni troškovi</span><b class="neg">${eur(v)}</b></div><div><span class="sub">Rate i fiksno</span><b class="neg">${eur(f.all)}</b></div><div><span class="sub">Ukupno</span><b class="neg">${eur(v+f.all)}</b></div>`;
  const by={};for(const e of items)by[e.c]=(by[e.c]||0)+(+e.a||0);
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]),mx=rows[0]?rows[0][1]:1;
  $('#mBars').innerHTML=rows.length?rows.map(([c,a])=>`<div class="br"><span>${esc(c)}</span><span class="t"><i style="width:${(a/mx*100).toFixed(1)}%"></i></span><span>${eur(a)}</span></div>`).join(''):'<p class="sub">Nema unesenih troškova za ovaj mjesec.</p>';
  $('#lTitle').textContent='Troškovi · '+monName(viewM);
  $('#mList').innerHTML=items.slice().sort((a,b)=>b.d.localeCompare(a.d)||b.id.localeCompare(a.id)).map(e=>li(e,viewM,true)).join('')||'<li class="sub">Još ništa.</li>';
  const inc=M(curM).income,I=incFor(viewM),zr=zRepaidFor(viewM),bal=r2(I-v-f.all-zr);
  $('#incList').innerHTML=inc.slice().sort((a,b)=>b.d.localeCompare(a.d)).map(e=>li(e,curM,true,true)).join('')||'<li class="sub">Za '+esc(monName(curM))+' još nema upisanih prihoda.</li>';
  $('#balTitle').textContent='Bilanca · '+monName(viewM);
  signed($('#balTot'),bal);
  $('#balKv').innerHTML=`<div><span class="sub">Plaća</span><b class="pos">${eur(salFor(viewM).a)}</b></div><div><span class="sub">Honorari i ostalo</span><b class="pos">${eur(extraFor(viewM))}</b></div><div><span class="sub">Rashodi</span><b class="neg">${eur(v+f.all+zr)}</b></div>`;
  const vi=m.income,bizIn=sum(vi.filter(e=>e.c==='Snažna.hr'||e.c==='Luyo')),bizOut=sum(items.filter(e=>e.c==='Snažna.hr / Luyo')),bz=r2(bizIn-bizOut);
  $('#biz').hidden=!(bizIn||bizOut);$('#bizTxt').innerHTML=(bizIn||bizOut)?`Prihod ${eur(bizIn)} − troškovi ${eur(bizOut)} = <b class="${bz<0?'neg':'pos'}">${bz>0?'+':''}${eur(bz)}</b>`:'Još nema prihoda ni troškova za projekte u ovom mjesecu.';
}
function renderSalary(){
  const k=viewM,S=salFor(k),X=extraFor(k),I=r2(S.a+X),zr=zRepaidFor(k),f=r2(fixedFor(k).all+zr),v=sum(M(k).items),out=r2(f+v),left=r2(I-out);
  $('#salTitle').textContent='Plaća · '+monName(k);
  if(!S.a&&!X){$('#salLbl').textContent='Plaća još nije upisana';$('#salLeft').textContent='—';$('#salLeft').className='read';$('#salDay').textContent='Klikni „Uredi plaću” i upiši neto iznos — od njega se oduzimaju rate i troškovi.';$('#salKv').innerHTML=`<div><span class="sub">Rate i fiksno</span><b class="neg">${eur(f)}</b></div><div><span class="sub">Svakodnevni troškovi</span><b class="neg">${eur(v)}</b></div>`;$('#meter').innerHTML='';$('#meterLeg').innerHTML='';return}
  $('#salLbl').textContent=left<0?'Prekoračenje plaće':'Od plaće ostaje';
  signed($('#salLeft'),left);
  if(k===curM){const dl=dim(k)-+today().slice(8)+1;$('#salDay').textContent=left>0?`Do kraja mjeseca (${dl} ${dl===1?'dan':'dana'}) možeš trošiti još oko ${eur(left/dl)} dnevno.`:'Rashodi su već veći od prihoda ovog mjeseca.'}
  else $('#salDay').textContent=k<curM?'Završeni mjesec.':'Rate su unaprijed uračunate.';
  $('#salKv').innerHTML=`<div><span class="sub">Plaća${S.man?' (upisana)':''}${salary.dan&&!S.man?' · '+esc(salary.dan)+'. u mj.':''}</span><b class="pos">${eur(S.a)}</b></div>${X?`<div><span class="sub">Honorari i ostalo</span><b class="pos">+${eur(X)}</b></div>`:''}<div><span class="sub">Rate i fiksno${zr?' (uklj. '+eur(zr)+' povrata posudbi)':''}</span><b class="neg">−${eur(f)}</b></div><div><span class="sub">Svakodnevni troškovi</span><b class="neg">−${eur(v)}</b></div>`;
  const base=Math.max(I,out)||1,seg=[['Rate i fiksno',f,'var(--ink)'],['Svakodnevni troškovi',v,'var(--mute)'],[left<0?'Prekoračenje':'Ostaje',Math.abs(left),left<0?'var(--neg)':'var(--pos)']];
  $('#meter').innerHTML=seg.map(([n,a,c])=>`<i style="width:${(a/base*100).toFixed(2)}%;background:${c}" title="${n}"></i>`).join('');
  $('#meterLeg').innerHTML=seg.map(([n,a,c])=>`<span style="--c:${c}">${n} ${eur(a)}</span>`).join('');
}
function renderAnalysis(){
  const a=analysis(viewM);
  $('#anTitle').textContent='Gdje možeš uštedjeti · '+monName(viewM);
  $('#tips').innerHTML=a.tips.map(x=>`<li class="${x.h?'hot':''}">${x.t}</li>`).join('');
  const p=loans.filter(l=>l.tip!=='fiksni'&&l.ostalo>0&&l.rata>0).sort((a,b)=>(+a.prioritet||99)-(+b.prioritet||99))[0];
  if(!p){$('#simName').textContent='dodaj kredit u kartici Dugovi';$('#sim').innerHTML='';return}
  $('#simName').textContent=p.naziv+' ('+(p.kamata||0)+' %)';
  const x=Math.max(0,num($('#simX').value)||0),b=simulate(p.glavnica,p.kamata,p.rata,0),s=simulate(p.glavnica,p.kamata,p.rata,x);
  if(!b||!s){$('#sim').innerHTML='<p class="sub">Nije moguće izračunati za ove podatke.</p>';return}
  let end=p.nextDue;for(let i=1;i<s.n;i++)end=addMonth(end,p.dan);
  $('#sim').innerHTML=`<div><span class="sub">Otplaćen za</span><b>${s.n} mj</b><span class="sub">umjesto ${b.n} (${fmtM(end)})</span></div><div><span class="sub">Ušteda na kamatama</span><b class="pos">+${eur(b.int-s.int)}</b></div><div><span class="sub">Nakon toga slobodno</span><b class="pos">${eur(+p.rata+x)}/mj</b></div>`;
}
function renderLoans(){
  const zb=zBal(),debts=[...loans.filter(l=>l.tip!=='fiksni'),...people().map(([n,v])=>({naziv:n,glavnica:Math.max(0,v),g0:sum(zoki.filter(e=>who(e)===n&&e.t==='posudba')),prioritet:0}))];
  const tot=sum(debts,l=>l.glavnica),g0=sum(debts,l=>Math.max(+l.g0||0,+l.glavnica||0))||1;
  const rate=sum(loans.filter(l=>l.ostalo>0||l.tip==='fiksni'),l=>l.rata);
  $('#debtTot').textContent=eur(tot);
  $('#debtSub').textContent=`Mjesečno za rate i fiksno: ${eur(rate)} · otplaćeno od početka praćenja: ${eur(Math.max(0,g0-tot))}`;
  const sorted=debts.filter(l=>l.glavnica>0).sort((a,b)=>b.glavnica-a.glavnica);
  const col=(l,i)=>SHADES[i%SHADES.length];
  $('#scale').innerHTML=sorted.map((l,i)=>`<i style="width:${(l.glavnica/g0*100).toFixed(2)}%;background:${col(l,i)}" title="${esc(l.naziv)}"></i>`).join('');
  document.querySelectorAll('.scaleWrap .ptr').forEach(n=>n.remove());
  if(tot>0)$('.scaleWrap').insertAdjacentHTML('beforeend',`<span class="ptr" style="top:0;left:${Math.min(90,Math.max(10,tot/g0*100)).toFixed(1)}%">${Math.round((g0-tot)/g0*100)} % otplaćeno</span>`);
  $('#legend').innerHTML=sorted.map((l,i)=>`<span style="--c:${col(l,i)}">${esc(l.naziv)} ${eur(l.glavnica)}</span>`).join('');
  $('#loans').innerHTML=loans.slice().sort((a,b)=>(+a.prioritet||99)-(+b.prioritet||99)).map(l=>{
    const fx=l.tip==='fiksni',done=!fx&&!(l.ostalo>0)&&l.rata>0;
    return `<tr class="${+l.prioritet===1?'p1':''}"><td>${esc(l.naziv)} ${fx?'<span class="tag">fiksno</span>':l.tip==='kartica'?'<span class="tag">kartica</span>':''}${done?' <span class="tag pos">otplaćeno</span>':''}</td>
    <td>${fx?'—':eur(l.glavnica)}</td><td>${l.rata?eur(l.rata):'—'}</td><td>${fx?'—':esc(l.kamata||0)+' %'}</td><td>${fx||!l.rata?'—':esc(l.ostalo)}</td>
    <td>${fx||!(l.ostalo>0)?'—':fmtD(l.nextDue)}</td><td>${fx?'—':fmtD(lastDue(l))}</td>
    <td>${+l.prioritet?`<span class="tag ${+l.prioritet===1?'o':''}">${esc(l.prioritet)}</span>`:'—'}</td>
    <td><button class="btn g s" data-edit="${esc(l.id)}">Uredi</button></td></tr>`}).join('')||'<tr><td colspan="9" class="sub">Još nema stavki. Klikni „+ Dodaj”.</td></tr>';
  const h=[];for(const l of loans)for(const x of l.hist||[])h.push({...x,naziv:l.naziv});
  h.sort((a,b)=>b.d.localeCompare(a.d));
  $('#hist').innerHTML=h.slice(0,10).map(x=>`<li><span>${fmtD(x.d)} · ${esc(x.naziv)}${x.t==='izvanredna'?' <span class="tag o">izvanredna</span>':''}<br><span class="sub">${x.t==='rata'?'kamata '+eur(x.kam)+' · glavnica −'+eur(x.gl):'glavnica −'+eur(x.gl)}</span></span><span class="a neg">−${eur(x.iznos)}</span></li>`).join('')||'<li class="sub">Rate će se ovdje pojaviti na dan dospijeća.</li>';
  renderEdit();
}
function renderEdit(){
  const ed=$('#ed');const l=loans.find(x=>x.id===editId);
  if(!l){ed.classList.remove('on');ed.innerHTML='';return}
  if(ed.classList.contains('on')&&ed.dataset.id===l.id&&ed.contains(document.activeElement))return;
  ed.classList.add('on');ed.dataset.id=l.id;
  const fld=(k,lab,type='text',extra='')=>`<div><label class="l" for="e_${k}">${lab}</label><input id="e_${k}" name="${k}" type="${type}" ${type==='text'?'inputmode="decimal"':''} value="${esc(l[k]??'')}" ${extra}></div>`;
  ed.innerHTML=`<h2>Uredi: ${esc(l.naziv)}</h2>
  <div class="row"><div><label class="l" for="e_naziv">Naziv</label><input id="e_naziv" name="naziv" value="${esc(l.naziv)}"></div>
  <div><label class="l" for="e_tip">Vrsta</label><select id="e_tip" name="tip">${[['kredit','Kredit / obročno'],['kartica','Kartica'],['fiksni','Fiksni mjesečni trošak']].map(([v,t])=>`<option value="${v}" ${l.tip===v?'selected':''}>${t}</option>`).join('')}</select></div></div>
  <div class="row">${fld('glavnica','Glavnica (€)')}${fld('rata','Rata / iznos (€)')}${fld('kamata','Kamata (% god.)')}</div>
  <div class="row">${fld('ostalo','Preostalo rata','number','min="0" step="1"')}${fld('dan','Dan plaćanja','number','min="1" max="31"')}${fld('nextDue','Sljedeća rata','date')}${fld('prioritet','Prioritet otplate','number','min="0" step="1"')}</div>
  <div class="row" style="justify-content:flex-start"><button class="btn" type="submit">Spremi promjene</button><button class="btn g" type="button" data-act="close">Zatvori</button></div>
  <div class="row" style="margin-top:16px;padding-top:16px;border-top:1px solid var(--line)"><div><label class="l" for="e_extra">Izvanredna uplata (smanjuje glavnicu i broj rata)</label><input id="e_extra" inputmode="decimal" placeholder="npr. 200"></div><button class="btn g" type="button" data-act="extra">Uplati</button></div>
  <div class="row" style="justify-content:flex-start"><button class="btn g s" type="button" data-act="undo" ${(l.hist||[]).length?'':'disabled'}>Poništi zadnje knjiženje</button><button class="btn g s neg" type="button" data-act="delloan">${delArm===l.id?'Dodirni opet za brisanje':'Obriši stavku'}</button></div>`;
}

/* ---- spremanje datoteka (iPhone: dijeljenje u Datoteke) ---- */
async function saveFile(filename,blob){
  const file=new File([blob],filename,{type:blob.type||'application/octet-stream'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title:filename});return true}catch(e){if(e&&e.name==='AbortError')return false}
  }
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return true;
}

/* ---- excel ---- */
async function exportXlsx(k){
  if(!window.XLSX)return flash('Excel radi kad je mobitel spojen na internet.');
  const m=M(k),items=m.items.slice().sort((a,b)=>a.d.localeCompare(b.d)),inc=m.income.slice().sort((a,b)=>a.d.localeCompare(b.d)),f=fixedFor(k),V=sum(items),I=incFor(k);
  const by={};for(const e of items)by[e.c]=(by[e.c]||0)+(+e.a||0);
  const pays=[];for(const l of loans)for(const h of l.hist||[])if(h.d.slice(0,7)===k)pays.push([fmtD(h.d),l.naziv,h.t==='rata'?'Rata':'Izvanredna uplata',h.iznos,h.kam,h.gl]);
  const a=analysis(k),strip=s=>s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  const sheet=(rows,w)=>{const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=w.map(x=>({wch:x}));return ws};
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,sheet([['Pregled za',cap(monName(k))],[],['Plaća',salFor(k).a],['Honorari i ostalo',extraFor(k)],['Prihodi ukupno',I],['Svakodnevni troškovi',V],['Rate i fiksni troškovi',f.all],['Vraćene posudbe',zRepaidFor(k)],['Ukupno rashodi',r2(V+f.all+zRepaidFor(k))],['Ostaje od plaće (bilanca)',r2(I-V-f.all-zRepaidFor(k))],['Posuđeno ovaj mjesec',zBorrowFor(k)],[],['Ukupni dug kredita (na dan izvoza)',sum(loans.filter(l=>l.tip!=='fiksni'),l=>l.glavnica)],['Dug po posudbama (na dan izvoza)',zBal()],[],['Prijedlozi uštede'],...a.tips.map(x=>[strip(x.t)])],[34,80]),'Sažetak');
  XLSX.utils.book_append_sheet(wb,sheet([['Datum','Kategorija','Opis','Iznos (€)'],...items.map(e=>[fmtD(e.d),e.c,e.n||'',e.a]),[],['','','Ukupno',V]],[14,22,36,12]),'Troškovi');
  XLSX.utils.book_append_sheet(wb,sheet([['Kategorija','Iznos (€)','Udio %'],...Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([c,x])=>[c,r2(x),V?Math.round(x/V*1000)/10:0])],[24,12,10]),'Po kategorijama');
  XLSX.utils.book_append_sheet(wb,sheet([['Datum','Izvor','Opis','Iznos (€)'],...inc.map(e=>[fmtD(e.d),e.c,e.n||'',e.a]),[],['','','Ukupno',I]],[14,22,36,12]),'Prihodi');
  XLSX.utils.book_append_sheet(wb,sheet([['Naziv','Vrsta','Glavnica (€)','Rata (€)','Kamata %','Preostalo rata','Sljedeća rata','Zadnja rata','Prioritet'],...loans.map(l=>[l.naziv,l.tip,l.glavnica,l.rata,+l.kamata||0,l.ostalo,l.tip==='fiksni'?'':fmtD(l.nextDue),l.tip==='fiksni'?'':fmtD(lastDue(l)),+l.prioritet||''])],[16,10,14,10,10,14,14,14,10]),'Krediti');
  XLSX.utils.book_append_sheet(wb,sheet([['Datum','Kredit','Vrsta','Iznos (€)','Kamata (€)','Otplaćena glavnica (€)'],...pays],[14,16,18,12,12,22]),'Knjiženja rata');
  XLSX.utils.book_append_sheet(wb,sheet([['Datum','Osoba','Vrsta','Opis','Iznos (€)'],...zoki.slice().sort((a,b)=>a.d.localeCompare(b.d)).map(e=>[fmtD(e.d),who(e),e.t==='posudba'?'Posudba':'Povrat',e.n||'',e.a]),[],['Osoba','Dug (€)'],...people()],[14,18,12,36,14]),'Posudbe');
  const buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  if(await saveFile(`Budgetista_${k}.xlsx`,new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})))flash('Excel spreman.');
}

/* ---- sigurnosna kopija ---- */
async function backup(){
  const data={app:'budgetista',v:1,created:new Date().toISOString(),docs:{}};
  for(const k of store.keys())if(!k.startsWith('meta/'))data.docs[k]=store.get(k);
  const ok=await saveFile(`Budgetista_kopija_${today()}.json`,new Blob([JSON.stringify(data)],{type:'application/json'}));
  if(ok){store.set('meta/lastBackup',today());render();flash('Kopija spremljena.')}
}
async function restore(file){
  try{
    const d=JSON.parse(await file.text());
    if(!d||d.app!=='budgetista'||typeof d.docs!=='object')return flash('Ovo nije Budgetista kopija.');
    if(!confirm('Učitati kopiju od '+fmtD(String(d.created||'').slice(0,10))+'? Trenutni podaci na mobitelu bit će zamijenjeni.'))return;
    for(const k of store.keys())if(!k.startsWith('meta/'))localStorage.removeItem(PFX+k);
    for(const [k,v] of Object.entries(d.docs))if(/^(expenses\/\d{4}-\d{2}|config\/(loans|salary|sources)|debts\/zoki)$/.test(k))store.set(k,v);
    location.reload();
  }catch{flash('Kopiju nije moguće pročitati.')}
}

/* ---- događaji ---- */
$('#dt').value=today();$('#idt').value=today();$('#zdt').value=today();
function go(tab){document.body.dataset.tab=tab;document.querySelectorAll('.tabbar button').forEach(b=>{if(b.dataset.go===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});window.scrollTo(0,0)}
$('#fz').addEventListener('submit',ev=>{ev.preventDefault();const o=$('#zname').value.trim().slice(0,40);if(!o)return flash('Upiši ime osobe.');const a=num($('#zamt').value);if(!(a>0))return flash('Upiši iznos.');zoki=[...zoki,{id:uid('z'),o,d:$('#zdt').value||today(),a:r2(a),t:zkind,n:$('#znote').value.trim().slice(0,80)}];saveZoki();render();$('#zamt').value='';$('#znote').value='';flash((zkind==='posudba'?'Posudba spremljena: ':'Povrat spremljen: ')+eur(a))});
function addEntry(kind,item){const k=item.d.slice(0,7);const m=loadM(k);m[kind]=[...m[kind],item];saveMonth(k);render()}
$('#f').addEventListener('submit',ev=>{
  ev.preventDefault();const a=num($('#amt').value);if(!(a>0))return flash('Upiši iznos.');
  addEntry('items',{id:uid('e'),d:$('#dt').value||today(),a:r2(a),c:cat,n:$('#note').value.trim().slice(0,80)});
  $('#amt').value='';$('#note').value='';$('#amt').blur();flash('Spremljeno: −'+eur(a)+' · '+cat);
});
$('#fi').addEventListener('submit',ev=>{
  ev.preventDefault();const a=num($('#iamt').value);if(!(a>0))return flash('Upiši iznos prihoda.');
  addEntry('income',{id:uid('i'),d:$('#idt').value||today(),a:r2(a),c:src,n:$('#inote').value.trim().slice(0,80)});
  $('#iamt').value='';$('#inote').value='';$('#iamt').blur();flash('Prihod spremljen: +'+eur(a));
});
$('#simX').addEventListener('input',renderAnalysis);
$('#srcNew').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();document.querySelector('[data-act=srcadd]').click()}});
$('#restoreFile').addEventListener('change',ev=>{const f=ev.target.files[0];ev.target.value='';if(f)restore(f)});
$('#salForm').addEventListener('submit',ev=>{
  ev.preventDefault();const a=num($('#salAmt').value);if(!(a>0))return flash('Upiši iznos plaće.');
  const d=Math.min(31,Math.max(1,parseInt($('#salDan').value)||1));
  salary={iznos:r2(a),dan:d,updated:new Date().toISOString()};safe(()=>store.set('config/salary',salary));$('#salForm').hidden=true;render();flash('Plaća spremljena: '+eur(a));
});
$('#ed').addEventListener('submit',ev=>{
  ev.preventDefault();const l=loans.find(x=>x.id===editId);if(!l)return;
  const fd=new FormData(ev.target);
  l.naziv=String(fd.get('naziv')||'').trim().slice(0,40)||'Bez naziva';l.tip=fd.get('tip');
  for(const k of ['glavnica','rata','kamata']){const n=num(fd.get(k));l[k]=isNaN(n)?0:r2(n)}
  l.ostalo=Math.max(0,parseInt(fd.get('ostalo'))||0);l.dan=Math.min(31,Math.max(1,parseInt(fd.get('dan'))||1));
  l.nextDue=fd.get('nextDue')||l.nextDue;l.prioritet=parseInt(fd.get('prioritet'))||0;
  if(!(l.g0>=l.glavnica))l.g0=l.glavnica;
  processDue();saveLoans();editId=null;render();flash('Spremljeno.');
});
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;
  if(b.dataset.go){go(b.dataset.go);return}
  if(b.dataset.cat){cat=b.dataset.cat;render();return}
  if(b.dataset.src){src=b.dataset.src;render();return}
  if(b.dataset.ord){ordBy=b.dataset.ord;store.set('meta/ordBy',ordBy);render();return}
  if(b.dataset.srcdel){if(srcEdit)SRCS=SRCS.filter(x=>x!==b.dataset.srcdel);saveSrcs();render();flash('Izvor obrisan. Stari unosi ostaju.');return}
  if(b.dataset.zk){zkind=b.dataset.zk;render();return}
  if(b.dataset.zdel){zoki=zoki.filter(e=>e.id!==b.dataset.zdel);saveZoki();render();flash('Obrisano.');return}
  if(b.dataset.edit){editId=b.dataset.edit;delArm=null;$('#ed').classList.remove('on');renderEdit();$('#ed').scrollIntoView({behavior:'smooth',block:'start'});return}
  if(b.dataset.del){const k=b.dataset.m,id=b.dataset.del,kind=b.dataset.inc?'income':'items';const m=loadM(k);m[kind]=m[kind].filter(e=>e.id!==id);saveMonth(k);render();flash('Obrisano.');return}
  const act=b.dataset.act;if(!act)return;
  if(act==='mprev'||act==='mnext'){viewM=shiftM(viewM,act==='mprev'?-1:1);render();return}
  if(act==='exp'){exportXlsx(b.dataset.cur?viewM:(b.dataset.m||viewM));return}
  if(act==='applyOrd'){const L=orderedLoans();L.forEach((l,i)=>l.prioritet=i+1);saveLoans();render();flash('Prioriteti postavljeni: prvo '+(L[0]?L[0].naziv:''));return}
  if(act==='srcedit'){srcEdit=!srcEdit;render();if(srcEdit)$('#srcNew').focus();return}
  if(act==='srcadd'){const n=$('#srcNew').value.trim().slice(0,30);if(!n)return flash('Upiši naziv izvora.');if(SRCS.some(x=>x.toLowerCase()===n.toLowerCase()))return flash('Taj izvor već postoji.');SRCS.push(n);src=n;saveSrcs();$('#srcNew').value='';render();flash('Dodan izvor: '+n);return}
  if(act==='claude'){sendClaude();return}
  if(act==='backup'){backup();return}
  if(act==='restore'){$('#restoreFile').click();return}
  if(act==='saledit'){const fm=$('#salForm');fm.hidden=!fm.hidden;if(!fm.hidden){$('#salAmt').value=salary.iznos?String(salary.iznos).replace('.',','):'';$('#salDan').value=salary.dan||'';$('#salAmt').focus()}return}
  if(act==='add'){const id=uid('l');loans.push({id,naziv:'Nova stavka',tip:'kredit',glavnica:0,g0:0,rata:0,kamata:0,ostalo:0,dan:10,nextDue:addMonth(today(),10),prioritet:0,hist:[]});editId=id;saveLoans();render();$('#ed').scrollIntoView({behavior:'smooth',block:'start'});return}
  if(act==='close'){editId=null;renderEdit();return}
  const l=loans.find(x=>x.id===editId);if(!l)return;
  if(act==='extra'){const x=num($('#e_extra').value);if(!(x>0))return flash('Upiši iznos uplate.');extraPay(l,x);saveLoans();editId=null;render();flash('Izvanredna uplata knjižena.');return}
  if(act==='undo'){const h=(l.hist||[]).pop();if(!h)return;l.glavnica=h.prev.g;l.ostalo=h.prev.o;l.nextDue=h.prev.n;saveLoans();$('#ed').classList.remove('on');render();flash('Zadnje knjiženje poništeno.');return}
  if(act==='delloan'){if(delArm!==l.id){delArm=l.id;$('#ed').classList.remove('on');renderEdit();return}loans=loans.filter(x=>x.id!==l.id);editId=null;delArm=null;saveLoans();render();flash('Stavka obrisana.');return}
});

/* ---- pokretanje ---- */
if(processDue()){saveLoans();setTimeout(()=>flash('Knjižene dospjele rate.'),300)}
render();
if(/^#(unos|mjesec|dugovi|vise)$/.test(location.hash))go(location.hash.slice(1));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){const t=today().slice(0,7);if(t!==curM){curM=t;viewM=t}if(processDue())saveLoans();render()}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
