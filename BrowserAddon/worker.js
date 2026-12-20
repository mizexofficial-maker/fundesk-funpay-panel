importScripts('pair.js');
const PANEL='http://127.0.0.1:18341/', FP='https://funpay.com/';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let loop=false,client,watching=false;
async function local(route,body={}){
 const r=await fetch(PANEL+'addon/'+route,{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
  headers:{'Content-Type':'application/json','X-Link':DESK_LINK},
  body:JSON.stringify({...body,client}),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Связь с локальной панелью прервана.');
 const result=await r.json();
 if(result.other)throw Error('Другой профиль браузера уже подключён.');
 return result;
}
async function getTab(id){if(id)try{return await chrome.tabs.get(id)}catch{}}
async function deliver(id,job,opening=false,expectedUrl=null){
 const target=expectedUrl?new URL(expectedUrl):null;
 // Wait for the isolated script on the target page. Never repeat a write after dispatch.
 for(let n=0;n<(opening?55:18);n++){
  const t=await getTab(id);
  if(!t)break;
  let urlOk=!target;
  if(target&&t.url){
   try{
    const cur=new URL(t.url);
    urlOk=cur.origin===target.origin&&cur.pathname===target.pathname&&cur.search===target.search;
   }catch{urlOk=false}
  }
  const loadOk=!opening||t.status==='complete'||n>22;
  if(urlOk&&loadOk){
   let ready=false;
   try{ready=await chrome.tabs.sendMessage(id,{op:'ping'})}catch{}
   if(ready){
    try{
     return await chrome.tabs.sendMessage(id,job);
    }catch(err){
     if(opening&&job.op!=='save'&&String(err?.message||'').includes('message channel closed')&&n<48){
      await wait(500);
      continue;
     }
     throw err;
    }
   }
  }
  await wait(240);
 }
 throw Error('Вкладка недоступна. Проверьте вход и проверку FunPay в этом браузере.');
}
async function findFunPayTab(excludeId){
 try{
  const list=await chrome.tabs.query({url:FP+'*'});
  return list.find(t=>t.id!==excludeId&&!t.discarded&&!t.url?.includes('/account/login'))||null;
 }catch{return null}
}
async function ensureTab(id,url,excludeId,activate=false){
 let t=await getTab(id);
 if(t?.discarded)t=null;
 if(!t)t=await findFunPayTab(excludeId);
 if(t){
  const needNav=t.url!==url;
  const props={};
  if(needNav)props.url=url;
  if(activate)props.active=true;
  if(Object.keys(props).length)await chrome.tabs.update(t.id,props);
  if(needNav)await wait(350);
  return await getTab(t.id)||t;
 }
 return await chrome.tabs.create({url,active:activate});
}
async function run(job){
 let {home,editTab,ticket}=await chrome.storage.session.get(['home','editTab','ticket']);
 if(job.op==='edit'){
  if(!/^(lots|chips):[0-9]+$/.test(job.key)||!/^\d*$/.test(job.oid))throw Error('Неверный раздел');
  const [type,num]=job.key.split(':');
  const url=FP+(type==='chips'?'chips/'+num+'/trade':'lots/offerEdit?'+(job.oid?'offer='+job.oid:'node='+num));
  const tab=await ensureTab(editTab,url,home,false);
  await chrome.storage.session.set({editTab:tab.id,ticket:job.ticket});
  return await deliver(tab.id,job,true,url);
 }
 if(['patch','save'].includes(job.op)){
  if(!ticket||ticket!==job.ticket)throw Error('Откройте редактор заново.');
  return await deliver(editTab,job);
 }
 let t=await getTab(home);
 if(t?.url?.startsWith(FP+'account/login')){
  if(job.interactive)await chrome.tabs.update(t.id,{active:true});
  watching=true;return {guest:true};
 }
 if(!t||t.discarded||!t.url?.startsWith(FP)){
  t=await ensureTab(home,FP,editTab,false);
  home=t.id;
  await chrome.storage.session.set({home});
 }else if(t.url!==FP){
  await chrome.tabs.update(t.id,{url:FP});
  await wait(350);
 }
 let result;
 try{
  result=await deliver(home,job,true,FP);
 }catch(e){
  // Fallback once if the reused tab was stale/frozen.
  if(job.op==='profile'){
   const fresh=await chrome.tabs.create({url:FP,active:false});
   home=fresh.id;
   await chrome.storage.session.set({home});
   result=await deliver(home,job,true,FP);
  }else throw e;
 }
 if(result.guest&&job.op==='profile'){
  watching=true;
  if(job.interactive)await chrome.tabs.update(home,{url:FP+'account/login',active:true});
 }else if(job.op==='profile')watching=false;
 return result;
}
async function start(){
 if(loop||!DESK_LINK)return;
 loop=true;
 try{
  client=(await chrome.storage.local.get('client')).client||crypto.randomUUID();
  await chrome.storage.local.set({client});
  while(true){
   await chrome.storage.session.get('home');
   const job=await local('next');
   if(!job.id)continue;
   let result;
   try{result=await run(job)}catch(e){result={error:e.message||'Вкладка закрылась. Сверьте результат с FunPay.'}}
   await local('reply',{id:job.id,result:result||{error:'Ответ не получен. Проверьте FunPay.'}});
  }
 }catch{}finally{loop=false}
}
chrome.action.onClicked.addListener(()=>{chrome.tabs.create({url:PANEL});start()});
chrome.runtime.onInstalled.addListener(()=>{chrome.alarms.create('check',{periodInMinutes:.5});start()});
chrome.runtime.onStartup.addListener(()=>{chrome.alarms.create('check',{periodInMinutes:.5});start()});
chrome.alarms.onAlarm.addListener(start);
chrome.runtime.onMessage.addListener((msg,sender)=>{
 if(sender.id!==chrome.runtime.id)return;
 if(msg.wake&&sender.url===PANEL)start();
 if(msg.signedIn&&sender.url===FP){
  if(!loop)start();
  else if(watching)chrome.storage.session.get('home').then(async s=>{
   const old=await getTab(s.home);
   if(old?.url?.startsWith(FP+'account/login')&&old.id!==sender.tab.id)
    await chrome.storage.session.remove('home');
   await local('ready');
  }).catch(()=>{});
 }
});
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
 if(!watching||change.status!=='complete'||!tab.url?.startsWith(FP)||tab.url.includes('/account/'))return;
 chrome.storage.session.get('home').then(s=>{if(s.home===id)local('ready').catch(()=>{})});
});
