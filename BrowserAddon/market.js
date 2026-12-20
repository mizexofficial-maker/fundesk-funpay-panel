// Runs on the marketplace home page and the official listing editor only.
// Browser-managed same-origin requests. Only selected display fields leave this tab.
const txt=(el,q)=>(q?el?.querySelector(q):el)?.textContent.trim().replace(/\s+/g,' ')||'';
const all=(d,s)=>Array.from(d.querySelectorAll(s));
const pathOf=a=>new URL(a?.getAttribute('href')||'/',location.origin).pathname;
const ident=d=>String(JSON.parse(d.body?.dataset.appData||'{}').userId||0);
const section=a=>{
 const m=pathOf(a).match(/^\/(?:(?:en|uk)\/)?(lots|chips)\/(\d+)\/?$/);
 return m?m[1]+':'+m[2]:null;
};
const fail=t=>{throw Error(t)};
function assertAccount(d,uid){
 if(!uid||ident(d)!==uid||!txt(d,'.user-link-name'))fail('Профиль изменился или сессия истекла. Обновите вход в FunPay.');
}
async function page(path,body=null){
 const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(16500),...(body?{method:'POST',body}: {})});
 if(!r.ok)fail('FunPay вернул HTTP '+r.status+'. Проверьте вкладку браузера.');
 if(new URL(r.url).origin!==location.origin)fail('Сайт перенаправил запрос. Проверьте FunPay.');
 const d=new DOMParser().parseFromString(await r.text(),'text/html');
 return d;
}
const validPath=(kind,s)=>kind==='sell'?/^\/orders\/trade\/?$/.test(s):/^\/orders\/(?:index|purchases|buy)?\/?$/.test(s);
async function profile(job){
 const d=await page('/');
 const uid=ident(d),name=txt(d,'.user-link-name');
 if(!name||uid==='0')return {guest:true};
 if(job.uid&&job.uid!==uid)fail('В браузере другой профиль. Отключите старый профиль в настройках FunDesk.');
 const categories={};
 for(const box of all(d,'.promo-game-item')){
  const name=txt(box,'.game-title a');
  const regions=Object.fromEntries(all(box,'button[data-id]').map(b=>[b.dataset.id,txt(b)]));
  for(const ul of all(box,'ul[data-id]')){
   const gid=ul.dataset.id;
   if(!name||!/^\d+$/.test(gid))continue;
   for(const a of all(ul,'a[href]')){
    const key=section(a);
    if(key)categories[key]=[name+(regions[gid]?' ('+regions[gid]+')':''),txt(a),gid];
   }
  }
 }
 const paths={sell:'/orders/trade',buy:'/orders/'};
 for(const a of all(d,'a[href]')){
  const path=pathOf(a);
  if(validPath('buy',path)&&(a.querySelector('.badge-orders')||/покупки|purchases/i.test(txt(a))))paths.buy=path;
  if(validPath('sell',path))paths.sell=path;
 }
 return {uid,name,balance:txt(d,'.badge-balance')||'—',categories,paths};
}
async function orders(job){
 if(!validPath(job.kind,job.path))fail('Неизвестный раздел.');
 const d=await page(job.path,job.cursor?new URLSearchParams({continue:job.cursor}):null);
 if(!job.cursor||d.querySelector('.user-link-name'))assertAccount(d,job.uid);
 const rows=[];
 for(const el of all(d,'a.tc-item')){
  const id=txt(el,'.tc-order').replace(/^#/,'').trim();
  if(!/^[a-z\d-]+$/i.test(id))continue;
  const status=txt(el,'.tc-status');
  const state=el.classList.contains('warning')||/возвр|refund/i.test(status)?'refund':
   el.classList.contains('info')||/оплачен|paid|в работе|спор|dispute|арбитраж/i.test(status)?'open':'done';
  rows.push({id,state,raw:txt(el,'.tc-date-time'),price:txt(el,'.tc-price'),
    title:txt(el,'.order-desc div')||txt(el,'.order-desc'),group:txt(el,'.order-desc .text-muted')||txt(el,'.text-muted'),
    peer:txt(el,'.media-user-name span')||txt(el,'.media-user-name')});
 }
 if(!rows.length){
  if(d.querySelector('.user-link-name')&&!d.querySelector('.alert-danger'))return {rows:[],next:''};
  if(d.querySelector('a.tc-item')||!d.querySelector('.tc,.orders-list,.well,.alert,.text-muted,[name=game]'))fail('Не удалось прочитать таблицу заказов.');
 }
 return {rows,next:rows.length?d.querySelector('input[name=continue]')?.value||'':''};
}
async function lots(job){
 if(!/^\d+$/.test(job.uid))fail('Нет аккаунта.');
 const d=await page('/users/'+job.uid+'/');
 assertAccount(d,job.uid);
 const items=[],balances={};
 for(const title of all(d,'.offer-list-title-container')){
  const k=section(title.querySelector('h3 a[href]'));
  if(!k)continue;
  for(const el of all(title.parentElement,'a.tc-item[href]')){
   const id=new URL(el.getAttribute('href'),location.origin).searchParams.get('id');
   if(!/^\d+$/.test(id))continue;
   items.push({id,key:k,title:txt(el,'.tc-desc-text')||txt(el,'.tc-server')||txt(title,'h3'),
     price:txt(el,'.tc-price'),qty:txt(el,'.tc-amount'),server:txt(el,'.tc-server')});
  }
 }
 if(!items.length&&d.querySelector('.offer-list-title-container a,a.tc-item'))fail('Список предложений недоступен.');
 const example=items.find(o=>o.key.startsWith('lots:'));
 if(example)try{
  const lot=await page('/lots/offer?id='+example.id);
  assertAccount(lot,job.uid);
  const box=lot.querySelector('select[name=method]');
  for(const [code,sign] of [['rub','₽'],['usd','$'],['eur','€']]){
   const a=box?.getAttribute('data-balance-total-'+code),b=box?.getAttribute('data-balance-'+code);
   if(a!=null&&b!=null&&isFinite(+a)&&isFinite(+b))balances[sign]=[Math.round(+a*100),Math.round(+b*100)];
  }
 }catch{}
 return {items,balances};
}
async function lift(job){
 if(!/^\d+$/.test(job.gid)||!job.ids?.length||!job.ids.every(v=>/^\d+$/.test(v)))fail('Недопустимый раздел.');
 const d=await page('/');
 assertAccount(d,job.uid);
 const valid=new Set(all(d,'ul[data-id="'+job.gid+'"] a').map(section));
 if(!job.ids.every(id=>valid.has('lots:'+id)))fail('Обновите разделы перед поднятием.');
 const body=new URLSearchParams({game_id:job.gid,node_id:job.ids[0]});
 for(const id of job.ids)body.append('node_ids[]',id);
 const r=await fetch('/lots/raise',{method:'POST',body,redirect:'error',headers:{'X-Requested-With':'XMLHttpRequest'},signal:AbortSignal.timeout(15000)});
 if(!r.ok)fail('Сверьте результат на FunPay. HTTP '+r.status);
 const a=await r.json();
 if(!a||a.modal||a.url||!(a.done||a.msg||a.wait||'error' in a))fail('Сверьте результат на FunPay перед повтором.');
 return {failed:!!a.error,msg:txt(new DOMParser().parseFromString(String(a.msg||''),'text/html').body).slice(0,280),wait:Number(a.wait)||0};
}
let editTicket=null;
async function execute(job){
 if(location.pathname==='/'){
  if(job.op==='profile')return profile(job);
  if(job.op==='orders')return orders(job);
  if(job.op==='lots')return lots(job);
  if(job.op==='lift')return lift(job);
 }else if(['edit','patch','save'].includes(job.op)){
  assertAccount(document,job.uid);
  const chip=location.pathname.startsWith('/chips/');
  if(job.op==='edit')editTicket=job.ticket;
  if(!editTicket||job.ticket!==editTicket)fail('Редактор изменился. Откройте его заново.');
  if(job.op==='save')assertAccount(await page('/'),job.uid);
  const result=await officialEditor({chip,patch:job.patch||{},submit:job.op==='save',autoDelivery:job.autoDelivery||null,namedPatch:job.namedPatch||null,relist:!!job.relist});
  if(result.message||result.fields?.length===0)fail(result.message||'Завершите редактирование во вкладке FunPay.');
  if(result.msg)editTicket=null;
  return result;
 }
 fail('Проверьте открытую вкладку FunPay.');
}
chrome.runtime.onMessage.addListener((job,sender,reply)=>{
 if(sender.id!==chrome.runtime.id)return;
 if(job.op==='ping'){reply(true);return}
 execute(job).then(reply).catch(e=>reply({error:e.message}));
 return true;
});
if(location.pathname==='/'&&txt(document,'.user-link-name'))chrome.runtime.sendMessage({signedIn:true}).catch(()=>{});
