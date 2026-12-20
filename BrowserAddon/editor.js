// Runs only in the selected official editor, never on an account/login page.
async function officialEditor({patch,submit,chip,autoDelivery,namedPatch,relist}) {
  const form = [...document.forms].find(f => {
    const u=new URL(f.getAttribute('action'),location.href);
    return u.origin===location.origin && (chip ? /\/chips\/saveOffers\/?$/ : /\/lots\/offerSave\/?$/).test(u.pathname);
  });
  if (!form) return {message:'Для этого раздела завершите оформление в окне FunPay.'};
  const controls = [...form.querySelectorAll('input[name],textarea[name],select[name]')];
  const clean = el => el?.textContent.trim().replace(/\s+/g,' ')||'';
  if (!chip && namedPatch && typeof namedPatch==='object') {
    for (const el of controls) {
      if (el.disabled) continue;
      if (el.name === 'server_id' && el.tagName === 'SELECT' && (!el.value || el.value === '0') && !Object.hasOwn(namedPatch, 'server_id')) {
        const opts = [...el.options].filter(o => o.value && o.value !== '0');
        const preferred = opts.find(o => /java|любой|все|другое|other/i.test(o.textContent)) || opts[0];
        if (preferred) {
          el.value = preferred.value;
          el.dispatchEvent(new Event('input',{bubbles:true}));
          el.dispatchEvent(new Event('change',{bubbles:true}));
        }
      }
      if (Object.hasOwn(namedPatch, el.name)) {
        const val = namedPatch[el.name];
        if (['checkbox','radio'].includes(el.type)) el.checked = !!val;
        else el.value = String(val ?? '');
        el.dispatchEvent(new Event('input',{bubbles:true}));
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
  }
  if (!chip && autoDelivery && typeof autoDelivery.text === 'string' && autoDelivery.text.trim()) {
    const adCheck = form.querySelector('input[type="checkbox"][name="auto_delivery"], .auto-delivery-box input[type="checkbox"]');
    if (adCheck && !adCheck.checked) {
      adCheck.checked = true;
      adCheck.dispatchEvent(new Event('input',{bubbles:true}));
      adCheck.dispatchEvent(new Event('change',{bubbles:true}));
    }
    const adArea = form.querySelector('textarea[name="secrets"], .auto-delivery-box textarea, textarea[name*="secret"], textarea[name="auto_delivery_text"]');
    if (adArea) {
      adArea.value = autoDelivery.text;
      adArea.dispatchEvent(new Event('input',{bubbles:true}));
      adArea.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }
  let fields=[];
  controls.forEach((el,i)=>{
    const name=el.name, type=el.type, box=el.closest('.form-group,.lot-field'), row=el.closest('tr,.tc-item');
    const buttons = [...(el.closest('.lot-field-radio-box')?.querySelectorAll('button')||[])];
    if (/csrf|password|token|deleted|auto_delivery|offer_id|node_id|\[images\]/i.test(name)
        || (!autoDelivery && /secret/i.test(name))
        || ['submit','button','file','password','reset'].includes(type) || (type==='hidden'&&!buttons.length)
        || el.readOnly || (!autoDelivery && el.closest('.auto-delivery-box'))) return;
    if (!chip && !/^(price|amount|active|server|side|fields\[|lot\[|payment_msg|description|summary)/.test(name)) return;
    const opts = buttons.length?buttons.map(b=>[b.value,clean(b)]):el.options?[...el.options].map(o=>[o.value,clean(o)]):null;
    const check=['checkbox','radio'].includes(type);
    if(!el.disabled && Object.hasOwn(patch,i)) {
      const value=patch[i];
      if(check) el.checked=!!value;
      else if(!opts||opts.some(o=>o[0]===String(value))) el.value=String(value);
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
    }
    if(el.disabled) return;
    let label=clean(el.closest('label')) || clean(box?.querySelector('label')) || el.placeholder ||
      ({price:'Цена',amount:'Количество',active:'Активное предложение'}[name])|| name;
    let server=clean(row?.querySelector('.tc-server,td:first-child'));
    if(chip && row) label=[server,clean(row.querySelector('.tc-side')),label].filter(Boolean).join(' · ');
    const lang=name.match(/\[(ru|en|uk)\]/i)?.[1];
    if(lang) label+=' · '+lang.toUpperCase();
    fields.push({i,label:label.slice(0,160),kind:check?'check':opts?'select':type==='textarea'?'area':'text',
      opts,value:check?el.checked:el.value,limit:el.maxLength||-1,required:el.required,price:name==='price'});
  });
  if(!submit)return {fields};
  if(!fields.length||form.querySelector('[name=deleted]')?.value==='1'||!form.checkValidity())
      return {rejected:'Проверьте обязательные поля формы на FunPay.'};
  // Form data is sent only to this same FunPay origin. No hidden fields go to FunDesk.
  const endpoint=chip?'/chips/saveOffers':'/lots/offerSave';
  const data=new URLSearchParams();
  for(const [k,v] of new FormData(form))if(typeof v==='string')data.append(k,v);
  if(!chip && namedPatch && typeof namedPatch==='object'){
    for(const [k,v] of Object.entries(namedPatch)){
      if(k==='active'){
        if(v) data.set('active','on');
        else data.delete('active');
      } else {
        data.set(k,String(v??''));
      }
    }
    if(!data.get('server_id')||data.get('server_id')==='0'){
      const srv=form.querySelector('select[name="server_id"]');
      if(srv){
        const opts=[...srv.options].filter(o=>o.value&&o.value!=='0');
        const preferred=opts.find(o=>/java|любой|все|другое|other/i.test(o.textContent))||opts[0];
        if(preferred) data.set('server_id',preferred.value);
      }
    }
    for(const sel of form.querySelectorAll('select[name]')){
      if(sel.disabled||!sel.name||sel.name==='server_id')continue;
      if(sel.required&&(!data.get(sel.name)||data.get(sel.name)==='0')){
        const opts=[...sel.options].filter(o=>o.value&&o.value!=='0');
        if(opts[0]) data.set(sel.name,opts[0].value);
      }
    }
  }
  if(!chip && relist){
    const act=form.querySelector('input[type="checkbox"][name="active"]');
    if(act && !act.checked){
      act.checked=true;
      act.dispatchEvent(new Event('input',{bubbles:true}));
      act.dispatchEvent(new Event('change',{bubbles:true}));
    }
    data.set('active','on');
    data.delete('deleted');
  }
  if(!chip && autoDelivery && typeof autoDelivery.text==='string' && autoDelivery.text.trim()){
    data.set('auto_delivery','on');
    data.set('secrets',autoDelivery.text);
  }
  const response=await fetch(endpoint,{method:'POST',body:data,redirect:'error',signal:AbortSignal.timeout(17000),
              headers:{'X-Requested-With':'XMLHttpRequest'}});
  if(!response.ok)throw Error('Проверьте результат в профиле перед повтором.');
  const result=await response.json();
  if(result.error || result.errors?.length){
    const rawErr=result.errors||result.error;
    const msg=Array.isArray(rawErr)?rawErr.map(x=>Array.isArray(x)?x.join(': '):typeof x==='object'?JSON.stringify(x):String(x)).join(' · '):String(rawErr);
    return {rejected:msg.slice(0,800)};
  }
  if(!result.done&&!result.success)throw Error('Результат не подтверждён. Проверьте профиль.');
  return {msg:'FunPay подтвердил сохранение. Обновляем список.'};
}
