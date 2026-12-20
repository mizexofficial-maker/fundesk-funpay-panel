'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>`<svg class="ic" aria-hidden="true"><use href="/icons.svg#${n}"/></svg>`;
const btn=(action,label,ic='',cls='',extra='')=>`<button class="${cls}" data-act="${action}" ${extra}>${ic?icon(ic):''}${label}</button>`;
const circle=(a,n,title,cls='')=>btn(a,'',n,'circle '+cls,`title="${title}" aria-label="${title}"`);
const search=placeholder=>`<div class="search">${icon('Search')}<input id="q" type="search" value="${esc(query)}" placeholder="${placeholder}" aria-label="${placeholder}"></div>`;
const select=(id,values,value,cls='')=>`<select id="${id}" class="${cls}">${Object.entries(values).map(([k,v])=>`<option value="${esc(k)}" ${k==value?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
const toggle=(a,val,label)=>btn(a,'','','switch '+(val?'enabled':''),`role="switch" aria-checked="${!!val}" aria-label="${esc(label)}"`);
const segments=(a,pairs,value)=>`<div class="segment">${pairs.map(([k,v])=>btn(a+':'+k,v,'',k==value?'on':'')).join('')}</div>`;
const empty=(t,button='')=>`<div class="empty">${icon('Layers')}${esc(t)}<br>${button}</div>`;
const alertBox=(t,cls='note')=>`<div class="${cls}">${icon('Info')}<div>${esc(t)}</div></div>`;
const now=()=>Math.floor(Date.now()/1000);
const fmt=(v,d=2)=>Number(v).toLocaleString('ru-RU',{maximumFractionDigits:d});
const cash=(v,c=cur)=>fmt(v/100)+' '+esc(c);
const date=(s,only=false)=>s?new Date(s*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',...(!only?{hour:'2-digit',minute:'2-digit',year:'2-digit'}:{})}):'—';
const day=t=>Math.floor((t+10800)/86400);
const sum=rows=>rows.reduce((n,o)=>n+o.amount,0);
const status={done:'Завершён',open:'В работе',refund:'Возврат'};
const tabs=[['Обзор','LayoutDashboard'],['Заказы','ReceiptText'],['Мои лоты','Package'],['Каталог','Layers'],['Автоматизация','Zap'],['Настройки','Settings'],['Ресурспаки','Upload']];
const token=$('meta[name=token]').content;
let cat={},real={},data={},demo=true,example,tab=0,period=7,cur='₽',query='',kind='all',state='all',range='all',page=0,hidden=new Set(),muted=false,toastTimer,busy=false,editor=null,selectedGame='',originState='';
let packItems=[],packDefaultPrice=15,packDefaultCategory='lots:2539',packDefaultCopies=1000,packBulkUrl='',packQueueRunning=false,packProgress=0,packTotal=0,packLog=[];
let relistRunning=false,relistStop=false,relistDone=0,relistTotal=0,relistOk=0,relistFail=0,relistLog=[];
let profitFee=+(localStorage.fdFee??3),profitCost=+(localStorage.fdCost??0);
let lotGame='all',lotSort='default',lotMin='',lotMax='',lotDupOnly=false;
const dialog=$('dialog');
if(!localStorage.theme)localStorage.theme='dark';
document.documentElement.classList.toggle('dark',localStorage.theme!=='light');
function toast(msg){
 const e=$('#toast');(dialog.open?dialog:document.body).append(e);e.textContent=msg;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),4800)
}
dialog.onclose=()=>{document.body.append($('#toast'));$('#toast').classList.remove('show');$('#sheet').innerHTML='';editor=null};
function modal(title,content){
 $('#sheet').innerHTML=`<div class="row modalhead"><h2>${esc(title)}</h2>${circle('close','X','Закрыть')}</div><div class="stack">${content}<div id="inlineMsg"></div></div>`;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
async function api(action,body){
 const opts={headers:{'X-Desk':token}};
 if(body){opts.method='POST';opts.headers['Content-Type']='application/json';opts.body=JSON.stringify({...body,uid:real.uid})}
 const r=await fetch('/api/'+action,opts),v=await r.json();
 if(v.error||!r.ok)throw Error(v.error||'Перезапустите страницу.');return v
}
function samples(){
 const offers=[['lots:221','Minecraft · Java & Bedrock Edition',1290],['lots:1906','AK-47 | Ледяной уголь',1550],['lots:1086','Пополнение кошелька Steam',500],['lots:455','Коллекция скинов',790],['lots:1015','Ключ для активации Minecraft',1450],['lots:1907','Prime Status',1690],['lots:1008','Ключ для игры в Steam',390],['lots:454','Аккаунт с инвентарём',2090]].map(([key,title,p],i)=>({key,title,id:String(98710+i),price:fmt(p)+' ₽',qty:3+i%4}));
 let orders={},timers={},n=0;
 for(let d=0;d<92;d++){
  const count=[6,8,4,6,3,7,4][d%7]+(d*13%3);
  for(let j=0;j<count+2;j++){
   let offer=offers[(d*7+j*3)%offers.length],v=cat[offer.key]||['Игра','Предметы'],id=(294109687530-n*1657).toString(36).toUpperCase();
   const sale=j<count,amount=sale?(390+((n*713+40)%1280))*100:(220+(d*231+j*780)%1120)*100;
   orders[id]={id,kind:sale?'sell':'buy',title:offer.title,group:v[0]+', '+v[1],peer:['NorthFox','PlayerOne','DimaPro','vortex','Alex29','RadioCat','Shadow77'][n%7],date:now()-d*86400-j*795-180,state:n%23===1?'refund':n%29===0?'open':'done',amount,cur:'₽'};n++
  }
 }
 ;['81','333','45','159'].forEach((gid,i)=>{let until=i===1?0:now()+[4628,0,9133,11765][i];timers[gid]={until,next:until,auto:i!==1,last:until-14400,status:'Тестовый таймер'}});
 return {offers,orders,timers,name:'Демо-профиль',interval:4,refresh:15,balance:'24 580,50 ₽',events:[[now()-415,'Steam · Предложения подняты'],[now()-1370,'Minecraft · Включено автоподнятие']],more:{},last:now(),paused:false}
}
let byGame=new Map(),byId=new Map(),link={linked:false,syncing:false};
function gameIndex(){
 byGame.clear();byId.clear();
 for(const [name,sub,gid] of Object.values(cat)){
  const key=name.toLowerCase();byId.set(gid,name);byGame.set(key,gid);byGame.set(key+', '+sub.toLowerCase(),gid);
  const simple=key.replace(/ \([^()]*\)$/,'');
  if(!byGame.has(simple))byGame.set(simple,gid)
 }
}
function gameIcon(name,group=''){
 const key=name.toLowerCase().trim(),gid=group||byGame.get(key)||byGame.get(key.split(',')[0].trim());
 const img=gid?`<img data-cover="${encodeURIComponent(gid)}" alt="" decoding="async">`:'';
 return `<span class="game-icon" title="${esc(byId.get(gid)||name)}">${icon('Gamepad2')}${img}</span>`
}
// Keep localhost connections available for the dashboard while browsing large catalogs.
const artCache=new Map(),pendingCovers=new Map();
let activeCovers=0;
function showCover(el,url){
 if(!el.isConnected||!url)return;
 el.onload=()=>el.classList.add('loaded');
 el.onerror=()=>el.remove();
 el.src=url;
}
function pump(){
 while(activeCovers<3&&pendingCovers.size){
  const [id,group]=pendingCovers.entries().next().value;
  pendingCovers.delete(id);
  if(![...group].some(el=>el.isConnected))continue;
  activeCovers++;
  const url='/art/'+id;
  const ready=fetch(url,{priority:'low'}).then(r=>r.ok&&r.status!==204?r.blob():null)
     .then(b=>b?URL.createObjectURL(b):null).catch(()=>null);
  artCache.set(id,ready);
  ready.then(src=>{
   for(const el of group)showCover(el,src);
   if(!src)setTimeout(()=>artCache.delete(id),180000);
   activeCovers--;pump()
  })
 }
}
const images=new IntersectionObserver(entries=>{
 for(const {target:el,isIntersecting} of entries){
  const id=el.dataset.cover;
  if(!isIntersecting){pendingCovers.get(id)?.delete(el);continue}
  images.unobserve(el);
  if(artCache.has(id))artCache.get(id).then(url=>showCover(el,url));
  else{if(!pendingCovers.has(id))pendingCovers.set(id,new Set());pendingCovers.get(id).add(el)}
 }
 pump()
},{rootMargin:'70px'});
new MutationObserver(()=>{
 for(const el of $$('img[data-cover]:not([data-seen])')){el.dataset.seen='1';images.observe(el)}
}).observe($('#content'),{subtree:true,childList:true});
function groups(){
 let list=new Map();
 for(const o of data.offers){
  const v=cat[o.key];if(!v||!o.key.startsWith('lots:'))continue;
  if(!list.has(v[2]))list.set(v[2],{name:v[0],gid:v[2],count:0});
  list.get(v[2]).count++;
 }
 return [...list.values()]
}
const rows=()=>Object.values(data.orders).filter(o=>o.cur===cur).sort((a,b)=>b.date-a.date);
const currencies=()=>[...new Set(Object.values(data.orders).map(o=>o.cur))];
const currencyPick=()=>currencies().length>1?select('cur',Object.fromEntries(currencies().map(c=>[c,c])),cur,'pick'):'';
function nav(){
 $('#side').innerHTML=`<nav>${tabs.map(([name,ic],i)=>btn('tab:'+i,`<span>${name}</span>`+(i===2?`<em>${data.offers.length}</em>`:''),ic,tab===i?'on':'',`title="${name}"`)).join('')}</nav>
 <div class="bottom"><div class="account"><div class="flex"><div class="avatar">${demo?icon('UserRound'):esc(data.name.slice(0,2).toUpperCase())}</div><div class="shrink"><b class="truncate">${esc(data.name)}</b><small>${demo?(link.linked?'Браузер подключён':'Для знакомства'):data.online?'Подключено':'Нет связи'}</small></div></div>
 ${btn(demo?'connect':'tab:5',demo?'Подключить':'Мой профиль',demo?'Link':'Settings2','sm '+(demo?'primary':'light'))}</div></div>`;
 $('#header').innerHTML=`<div><h1>${tabs[tab][0]}</h1><div class="sub"><i class="dot ${demo?'demo':data.online?'':'off'}"></i>${link.syncing?'Синхронизация…':demo?'Демо-режим':data.online?'Обновлено '+date(data.last):'Данные из кэша'}</div></div><div class="actions">
 ${circle('theme',document.documentElement.classList.contains('dark')?'Sun':'Moon','Сменить тему','light theme')}
 ${circle(demo?'connect':'sync',demo?'Link':'RefreshCw',demo?'Подключить FunPay':'Обновить данные','light')}
 ${btn('new','Новый лот','Plus','primary','title="Новый лот"')}</div>`
}
const art=`<svg class="art" viewBox="0 0 280 136" fill="none"><circle cx="231" cy="71" r="33" fill="#fff" opacity=".09"/><circle cx="231" cy="71" r="24" fill="#fff" opacity=".12"/><path d="M15 136Q118 117 163 87T280 57V137Z" fill="#b9aaff" opacity=".33"/><path d="M0 130Q60 97 150 111T281 71V138H0Z" fill="#bdadff" opacity=".35"/><path d="M0 116q56-11 127 6t153-24v40H0Z" fill="#5032b1" opacity=".58"/><path stroke="#fff" opacity=".67" d="M209 19v12m-6-6h12m38 6v6m-3-3h6M184 70v7m-3-4h6"/></svg>`;
function path(values,w,h,max){
 let pts=values.map((x,i)=>[i*w/(values.length-1),h-h*x/max]);
 return pts.reduce((s,[x,y],i)=>{if(!i)return `M0 ${y}`;let [a,b]=pts[i-1],mid=(x+a)/2;return s+` C${mid} ${b} ${mid} ${y} ${x} ${y}`},'')
}
function spark(v,col){
 return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none"><path d="${path(v,100,26,Math.max(1,...v))}" class="curve" style="stroke-width:2" stroke="${col}" pathLength="1" transform="translate(0 3)"/></svg>`
}
let series=[],globeRaf=0;
function initHaloGlobe(){
 cancelAnimationFrame(globeRaf);
 const cv=$('#haloGlobe');if(!cv)return;
 const ctx=cv.getContext('2d');if(!ctx)return;
 const W=cv.width,H=cv.height,R=W*0.42,cx=W/2,cy=H/2;
 const pts=[];
 for(let lat=-72;lat<=72;lat+=12){
  const rLat=lat*Math.PI/180,ring=Math.max(6,Math.round(Math.cos(rLat)*24));
  for(let i=0;i<ring;i++){
   const lon=(i/ring)*Math.PI*2;
   pts.push([Math.cos(rLat)*Math.cos(lon),Math.sin(rLat),Math.cos(rLat)*Math.sin(lon),(lat+i)%5===0]);
  }
 }
 let yaw=0.4,drag=false,lastX=0;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 cv.onpointerdown=e=>{drag=true;lastX=e.clientX;cv.setPointerCapture(e.pointerId)};
 cv.onpointerup=()=>{drag=false};
 cv.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-lastX)*0.012;lastX=e.clientX};
 function frame(){
  if(!cv.isConnected)return;
  if(!drag&&!reduce)yaw+=0.0045;
  ctx.clearRect(0,0,W,H);
  const dark=document.documentElement.classList.contains('dark');
  const g=ctx.createRadialGradient(cx-R*0.25,cy-R*0.25,R*0.1,cx,cy,R);
  g.addColorStop(0,dark?'rgba(70,224,164,.16)':'rgba(17,158,110,.14)');
  g.addColorStop(1,'rgba(70,224,164,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.fill();
  const cY=Math.cos(yaw),sY=Math.sin(yaw);
  for(const [x,y,z,hi] of pts){
   const rx=x*cY-z*sY,rz=x*sY+z*cY;
   if(rz<-0.25)continue;
   const a=Math.max(0.08,Math.min(1,(rz+0.3)/1.3));
   const px=cx+rx*R,py=cy-y*R;
   const rad=hi&&rz>0.2?3.2:2.1;
   ctx.fillStyle=hi?(dark?`rgba(70,224,164,${a})`:`rgba(17,158,110,${a})`):(dark?`rgba(242,243,243,${a*0.42})`:`rgba(13,20,18,${a*0.35})`);
   ctx.beginPath();ctx.arc(px,py,rad,0,Math.PI*2);ctx.fill();
  }
  if(!reduce)globeRaf=requestAnimationFrame(frame);
 }
 frame();
}
function overview(){
 let all=rows(),today=day(now()),a=all.filter(o=>o.date&&day(o.date)>today-period&&o.state==='done'),prev=all.filter(o=>o.date&&day(o.date)<=today-period&&day(o.date)>today-period*2&&o.state==='done');
 const sold=a.filter(o=>o.kind==='sell'),bought=a.filter(o=>o.kind==='buy');
 const periods=Array.from({length:period},(_,i)=>today-period+i+1);
 series=[sold,bought].map(list=>periods.map(d=>sum(list.filter(o=>day(o.date)===d))));
 const avg=list=>list.length?Math.round(sum(list)/list.length):0;
 const soldSum=sum(sold),oldSum=sum(prev.filter(o=>o.kind==='sell')),boughtSum=sum(bought);
 const diff=oldSum?Math.round((soldSum/oldSum-1)*100):null;
 const diffBadge=diff===null?`За ${period} дн.`:`${diff>0?'+':''}${fmt(diff)}%`;
 let max=Math.max(...series.flat(),100),step=10**Math.floor(Math.log10(max/4));max=Math.ceil(max/4/step)*step*4;
 const line=(vals,i)=>{let d=path(vals,700,200,max),c=i?'var(--buy)':'var(--sale)';return hidden.has(i)?'':`<defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path class="area" fill="url(#g${i})" d="${d} L700 200H0Z"/><path d="${d}" pathLength="1" class="curve" stroke="${c}"/>`};
 const levels=[0,1,2,3,4];
 const ticks=periods.filter((d,i)=>i===period-1||i%(period===7?1:period===30?5:16)===0);
 // Completion health %
 const doneAll=all.filter(o=>o.state==='done').length;
 const openAll=all.filter(o=>o.state==='open').length;
 const healthPct=all.length?Math.round(100*doneAll/all.length):100;
 const upBars=Array.from({length:12},(_,i)=>{const filled=i<Math.round(healthPct/100*12);return `<i class="${filled?'':'dim'}" style="height:${10+(i%3)*5+(filled?6:0)}px"></i>`}).join('');
 // Category pillars
 const catMap=new Map();
 for(const o of sold){const k=(o.group||'Другое').split(',')[0].trim();catMap.set(k,(catMap.get(k)||0)+o.amount)}
 const topCats=[...catMap.entries()].sort((x,y)=>y[1]-x[1]).slice(0,5);
 const maxCat=Math.max(1,...topCats.map(x=>x[1]));
 const pillarsHtml=topCats.length?topCats.map(([name,val])=>`<div class="halo-pil-col" title="${esc(name)}: ${cash(val)}"><span class="halo-pil-val">${fmt(val/100>=1000?val/100000:val/100,val/100>=1000?1:0)}${val/100>=1000?'к':''}</span><div class="halo-pil-track"><div class="halo-pil" style="height:${Math.max(14,Math.round(100*val/maxCat))}%"></div></div><span class="halo-pil-name">${esc(name)}</span></div>`).join(''):empty('Нет завершённых продаж');
 // Auto-lift ring dial
 const grps=groups();
 const activeAuto=grps.filter(g=>data.timers[g.gid]?.auto).length;
 const autoPct=grps.length?Math.round(100*activeAuto/grps.length):0;
 const C=2*Math.PI*68,off=C*(1-autoPct/100);
 const nextTimer=grps.map(g=>data.timers[g.gid]?.next||0).filter(t=>t>now()).sort((x,y)=>x-y)[0];
 const feeAmt=Math.round(soldSum*(profitFee/100));
 const costAmt=Math.round(soldSum*(profitCost/100));
 const netProfit=Math.max(0,soldSum-feeAmt-costAmt);
 const marginPct=soldSum?Math.round(100*netProfit/soldSum):0;
 const forecast30=Math.round(netProfit/Math.max(1,period)*30);
 const profitHtml=`<div class="panel profit-card">
  <div class="row wrap">
   <div><div class="ct">Чистая прибыль и прогноз</div><div class="cs">Расчёт за выбранный период (${period} дн.) с учётом комиссии и себестоимости</div></div>
   <div class="profit-controls">
    <label class="field">Комиссия (%)<input id="profitFee" type="number" min="0" max="50" step="0.5" value="${esc(profitFee)}"></label>
    <label class="field">Себестоимость (%)<input id="profitCost" type="number" min="0" max="100" step="1" value="${esc(profitCost)}"></label>
   </div>
  </div>
  <div class="profit-grid">
   <div class="profit-tile accent"><small>Чистая прибыль</small><b>${cash(netProfit)}</b></div>
   <div class="profit-tile"><small>Комиссия (${esc(profitFee)}%)</small><b>−${cash(feeAmt)}</b></div>
   <div class="profit-tile"><small>Себестоимость (${esc(profitCost)}%)</small><b>−${cash(costAmt)}</b></div>
   <div class="profit-tile"><small>Маржа</small><b>${marginPct}%</b></div>
   <div class="profit-tile accent"><small>Прогноз на 30 дн.</small><b>${cash(forecast30)}</b></div>
  </div>
 </div>`;
 return `<div class="halo-hero-bar">
  <div>
   <small>Баланс на FunPay</small>
   <div class="halo-tvl">
    <span class="num">${muted?'••••••':esc(data.balance)}</span>
    <span class="halo-pill ${diff!==null&&diff<0?'neg':''}">${diffBadge}</span>
    ${circle('eye',muted?'EyeOff':'Eye','Скрыть баланс','light sm')}
    ${demo?btn('connect','Подключить','Link','sm primary'):btn('funds','Финансы','ArrowRight','sm tinted')}
   </div>
  </div>
  <div class="halo-stats">
   <div class="halo-stat"><div class="lbl">Продажи</div><b>${cash(soldSum)}</b></div>
   <div class="halo-stat"><div class="lbl">Покупки</div><b>${cash(boughtSum)}</b></div>
   <div class="halo-stat"><div class="lbl">Средний чек</div><b>${cash(avg(sold))}</b></div>
   <div class="halo-stat"><div class="lbl">Активные лоты</div><b>${data.offers.length}</b></div>
  </div>
 </div>
 <div class="halo-top-grid">
  <div class="panel halo-card">
   <div class="halo-card-mist"></div>
   <div class="row graphhead"><div><div class="ct">Динамика оборота</div><div class="cs">Завершённые заказы · МСК</div></div><div class="flex">${currencyPick()}${segments('period',[[7,'7 дн.'],[30,'30 дн.'],[90,'90 дн.']],period)}</div></div>
   <div class="legend">${['Продажи','Покупки'].map((name,i)=>btn('legend:'+i,`<span class="dot" style="background:var(--${i?'buy':'sale'})"></span>${name}`,'',hidden.has(i)?'muted':'')).join('')}<small>${esc(cur)}</small></div>
   <div class="plot" data-max="${max}">${levels.map(i=>`<span class="axis" style="bottom:calc(30px + ${i*25}% - ${i*7.5}px);transform:translateY(50%)">${fmt(max*i/400>=1000?max*i/400000:max*i/400,1)}${max*i/400>=1000?'к':''}</span>`).join('')}<svg viewBox="0 0 700 200" preserveAspectRatio="none">${levels.map(i=>`<path d="M0 ${i*50}H700" stroke="var(--line)" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>`).join('')}${series.map(line).join('')}</svg><div class="days">${ticks.map(d=>'<span>'+date(d*86400,true).replace('.','')+'</span>').join('')}</div></div>
  </div>
  <div class="panel halo-card">
   <div class="row"><div><div class="ct">Статус профиля</div><div class="cs">${demo?'Демо-режим':data.online?'FunPay подключён':'Данные из кэша'}</div></div><i class="dot ${demo?'demo':data.online?'':'off'}"></i></div>
   <div class="halo-globe-wrap">
    <div class="halo-globe-left">
     <div><div class="halo-hp">${healthPct}%</div><small>Выполнено заказов</small></div>
     <div class="halo-upbars">${upBars}</div>
     <small>${doneAll} готово · ${openAll} в работе</small>
    </div>
    <div class="halo-globe-stage">
     <canvas id="haloGlobe" width="380" height="380"></canvas>
     <svg class="halo-orbit" viewBox="0 0 214 214" fill="none"><circle cx="107" cy="107" r="99" stroke="var(--p)" stroke-opacity=".22" stroke-dasharray="6 8"/><circle cx="107" cy="8" r="3.5" fill="var(--p)"/></svg>
     <div class="halo-call">FunPay <b>${data.online?'LIVE':demo?'DEMO':'CACHE'}</b></div>
    </div>
   </div>
  </div>
 </div>
 <div class="halo-bot-grid">
  <div class="panel halo-card">
   <div class="row"><div><div class="ct">Топ разделов</div><div class="cs">Оборот по играм · ${esc(cur)}</div></div><span class="ico">${icon('Layers')}</span></div>
   <div class="halo-pillars">${pillarsHtml}</div>
  </div>
  <div class="panel halo-card">
   <div class="row"><div><div class="ct">Автоподнятие</div><div class="cs">Интервал каждые ${data.interval} ч</div></div>${btn('tab:4','Открыть','ArrowRight','ghost')}</div>
   <div class="halo-dial-wrap">
    <div class="halo-dial-box">
     <svg viewBox="0 0 168 168"><circle cx="84" cy="84" r="68" fill="none" stroke="var(--line)" stroke-width="11"/><circle cx="84" cy="84" r="68" fill="none" stroke="var(--p)" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
     <div class="halo-dial-center"><small>Активно</small><strong>${autoPct}%</strong><small>${activeAuto} из ${grps.length}</small></div>
    </div>
    <div class="halo-dial-meta">
     <div><div class="lbl">Статус</div><b>${data.paused?'Пауза':'Работает'}</b></div>
     <div><div class="lbl">Ближайшее</div><b ${nextTimer?`data-until="${nextTimer}"`:''}>${nextTimer?remaining(nextTimer):'—'}</b></div>
     <div><div class="lbl">Лотов</div><b>${data.offers.length} шт.</b></div>
    </div>
   </div>
  </div>
  <div class="panel halo-card">
   <div class="row"><div><div class="ct">Поток выдачи</div><div class="cs">FunPay → FunDesk → Автовыдача</div></div>${btn('tab:6','Паки','Upload','sm tinted')}</div>
   <svg class="halo-route-svg" viewBox="0 0 360 150" fill="none">
    <path id="rp1" d="M44 75 C105 22, 135 22, 180 75 S255 128, 316 75" stroke="var(--p)" stroke-opacity=".35" stroke-width="2.5"/>
    <path id="rp2" d="M44 75 C105 128, 135 128, 180 75 S255 22, 316 75" stroke="var(--buy)" stroke-opacity=".2" stroke-width="2"/>
    <circle r="4.5" fill="var(--p)" class="halo-route-dot" style="offset-path:path('M44 75 C105 22, 135 22, 180 75 S255 128, 316 75')"/>
    <circle r="4" fill="var(--buy)" class="halo-route-dot d2" style="offset-path:path('M44 75 C105 128, 135 128, 180 75 S255 22, 316 75')"/>
    <g><circle cx="44" cy="75" r="22" fill="var(--paper)" stroke="var(--p)" stroke-opacity=".45"/><text x="44" y="79" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">FP</text></g>
    <g><circle cx="180" cy="75" r="26" fill="var(--paper)" stroke="var(--p)" stroke-width="1.8"/><image href="/logo-mark.png" x="162" y="57" width="36" height="36" preserveAspectRatio="xMidYMid meet"/></g>
    <g><circle cx="316" cy="75" r="22" fill="var(--paper)" stroke="var(--p)" stroke-opacity=".45"/><text x="316" y="79" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">GD</text></g>
   </svg>
   <div class="halo-route-foot">
    <div class="halo-route-chip"><small>Лоты</small><b>${data.offers.length}</b></div>
    <div class="halo-route-chip"><small>Ресурспаки</small><b>${packItems.length||15}</b></div>
    <div class="halo-route-chip"><small>В работе</small><b>${openAll}</b></div>
   </div>
  </div>
 </div>
 ${profitHtml}
 <div class="panel"><div class="row"><h2>Последние заказы</h2>${btn('tab:1','Все заказы '+icon('ArrowRight'),'','ghost')}</div>${table(all.slice(0,5))}</div>
 <p class="sub headspace">График и суммы учитывают завершённые заказы по дате создания, МСК. Проценты показывают изменение к предыдущему периоду.</p>`
}
function table(items){
 if(!items.length)return empty('Нет заказов по выбранным условиям');
 return `<div class="tablebox"><table><thead><tr><th>Товар</th><th>Тип</th><th>Пользователь</th><th>Дата, МСК</th><th>Статус</th><th>Сумма</th></tr></thead><tbody>${items.map(o=>`<tr><td><div class="flex">${gameIcon(o.group)}<div><b class="truncate" title="${esc(o.title)}">${esc(o.title||o.group)}</b><small>${demo?'#'+esc(o.id):`<a class="p" target="_blank" rel="noopener" href="https://funpay.com/orders/${encodeURIComponent(o.id)}/">#${esc(o.id)} ↗</a>`}</small></div></div></td><td>${o.kind==='sell'?'Продажа':'Покупка'}</td><td>${esc(o.peer)}</td><td>${o.date?date(o.date):esc(o.raw)}</td><td><span class="pill ${o.state}">${status[o.state]}</span></td><td><b class="${o.kind==='sell'&&o.state==='done'?'pos':''}">${cash(o.amount,o.cur)}</b></td></tr>`).join('')}</tbody></table></div>`
}
function pager(n,limit=20){
 const pages=Math.ceil(n/limit);if(pages<2)return '';
 return `<div class="flex pager">${btn('prev','','ChevronLeft','',page===0?'disabled':'')}<small>${page+1} из ${pages}</small>${btn('next','','ChevronRight','',page+1>=pages?'disabled':'')}</div>`
}
const match=(...v)=>query.toLowerCase().trim().split(/\s+/).every(q=>v.join(' ').toLowerCase().includes(q));
function filtered(){
 return rows().filter(o=>(kind==='all'||kind===o.kind)&&(state==='all'||state===o.state)&&(range==='all'||(o.date&&day(o.date)>day(now())-Number(range)))&&match(o.title,o.group,o.peer,o.id))
}
function analytics(){
 let more=Object.values(data.more).some(Boolean);
 return `<div class="tools">${segments('kind',[['all','Все'],['sell','Продажи'],['buy','Покупки']],kind)}${select('state',{all:'Все статусы',...status},state)}${select('range',{all:'Вся история',1:'Сегодня',7:'7 дней',30:'30 дней',90:'90 дней'},range)}${currencyPick()}${btn('csv','CSV','Download','light')}${!demo?btn('deep',more?'Загрузить ещё':'Обновить историю','History','tinted'):''}</div><div class="tools">${search('Поиск по товару, игре, номеру или нику')}</div><div id="list">${historyList()}</div>`
}
function historyList(){
 const a=filtered(),done=a.filter(o=>o.state==='done'),sold=done.filter(o=>o.kind==='sell'),bought=done.filter(o=>o.kind==='buy');
 const stats=[['Продажи',cash(sum(sold))],['Покупки',cash(sum(bought))],['В работе',cash(sum(a.filter(o=>o.state==='open')))],['Возвраты',cash(sum(a.filter(o=>o.state==='refund')))],['Средний чек продаж',sold.length?cash(sum(sold)/sold.length):'—']];
 const leaders=key=>{
  let m=new Map();for(const o of sold){let group=o[key]||'Без названия',v=m.get(group)||[0,0];v[0]+=o.amount;v[1]++;m.set(group,v)}
  return [...m].sort((a,b)=>b[1][0]-a[1][0]).slice(0,5).map(([name,[total,count]])=>`<div class="item"><div class="shrink"><b class="truncate">${esc(name)}</b><small>${count} шт.</small></div><b>${cash(total)}</b></div>`).join('')||empty('Нет завершённых продаж')
 };
 return `<div class="minirow">${stats.map(([t,n])=>`<div class="panel"><small>${t}</small><b>${n}</b></div>`).join('')}</div><div class="grid duo"><div class="panel"><h2>Продажи по разделам</h2>${leaders('group')}</div><div class="panel"><h2>Топ покупателей</h2>${leaders('peer')}</div></div><div class="panel"><div class="row wrap"><h2>Заказы · ${a.length}</h2><small>${Object.values(data.more).some(Boolean)?'Загружена часть истории':'По загруженной истории'} · ${esc(cur)}</small></div>${table(a.slice(page*20,page*20+20))}${pager(a.length)}</div>`
}
function exportCsv(){
 let csv=[['ID','Тип','Дата МСК','Раздел','Лот','Пользователь','Статус','Сумма','Валюта'],...filtered().map(o=>[o.id,o.kind==='sell'?'Продажа':'Покупка',o.date?date(o.date):o.raw,o.group,o.title,o.peer,status[o.state],(o.amount/100).toFixed(2).replace('.',','),o.cur])].map(row=>row.map(v=>'"'+String(v).replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
 const a=document.createElement('a');a.download=(demo?'demo-':'')+'FunDesk.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function parseLotPrice(str){
 const n=parseFloat(String(str||'').replace(/\s+/g,'').replace(',','.').replace(/[^0-9.]/g,''));
 return Number.isFinite(n)?n:0;
}
function normLotTitle(s){
 return String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
}
function lotDuplicates(){
 const counts=new Map();
 for(const o of data.offers){
  const k=normLotTitle(o.title);
  if(k)counts.set(k,(counts.get(k)||0)+1);
 }
 return counts;
}
function lots(){
 const dups=lotDuplicates();
 const dupTotal=data.offers.filter(o=>(dups.get(normLotTitle(o.title))||0)>1).length;
 const gameOpts={all:'Все игры'};
 for(const o of data.offers){const v=cat[o.key];if(v&&v[2])gameOpts[v[2]]=v[0];}
 let list=data.offers.map((o,i)=>({...o,i,_price:parseLotPrice(o.price),_dup:dups.get(normLotTitle(o.title))||1,_gid:cat[o.key]?.[2]||''}))
  .filter(o=>match(o.title,o.server,...(cat[o.key]||[])))
  .filter(o=>lotGame==='all'||o._gid===lotGame)
  .filter(o=>lotMin===''||o._price>=+lotMin)
  .filter(o=>lotMax===''||o._price<=+lotMax)
  .filter(o=>!lotDupOnly||o._dup>1);
 if(lotSort==='priceAsc')list.sort((a,b)=>a._price-b._price);
 else if(lotSort==='priceDesc')list.sort((a,b)=>b._price-a._price);
 else if(lotSort==='name')list.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
 const pct=relistTotal?Math.round(100*relistDone/relistTotal):0;
 const bar=relistTotal?`<div class="panel stack" style="margin-bottom:16px"><div class="row wrap"><b>Перевыставление лотов: ${relistDone} / ${relistTotal} (${pct}%)</b><small>Успешно: ${relistOk} · Ошибок: ${relistFail}</small></div><div class="pack-progress"><div class="pack-bar" style="width:${pct}%"></div></div>${relistLog.length?`<div class="pack-log">${relistLog.slice(0,8).map(l=>`<div class="sub">${esc(l)}</div>`).join('')}</div>`:''}</div>`:'';
 const dupBanner=dupTotal?`<div class="warning row wrap"><span>Найдено дублей лотов: <b>${dupTotal}</b> (одинаковые названия в профиле).</span>${btn('toggleDups',lotDupOnly?'Показать все лоты':'Показать только дубли','Filter','sm light')}</div>`:'';
 const filters=`<div class="lot-filters">
  ${select('lotGame',gameOpts,lotGame)}
  ${select('lotSort',{default:'По умолчанию',priceAsc:'Сначала дешёвые',priceDesc:'Сначала дорогие',name:'По названию'},lotSort)}
  <input id="lotMin" type="number" min="0" placeholder="От ₽" value="${esc(lotMin)}">
  <input id="lotMax" type="number" min="0" placeholder="До ₽" value="${esc(lotMax)}">
  ${btn('toggleDups',lotDupOnly?'Только дубли ✓':'Только дубли','Filter','sm '+(lotDupOnly?'tinted':'light'))}
  ${(lotGame!=='all'||lotSort!=='default'||lotMin!==''||lotMax!==''||lotDupOnly)?btn('resetLotFilters','Сброс','X','sm light'):''}
 </div>`;
 return `${bar}${dupBanner}${filters}<div class="panel"><h2>В профиле · ${list.length} из ${data.offers.length}</h2>${list.slice(page*20,page*20+20).map(o=>{const v=cat[o.key]||['FunPay',o.key];return `<div class="item ${o._dup>1?'is-dup':''}"><div class="flex stretch">${gameIcon(v[0],v[2])}<div class="shrink"><div class="flex wrap"><b class="truncate" title="${esc(o.title)}">${esc(o.title)}</b>${o._dup>1?`<span class="pill dup">Дубль ×${o._dup}</span>`:''}</div><small class="truncate">${esc(v[0]+' · '+v[1]+(o.qty?' · '+o.qty+' шт.':''))}</small></div></div><b>${esc(o.price)}</b>${circle('modify:'+o.i,'Pencil','Изменить лот')}${o.key.startsWith('lots:')&&v[2]?liftButton(v[2]):''}</div>`}).join('')||empty('Нет подходящих лотов',btn('new','В каталог','Plus','primary'))}${pager(list.length)}</div>`
}
function catalogPage(){
 let games=new Set(Object.values(cat).map(v=>v[2]));
 return `<div class="tools">${search('Найти игру, категорию или ID раздела')}${selectedGame?btn('back','Все игры','ChevronLeft','light'):''}</div><div class="row headspace"><h2>${selectedGame?esc(Object.values(cat).find(v=>v[2]===selectedGame)?.[0]):'Все игры и сервисы'}</h2><small>${fmt(games.size)} игр и регионов · ${fmt(Object.keys(cat).length)} разделов</small></div><div id="list">${catalogList()}</div>`
}
function catalogList(){
 const list=new Map();
 for(let [key,[name,sub,gid]] of Object.entries(cat)){
  if(selectedGame&&gid!==selectedGame||!match(name,sub,key,gid))continue;
  if(selectedGame)list.set(key,{name:sub,sub:key.startsWith('chips')?'Игровая валюта':'Предложение',to:'create:'+key});
  else if(!list.has(gid))list.set(gid,{name,count:1,to:'game:'+gid});
  else list.get(gid).count++
 }
 const cards=[...list.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 return `<div class="grid tilegrid">${cards.slice(page*36,page*36+36).map(v=>btn(v.to,gameIcon(v.name,selectedGame)+`<div class="shrink"><b class="truncate" title="${esc(v.name)}">${esc(v.name)}</b><small>${v.sub||'Разделов · '+v.count}</small></div>`+icon('ChevronRight'),'','game panel')).join('')}</div>${cards.length?pager(cards.length,36):empty('Совпадений нет. Попробуйте другое название.')}`
}
function remaining(t){
 let s=Math.max(0,t-now());return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')
}
function liftButton(gid){
 let t=data.timers[gid]||{};
 return btn('lift:'+gid,t.until>now()?remaining(t.until):'Поднять','ChevronsUp','sm tinted',`title="Поднять все активные разделы этой игры" data-lift="${t.until||0}" ${t.until>now()?'disabled':''}`)
}
function autoList(compact){
 let list=groups();
 return list.slice(0,compact?4:undefined).map(({name,gid,count})=>{
  const t=data.timers[gid]||{},active=t.auto&&!data.paused;
  const time=active?t.next:t.until;
  const info=time>now()?`<span data-until="${time}">${remaining(time)}</span>${t.estimate?' · план':''}`:active?'В очереди':t.auto?'Пауза':'Можно запросить';
  return `<div class="item"><div class="flex stretch">${gameIcon(name,gid)}<div class="shrink"><b class="truncate">${esc(name)}</b><div class="sub">${info}${!compact?' · лотов '+count:''}</div>${!compact&&t.status?'<small>'+esc(t.status)+'</small>':''}</div></div>${compact?'':liftButton(gid)}${toggle('auto:'+gid,t.auto,'Автоподнятие '+name)}</div>`
 }).join('')||empty('Здесь появятся активные лоты с функцией поднятия')
}
function automation(){
 const v=data.interval;
 return `<div class="grid duo"><div class="stack"><div class="panel"><div class="row"><h2>Поднятие по играм</h2><span class="pill ${data.paused?'open':'done'}">${data.paused?'Пауза':'Каждые '+v+' ч'}</span></div>${autoList(false)}</div>${alertBox('Поднимаются все активные обычные предложения выбранной игры. Валюта в разделах chips управляется отдельно на FunPay. Таймер с пометкой «план» рассчитан по расписанию. Реальный срок площадка сообщает при запросе.')}</div>
 <div class="panel stack"><h2>Расписание</h2><label class="field">Интервал поднятия${select('interval',Object.fromEntries([1,2,4,6,8,12,24].map(n=>[n,n+' ч'])),v)}</label>
 <label class="field">Обновление данных${select('refresh',{5:'5 мин',15:'15 мин',30:'30 мин',60:'60 мин'},data.refresh)}</label>
 <div class="row">Приостановить всё<input id="pause" type="checkbox" ${data.paused?'checked':''}></div>${btn('settings','Сохранить','Check','primary')}<small>Оставьте компьютер, сервер и браузер с расширением включёнными. Вкладку панели можно закрыть.</small></div></div>
 <div class="panel"><h2>Журнал действий</h2>${data.events.map(([t,m])=>`<div class="item"><span>${esc(m)}</span><small>${date(t)}</small></div>`).join('')||empty('Событий пока нет')}</div>`
}
function settings(){
 return `<div class="grid duo"><div class="panel stack"><h2>Подключение FunPay</h2><div class="flex"><div class="avatar">${icon('UserRound')}</div><div><h3>${esc(data.name)}</h3><div class="sub">${demo?'Все заказы и суммы вымышлены':data.online?'Подключено · ID '+esc(data.uid):'Синхронизация приостановлена'}</div></div></div>
 <div class="flex wrap">${btn('connect',demo?'Подключить FunPay':'Подключение','Link','primary')}${btn('sync','Синхронизировать','RefreshCw')}</div>
 ${real.uid?btn('disconnect','Отключить и очистить историю','Trash2','danger'):''}
 ${alertBox('Вход выполняется только на funpay.com. Используется активная сессия того браузера, где установлено расширение. Заказы сохраняются на компьютере. Для выхода из аккаунта используйте меню FunPay в браузере.')}
 <div class="row">Тёмная тема${toggle('theme',document.documentElement.classList.contains('dark'),'Тёмная тема')}</div></div>
 <div class="panel stack"><h2>О данных</h2><p>Панель доступна на этом компьютере. Время указано по Москве. Суммы в разных валютах разделены.</p><p>Баланс берётся из верхнего меню FunPay. Он может быть округлён. Для сверки откройте раздел финансов площадки.</p><p>Оборот считается по завершённым заказам. Комиссии, себестоимость и вывод средств в расчёт не входят.</p><a class="btn" href="https://funpay.com/trade/info" rel="noopener" target="_blank">Правила FunPay ${icon('ExternalLink')}</a></div></div>`
}
function packUploader(){
 const groups=new Map();
 packItems.forEach((p,i)=>{const v=p.folder||'other';if(!groups.has(v))groups.set(v,[]);groups.get(v).push({p,i})});
 const sorted=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 const readyCount=packItems.filter(p=>p.drive_url&&p.drive_url.trim().startsWith('https://')).length;
 const cards=sorted.map(([ver,list])=>`<div class="pack-group"><div class="row headspace"><h3>Версия Minecraft ${esc(ver)}</h3><small>${list.length} шт.</small></div><div class="stack">${list.map(({p,i})=>{
  const st=p._status||'';
  const pill=st==='ok'?'<span class="pill done">Опубликован</span>':st==='err'?'<span class="pill refund">Ошибка</span>':st==='run'?'<span class="pill open">Публикуется…</span>':p.drive_url?.startsWith('https://')?'<span class="pill done">Готов</span>':'<span class="pill open">Нужна ссылка</span>';
  return `<div class="panel pack-card" data-pack="${i}">
   <div class="row wrap"><div class="flex stretch"><b>${esc(p.clean_name||p.filename)}</b><span class="pill">${esc(p.ext?.toUpperCase()||'ZIP')} · ${esc(p.size_mb)} МБ</span>${pill}</div><div class="flex">${btn('packPreview:'+i,'1000 строк','Eye','sm light')}${circle('packDel:'+i,'Trash2','Убрать','light')}</div></div>
   <div class="pack-grid">
    <label class="field">Название лота<input type="text" maxlength="100" data-pfield="title" data-pi="${i}" value="${esc(p.title)}"></label>
    <label class="field">Цена (₽)<input type="number" min="1" data-pfield="price" data-pi="${i}" value="${esc(p.price??packDefaultPrice)}"></label>
    <label class="field">Копий в автовыдаче<input type="number" min="1" max="2000" data-pfield="copies" data-pi="${i}" value="${esc(p.copies??packDefaultCopies)}"></label>
   </div>
   <label class="field">Ссылка на Google Drive (автовыдача)<input type="url" placeholder="https://drive.google.com/file/d/... или /drive/folders/..." data-pfield="drive_url" data-pi="${i}" value="${esc(p.drive_url||'')}"></label>
   <label class="field">Описание лота<textarea data-pfield="description" data-pi="${i}">${esc(p.description)}</textarea></label>
   ${p._error?`<small class="danger">${esc(p._error)}</small>`:''}
  </div>`}).join('')}</div></div>`).join('');
 const pct=packTotal?Math.round(100*packProgress/packTotal):0;
 return `<div class="stack">
  <div class="panel stack">
   <div class="row wrap"><h2>Массовая загрузка ресурспаков</h2><div class="flex wrap">${btn('packImport','Импорт из папки (15 паков)','Download','tinted')}<label class="btn primary pack-file-btn">${icon('Upload')}Загрузить .zip / .rar<input id="packFiles" type="file" accept=".zip,.rar" multiple hidden></label></div></div>
   <div class="pack-drop" id="packDrop">${icon('Layers')}<div><b>Перетащите сюда архивы .zip или .rar</b><div class="sub">FunDesk автоматически прочитает pack.mcmeta, отсортирует по версиям Minecraft, сформирует название/описание и продублирует ссылку Google Drive 1000 раз в автовыдаче.</div></div></div>
   <div class="pack-toolbar">
    <label class="field">Категория FunPay<input id="packCat" type="text" value="${esc(packDefaultCategory)}" placeholder="lots:2539"></label>
    <label class="field">Цена по умолчанию (₽)<input id="packPrice" type="number" min="1" value="${esc(packDefaultPrice)}"></label>
    <label class="field">Дублей ссылки<input id="packCopies" type="number" min="1" max="2000" value="${esc(packDefaultCopies)}"></label>
    <label class="field">Общая ссылка на пустые<input id="packBulkUrl" type="url" value="${esc(packBulkUrl)}" placeholder="https://drive.google.com/drive/folders/..."></label>
   </div>
   <div class="row wrap">
    <div class="flex wrap">${btn('packApplyUrl','Применить ссылку ко всем пустым','Link','light')}${btn('packApplyDefaults','Применить цену и кол-во','Check','light')}${packItems.length?btn('packClear','Очистить список','Trash2','light'):''}</div>
    <div class="flex wrap"><small>Готово к публикации: ${readyCount} / ${packItems.length}</small>${btn('packPublishAll',packQueueRunning?'Публикация…':'Выставить все ресурспаки','Zap','primary',packQueueRunning||!readyCount?'disabled':'')}</div>
   </div>
   ${packTotal?`<div class="pack-progress"><div class="pack-bar" style="width:${pct}%"></div></div><small>Прогресс: ${packProgress} / ${packTotal} (${pct}%)</small>`:''}
   ${packLog.length?`<div class="pack-log">${packLog.slice(0,12).map(l=>`<div class="sub">${esc(l)}</div>`).join('')}</div>`:''}
  </div>
  ${packItems.length?cards:empty('Загрузите .zip/.rar архивы или нажмите «Импорт из папки (15 паков)»')}
 </div>`
}
function render(motion=true){
 gameIndex();
 data=demo?example:real;
 if(!currencies().includes(cur))cur=currencies()[0]||'₽';
 nav();
 $('#content').innerHTML=(real.warning?alertBox(real.warning,'warning'):'')+(tab===0&&Object.values(data.more).some(Boolean)?`<div class="warning row wrap">Часть истории ещё не загружена.${btn('deep','Загрузить ещё','History','sm light')}</div>`:'')+
 [overview,analytics,()=>`<div class="tools">${search('Найти лот')}${btn('tab:4','Автоподнятие','Zap','tinted')}${relistRunning?btn('relistStop','Остановить','X','danger'):btn('relistAll','Перевыставить все','RefreshCw','primary',demo||!data.offers.some(o=>o.key.startsWith('lots:'))?'disabled':'')}</div><div id="list">${lots()}</div>`,catalogPage,automation,settings,packUploader][tab]();
 if(tab===0)initHaloGlobe();
 watch.disconnect();
 if(motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  $$('.panel').forEach((el,i)=>{
   if(el.getBoundingClientRect().top>innerHeight){el.classList.add('scrollin','reveal');watch.observe(el)}
   else{el.classList.add('appear');el.style.animationDelay=Math.min(i*36,250)+'ms';el.onanimationend=e=>{if(e.target===el)el.classList.remove('appear')}}
  });
  $$('.num[data-n]').forEach(el=>{let t=performance.now(),n=+el.dataset.n;function step(time){let x=Math.min(1,(time-t)/630);el.textContent=cash(x===1?n:100*Math.round(n*(1-(1-x)**4)/100));if(x<1&&el.isConnected)requestAnimationFrame(step)}requestAnimationFrame(step)});
 }
}
const watch=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{if(isIntersecting){target.classList.remove('scrollin');watch.unobserve(target)}}));
function go(n){
 query='';page=0;selectedGame='';tab=n;window.scrollTo({top:0,behavior:'instant'});render()
}

function connect(){
 const address=/YaBrowser/.test(navigator.userAgent)?'browser://extensions':/Edg\//.test(navigator.userAgent)?'edge://extensions':'chrome://extensions';
 const installed=link.linked;
 const text=installed?`<div class="flex"><span class="ico green">${icon('CircleCheck')}</span><div><b>Расширение подключено</b><div class="sub">${link.syncing?'Получаем данные профиля…':'Используется текущий профиль браузера'}</div></div></div>
 <p>Если ты уже вошёл в FunPay, панель узнает аккаунт автоматически. Иначе откроется обычная вкладка входа на funpay.com. Выбери русский язык и войди, затем вернись сюда.</p>
 ${btn('login','Подключить через браузер','ExternalLink','primary',link.syncing?'disabled':'')}`:
 `<div class="steps stack"><p>Открой страницу расширений в том же браузере, где ты вошёл в FunPay. Скопируй адрес ниже в новую вкладку.</p>
 <div class="row copyline"><code id="extAddress">${address}</code>${circle('copyExt','ClipboardList','Скопировать адрес','light')}</div>
 <p>Включи «Режим разработчика» и нажми «Загрузить распакованное расширение».</p>
 <p>Выбери папку BrowserAddon внутри распакованного FunDesk-2. Оставь сервер включённым. Подключение запустится автоматически.</p></div>
 <div class="flex"><i class="dot demo"></i><small>Ожидаем расширение · проверка каждые 3 секунды</small></div>
 ${btn('probe','Проверить подключение','RefreshCw','tinted')}`;
 modal('Подключить FunPay',`<div id="connectSheet" class="stack">${text}</div>${alertBox('Пароль и коды вводи только на funpay.com. Расширение не запрашивает доступ к cookies.')}`)
}
async function probe(){
 const a=await api('link'),changed=a.linked!==link.linked||a.syncing!==link.syncing;
 const was=link.syncing;link=a;
 if(changed){
  if($('#connectSheet'))connect();
  if($('#header').firstChild)nav();
 }
 if(was&&!a.syncing||demo||!real.online){
  const wasDemo=demo;
  await updateState();
  if(wasDemo&&!demo&&real.online){
   if($('#connectSheet'))dialog.close();
   toast('Подключено · '+real.name)
  }
 }
}
function fieldsHtml(fields){
 return fields.map(f=>{
  let attr=` data-field="${f.i}" ${f.limit>0?'maxlength="'+f.limit+'"':''} ${f.required?'required':''}`;
  let val=esc(f.value);
  let control=f.kind==='check'?`<input type="checkbox" ${attr} ${f.value?'checked':''}>`:f.kind==='area'?`<textarea ${attr}>${val}</textarea>`:f.kind==='select'?`<select ${attr}>${f.opts.map(([id,t])=>`<option value="${esc(id)}" ${id===f.value?'selected':''}>${esc(t)}</option>`).join('')}</select>`:`<input type="text" ${attr} value="${val}">`;
  return `<label class="field ${f.kind}">${esc(f.label)}${control}</label>`
 }).join('')
}
function patches(){
 return Object.fromEntries($$('[data-field]').map(el=>[el.dataset.field,el.type==='checkbox'?el.checked:el.value]))
}
async function openForm(key,id=''){
 const [game,sub]=cat[key];
 if(demo){
  modal(game+' · '+sub,`${alertBox('Это пример редактора. После входа поля загрузятся из выбранного раздела FunPay. В демо публикация отключена.')}<label class="field">Название<input placeholder="Краткое описание товара"></label><label class="field">Описание<textarea placeholder="Что получит покупатель"></textarea></label><label class="field">Цена<input type="number" min="0" placeholder="₽"></label>${btn('connect','Подключить FunPay','Link','primary')}`);
  return
 }
 const form=await api('edit',{key,id});editor=form;
 modal(game+' · '+sub,`<p class="sub">Поля открыты во вкладке FunPay. Изображения и автовыдачу настройте там. Сохраняйте только в одной вкладке.</p><div id="fields" class="stack">${fieldsHtml(form.fields)}</div><label class="field check"><input id="confirm" type="checkbox">Я проверил цену и условия. Сохранить на FunPay.</label><div class="sticky">${btn('close','Закрыть')}${btn('save','Сохранить на FunPay','Check','primary')}</div>`)
}
async function updateState(full=false){
 let a=await api('state');
 if(full||a.last!==real.last&&real.last)cat=await api('catalog');
 const changed=JSON.stringify(a)!==originState;
 originState=JSON.stringify(a);real=a;demo=!real.uid;
 if(full||changed)render(full)
}
async function live(action,body){
 let result=await api(action,body);
 if(dialog.open)dialog.close();
 await updateState(true);if(result.msg)toast(result.msg)
}
function demoChange(msg){
 data.events.unshift([now(),msg]);render(false);toast('Демо · '+msg)
}
async function perform(raw){
 const [action,value]=raw.split(':'),gid=value;
 switch(action){
 case 'close':dialog.close();break;
 case 'theme':localStorage.theme=document.documentElement.classList.toggle('dark')?'dark':'light';render(false);break;
 case 'eye':muted=!muted;render(false);break;
 case 'tab':go(+value);break;
 case 'period':period=+value;render();break;
 case 'legend':if(hidden.has(+value))hidden.delete(+value);else{hidden.clear();hidden.add(+value)}render(false);break;
 case 'kind':kind=value;page=0;render(false);break;
 case 'csv':exportCsv();break;
 case 'prev':case 'next':page+=action==='next'?1:-1;render(false);window.scrollTo({top:$('#list').offsetTop-55,behavior:'smooth'});break;
 case 'new':case 'back':go(3);break;
 case 'game':selectedGame=value;page=0;query='';render();window.scrollTo({top:0,behavior:'smooth'});break;
 case 'create':await openForm(raw.slice(7));break;
 case 'modify':{let o=data.offers[+value];await openForm(o.key,o.id);break}
 case 'save':{
  if(!$('#confirm').checked)throw Error('Подтвердите сохранение на FunPay.');
  if($$('[data-field]').some(e=>!e.reportValidity()))break;
  await live('save',{ticket:editor.ticket,patch:patches()});break
 }
 case 'funds':{
  const amounts=Object.entries(data.balances||{});
  modal('Финансы',`<div><small>Баланс в меню FunPay</small><h2>${esc(data.balance)}</h2></div>${amounts.length?'<div class="balanceList"><div class="row"><b>Валюта</b><b>Всего</b><b>Доступно</b></div>'+amounts.map(([c,[t,a]])=>`<div class="row item"><b>${esc(c)}</b><span>${cash(t,c)}</span><b>${cash(a,c)}</b></div>`).join('')+'</div>':alertBox('В меню баланс может быть округлён. Площадка не отдала разбивку по валютам.')}<a class="btn" target="_blank" rel="noopener" href="https://funpay.com/account/balance">Финансы на FunPay ${icon('ArrowUpRight')}</a>`);break
 }
 case 'connect':connect();break;
 case 'login':await live('login',{});break;
 case 'probe':await probe();if(!link.linked)toast('Расширение пока не подключено.');break;
 case 'copyExt':await navigator.clipboard.writeText($('#extAddress').textContent);toast('Адрес скопирован');break;
 case 'sync':case 'deep':await live('sync',{deep:action==='deep'});break;
 case 'disconnect':modal('Отключить профиль?',`<p>История, журнал и расписание в FunDesk будут удалены. На FunPay заказы останутся. Чтобы завершить сессию, сначала выйдите через меню FunPay в браузере.</p>${btn('forget','Очистить историю','Trash2','danger')}`);break;
 case 'forget':await live('disconnect',{});go(0);break;
 case 'settings':{
  const patch={interval:+$('#interval').value,refresh:+$('#refresh').value,paused:$('#pause').checked};
  if(demo){Object.assign(data,patch);demoChange('Расписание сохранено')}else await live('settings',patch);
  break
 }
 case 'lift':case 'auto':{
  const group=groups().find(g=>g.gid===gid),t=data.timers[gid]||{};
  if(action==='auto'&&t.auto){
   if(demo){t.auto=false;demoChange('Автоподнятие выключено')}else await live('auto',{gid,auto:false});break
  }
  modal(group.name,`<p>${action==='lift'?'Запросить поднятие всех обычных лотов этой игры?':'Включить автоматическое поднятие всех обычных лотов этой игры, включая новые? Первый запрос уйдёт при первой возможности, затем каждые '+data.interval+' ч с учётом ограничений площадки.'}</p>${demo?alertBox('Тестовый режим. Запросы на FunPay не отправляются.'):''}${btn((action==='lift'?'raise:':'enable:')+gid,action==='lift'?'Поднять лоты':'Включить','Zap','primary')}`);break
 }
 case 'enable':case 'raise':{
  if(!demo){await live(action==='enable'?'auto':'raise',{gid,auto:true});break}
  let t=data.timers[gid]||={};if(action==='enable')t.auto=true;
  if(!t.until||t.until<=now()){t.until=t.next=now()+data.interval*3600;t.last=now()}
  dialog.close();demoChange(action==='enable'?'Автоподнятие включено':'Лоты подняты');break
 }
 case 'packImport':{
  const r=await api('packs/manifest');
  packItems=(r.items||[]).map(x=>({...x,price:x.price||packDefaultPrice,category:packDefaultCategory,copies:x.copies||packDefaultCopies}));
  packLog=[`Импортировано ${packItems.length} паков из manifest_packs.json`,...packLog];
  render(false);toast(`Загружено ${packItems.length} ресурспаков`);break
 }
 case 'packDel':{packItems.splice(+value,1);render(false);break}
 case 'packClear':{packItems=[];packProgress=0;packTotal=0;render(false);break}
 case 'packApplyUrl':{
  const u=($('#packBulkUrl')?.value||'').trim();packBulkUrl=u;
  if(!u.startsWith('https://'))throw Error('Введите ссылку Google Drive (https://...).');
  let n=0;packItems.forEach(p=>{if(!p.drive_url?.trim()){p.drive_url=u;n++}});
  render(false);toast(`Ссылка применена к ${n} пакам`);break
 }
 case 'packApplyDefaults':{
  packDefaultCategory=($('#packCat')?.value||'lots:2539').trim();
  packDefaultPrice=Math.max(1,+$('#packPrice')?.value||15);
  packDefaultCopies=Math.max(1,Math.min(2000,+$('#packCopies')?.value||1000));
  packItems.forEach(p=>{p.category=packDefaultCategory;p.price=packDefaultPrice;p.copies=packDefaultCopies});
  render(false);toast('Параметры применены ко всем пакам');break
 }
 case 'packPreview':{
  const p=packItems[+value];if(!p)break;
  const url=(p.drive_url||'').trim()||'https://drive.google.com/drive/folders/YOUR_FOLDER_ID';
  const copies=Math.max(1,Math.min(2000,+(p.copies||packDefaultCopies)));
  const text=Array(copies).fill(url).join('\n');
  modal('Автовыдача · '+copies+' строк',`<div class="sub">${esc(p.title)}</div><textarea readonly style="min-height:260px;font-family:monospace;font-size:12px">${esc(text)}</textarea><div class="row"><small>Строк: ${copies}</small>${btn('copyAuto','Скопировать всё','ClipboardList','primary')}</div>`);
  window._autoCopyText=text;break
 }
 case 'copyAuto':{await navigator.clipboard.writeText(window._autoCopyText||'');toast('Скопировано 1000 строк');break}
 case 'relistStop':{relistStop=true;toast('Останавливаем после текущего лота…');break}
 case 'toggleDups':{lotDupOnly=!lotDupOnly;page=0;render(false);break}
 case 'resetLotFilters':{lotGame='all';lotSort='default';lotMin='';lotMax='';lotDupOnly=false;page=0;render(false);break}
 case 'relistAll':{
  if(demo)throw Error('Сначала подключите аккаунт FunPay.');
  if(!real.online){toast('Автосинхронизация профиля…');await live('sync',{deep:false});}
  const queue=data.offers.filter(o=>o.key.startsWith('lots:')&&/^\d+$/.test(String(o.id||'')));
  if(!queue.length)throw Error('В профиле нет обычных лотов для перевыставления.');
  relistRunning=true;relistStop=false;relistDone=0;relistOk=0;relistFail=0;relistTotal=queue.length;relistLog=[];
  render(false);
  for(const o of queue){
   if(relistStop){relistLog.unshift('■ Остановлено пользователем');break}
   try{
    const res=await api('relist_offer',{key:o.key,id:String(o.id)});
    relistOk++;relistLog.unshift(`✓ #${o.id} ${o.title.slice(0,48)} — ${res.msg||'перевыставлен'}`);
   }catch(e){
    relistFail++;relistLog.unshift(`✗ #${o.id} ${o.title.slice(0,48)} — ${e.message}`);
   }
   relistDone++;render(false);
   if(relistDone<relistTotal&&!relistStop)await new Promise(r=>setTimeout(r,2200));
  }
  relistRunning=false;render(false);
  toast(`Готово: ${relistOk} перевыставлено, ${relistFail} ошибок`);
  break
 }
 case 'packPublishAll':{
  if(demo)throw Error('Сначала подключите аккаунт FunPay в разделе «Настройки».');
  if(!real.online){toast('Автосинхронизация профиля…');await live('sync',{deep:false});}
  const queue=packItems.filter(p=>p.drive_url?.trim().startsWith('https://')&&p._status!=='ok');
  if(!queue.length)throw Error('Нет готовых паков с заполненной ссылкой Google Drive.');
  packQueueRunning=true;packProgress=0;packTotal=queue.length;render(false);
  for(const p of queue){
   p._status='run';p._error='';render(false);
   try{
    const res=await api('pack_publish',{category:p.category||packDefaultCategory,title:p.title,description:p.description,price:p.price||packDefaultPrice,drive_url:p.drive_url.trim(),copies:p.copies||packDefaultCopies,active:p.active!==false});
    p._status='ok';packLog.unshift(`✓ ${p.clean_name} — ${res.msg||'опубликован'} (${res.copies||p.copies} строк)`);
   }catch(e){
    p._status='err';p._error=e.message;packLog.unshift(`✗ ${p.clean_name} — ${e.message}`);
   }
   packProgress++;render(false);
   if(packProgress<packTotal)await new Promise(r=>setTimeout(r,2800));
  }
  packQueueRunning=false;render(false);toast(`Публикация завершена: ${packProgress}/${packTotal}`);break
 }
 }
}
async function handle(fn,b){
 if(busy)return;
 busy=true;document.body.classList.add('running');if(b){b.disabled=true;b.classList.add('loading')}
 try{await fn()}catch(err){
  if(dialog.open&&$('#inlineMsg')){$('#inlineMsg').textContent=err.message;$('#inlineMsg').scrollIntoView({block:'nearest'})}else toast(err.message);
  try{await updateState()}catch{}
 }finally{busy=false;document.body.classList.remove('running');if(b){b.disabled=false;b.classList.remove('loading')}}
}
document.addEventListener('pointerdown',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 let r=b.getBoundingClientRect(),s=document.createElement('i');s.className='ripple';s.style.left=e.clientX-r.left-5+'px';s.style.top=e.clientY-r.top-5+'px';b.append(s);setTimeout(()=>s.remove(),610)
});
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-act]');if(!b||b.disabled)return;
 handle(()=>perform(b.dataset.act),b)
});
document.addEventListener('input',e=>{
 if(e.target.id==='q'){query=e.target.value;page=0;$('#list').innerHTML=({1:historyList,2:lots,3:catalogList})[tab]()}
 if(e.target.dataset.pfield){
  const i=+e.target.dataset.pi,k=e.target.dataset.pfield;
  if(packItems[i])packItems[i][k]=e.target.type==='number'?+e.target.value:e.target.value;
 }
 if(e.target.id==='packBulkUrl')packBulkUrl=e.target.value;
 if(e.target.id==='packPrice')packDefaultPrice=+e.target.value||15;
 if(e.target.id==='packCopies')packDefaultCopies=+e.target.value||1000;
 if(e.target.id==='packCat')packDefaultCategory=e.target.value;
 if(e.target.id==='profitFee'){profitFee=Math.max(0,Math.min(50,+e.target.value||0));localStorage.fdFee=profitFee;render(false);}
 if(e.target.id==='profitCost'){profitCost=Math.max(0,Math.min(100,+e.target.value||0));localStorage.fdCost=profitCost;render(false);}
 if(e.target.id==='lotMin'){lotMin=e.target.value;page=0;$('#list').innerHTML=lots();}
 if(e.target.id==='lotMax'){lotMax=e.target.value;page=0;$('#list').innerHTML=lots();}
});
async function ingestPackFiles(files){
 const list=[...files].filter(f=>/\.(zip|rar)$/i.test(f.name));
 if(!list.length){toast('Выберите .zip или .rar архивы');return}
 toast(`Разбираем ${list.length} архивов…`);
 for(const file of list){
  try{
   const buf=await file.arrayBuffer();
   let binary='';const bytes=new Uint8Array(buf);
   for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
   const r=await api('packs/inspect',{filename:file.name,content_b64:btoa(binary)});
   if(r.item){packItems.push({...r.item,price:packDefaultPrice,category:packDefaultCategory,copies:packDefaultCopies});packLog.unshift(`+ ${file.name} → ${r.item.folder}`)}
  }catch(err){packLog.unshift(`✗ ${file.name}: ${err.message}`)}
 }
 render(false);toast(`Добавлено ${list.length} архивов`);
}
document.addEventListener('change',e=>{
 if(e.target.id==='packFiles'){ingestPackFiles(e.target.files);e.target.value='';return}
 const {id,value}=e.target;
 if(['lotGame','lotSort'].includes(id)){if(id==='lotGame')lotGame=value;else lotSort=value;page=0;$('#list').innerHTML=lots();return}
 if(['cur','range','state'].includes(id)){if(id==='cur')cur=value;else if(id==='range')range=value;else state=value;page=0;render(false)}
 if(e.target.hasAttribute('data-field')&&['checkbox','select-one'].includes(e.target.type)){
  handle(async()=>{
   const patch=patches(),ticket=editor.ticket;
   let form=await api('patch',{ticket,patch});if(!editor||editor.ticket!==ticket)return;
   editor=form;$('#fields').innerHTML=fieldsHtml(form.fields);$('#confirm').checked=false
  })
 }
});
document.addEventListener('pointermove',e=>{
 const p=e.target.closest('.plot');
 if(!p){$('.guide')?.remove();$('.tip')?.remove();return}
 const r=p.getBoundingClientRect(),i=Math.max(0,Math.min(period-1,Math.round((period-1)*(e.clientX-r.left)/r.width)));
 if(p.querySelector('.guide')?.dataset.i==i)return;
 p.querySelector('.guide')?.remove();p.querySelector('.tip')?.remove();
 const x=100*i/(period-1);
 p.insertAdjacentHTML('beforeend',`<div class="guide" data-i="${i}" style="left:${x}%">${series.map((v,k)=>hidden.has(k)?'':`<i class="pin" style="top:${100-100*v[i]/+p.dataset.max}%;background:var(--${k?'buy':'sale'})"></i>`).join('')}</div><div class="tip" style="left:clamp(0px,${x}% - 70px,100% - 150px)"><b>${date(now()-86400*(period-i-1),true)}</b><br>Продажи · ${cash(series[0][i])}<br>Покупки · ${cash(series[1][i])}</div>`)
});
setInterval(()=>{
 $$('[data-until]').forEach(e=>e.textContent=+e.dataset.until<=now()?'Срок наступил':remaining(+e.dataset.until));
 $$('[data-lift]:disabled').forEach(e=>{if(+e.dataset.lift<=now()){if(!busy){e.disabled=false;e.innerHTML=icon('ChevronsUp')+'Поднять'}}else e.lastChild.textContent=remaining(+e.dataset.lift)});
},1000);
setInterval(async()=>{
 if(busy||relistRunning||dialog.open||tab===6||tab===4&&document.activeElement.matches('select,input'))return;
 try{await updateState()}catch{toast('Нет связи с локальным сервером. Проверьте окно FunDesk.')}
},12000);
document.addEventListener('dragover',e=>{if(e.target.closest?.('#packDrop')){e.preventDefault();$('#packDrop').classList.add('over')}});
document.addEventListener('dragleave',e=>{if(e.target.closest?.('#packDrop'))$('#packDrop').classList.remove('over')});
document.addEventListener('drop',e=>{const d=e.target.closest?.('#packDrop');if(!d)return;e.preventDefault();d.classList.remove('over');ingestPackFiles(e.dataTransfer.files)});
(async()=>{try{cat=await api('catalog');link=await api('link');example=samples();await updateState()}catch(e){$('#content').textContent='Не удалось загрузить панель. '+e.message}})();

setInterval(async()=>{if(!busy&&example&&(!dialog.open||$('#connectSheet')))try{await probe()}catch{}},3000);
