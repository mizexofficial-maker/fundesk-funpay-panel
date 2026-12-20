"""Typed messages between the scheduler and an explicitly installed browser add-on."""
import json,time,threading,queue,secrets,re
from pathlib import Path
from market import Notice,money,stamp,cooldown

ROOT=Path(__file__).resolve().parent

class BrowserError(Notice):
    pass

class Bridge:
    def __init__(self,home):
        home.mkdir(parents=True,exist_ok=True)
        keyfile=home/'browser-link.txt'
        if not keyfile.exists():
            keyfile.write_text(secrets.token_hex(32),encoding='ascii')
        self.key=keyfile.read_text('ascii').strip()
        if not re.fullmatch('[0-9a-f]{64}',self.key):
            raise Notice('Некорректная привязка расширения.')
        config=ROOT/'BrowserAddon'/'pair.js'
        new='const DESK_LINK='+json.dumps(self.key)+';\n'
        if not config.exists() or config.read_text('utf8')!=new:
            config.write_text(new,encoding='utf8')
        self.jobs=queue.Queue()
        self.response=None
        self.last=0
        self.wake=threading.Event()
        self.ticket=None
        self.syncing=False
        self.owner=None

    def linked(self):
        return time.time()-self.last<40

    def receive(self,route,incoming):
        now=time.time()
        if self.owner and incoming.get('client')!=self.owner and self.linked():
            return {'other':True}
        self.owner=incoming.get('client')
        if not self.linked() or route=='ready':
            self.wake.set()
        self.last=now
        if route=='next':
            try:
                while True:
                    item=self.jobs.get(timeout=10)
                    waiting=self.response
                    if waiting and item['id']==waiting[0]:
                        return item
            except queue.Empty:
                return {}
        if route=='reply':
            waiting=self.response
            if waiting and incoming.get('id')==waiting[0]:
                try:waiting[1].put_nowait(incoming['result'])
                except queue.Full:pass
        return {}

    def call(self,op,**values):
        if not self.linked():
            raise BrowserError('Подключите расширение FunDesk в том браузере, где открыт FunPay.')
        number=secrets.token_hex(16)
        channel=queue.Queue(1)
        self.response=(number,channel)
        self.jobs.put(dict(id=number,op=op,**values))
        try:
            result=channel.get(timeout=20)
        except queue.Empty:
            raise BrowserError('Нет ответа браузера. Проверьте вкладку FunPay и результат операции перед повтором.')
        finally:
            self.response=None
        if result.get('error'):
            raise BrowserError(str(result['error'])[:400])
        return result

    def start(self):
        pass
    def close(self):
        self.ticket=None
        self.wake.clear()

    def sync(self,state,cat,deep=False,interactive=False):
        self.syncing=True
        try:
            return self._sync(state,cat,deep,interactive)
        finally:
            self.syncing=False

    def _sync(self,state,cat,deep,interactive):
        result=self.call('profile',uid=state['uid'],interactive=interactive)
        if result.get('guest'):
            state.update(online=False,warning='Войдите на FunPay в своём браузере. Синхронизация начнётся автоматически.')
            return state['warning']
        uid=str(result['uid'])
        if not re.fullmatch('[1-9][0-9]*',uid) or state['uid'] and uid!=state['uid']:
            raise BrowserError('В браузере другой аккаунт. Чтобы сменить профиль, отключите старый в настройках FunDesk.')
        categories=result['categories']
        if len(categories)>len(cat)*.6 and all(re.fullmatch(r'(lots|chips):\d+',k) and len(v)==3 and re.fullmatch('[0-9]+',v[2]) for k,v in categories.items()):
            cat.clear()
            cat.update(categories)
        state.update(uid=uid,name=result['name'],balance=result['balance'])
        warnings=[]
        for kind in ('sell','buy'):
            try:
                checkpoint=state['more'].get(kind)
                cursor=''
                for n in range(9 if deep else 3 if checkpoint is None else 2):
                    if n:time.sleep(.8)
                    bundle=self.call('orders',uid=uid,kind=kind,cursor=cursor,path=result['paths'][kind])
                    rows=bundle['rows']
                    known=any(kind+o['id'] in state['orders'] for o in rows)
                    for row in rows:
                        row['amount'],row['cur']=money(row.pop('price'))
                        row['date']=stamp(row['raw'])
                        row['kind']=kind
                        state['orders'][kind+row['id']]=row
                    after=bundle.get('next','')
                    if n==0 and checkpoint:
                        after=checkpoint
                    elif n==0 and checkpoint=='' and not deep and known:
                        listed={r['id'] for r in rows}
                        pending=any(o['kind']==kind and o['state']=='open' and o['id'] not in listed for o in state['orders'].values())
                        if not pending:after=''
                    if after and after==cursor:
                        raise Notice('Площадка вернула ту же страницу.')
                    state['more'][kind]=cursor=after
                    if not cursor:break
            except Notice as exc:
                warnings.append(('Продажи' if kind=='sell' else 'Покупки')+' — '+str(exc))
        try:
            result=self.call('lots',uid=uid)
            state['offers']=result['items']
            state['balances']=result.get('balances',{})
        except Notice as exc:
            warnings.append('Лоты — '+str(exc))
        state.update(last=int(time.time()),online=True,warning=' • '.join(warnings))
        return state['warning'] or 'Профиль синхронизирован'

    def raise_group(self,uid,gid,ids):
        data=self.call('lift',uid=uid,gid=gid,ids=ids)
        wait=cooldown(dict(wait=data.get('wait'),error=data.get('failed'),msg=data.get('msg')))
        msg=data.get('msg') or ''
        if data['failed'] and not wait:
            raise Notice(msg or 'FunPay отклонил поднятие.')
        return not data['failed'],wait,msg or ('Подождите' if data['failed'] else 'Предложения подняты')

    def edit(self,uid,key,oid):
        self.ticket=secrets.token_hex(16)
        result=self.call('edit',uid=uid,key=key,oid=oid,ticket=self.ticket)
        return dict(ticket=self.ticket,fields=result['fields'])

    def update(self,uid,ticket,patch,submit):
        if not self.ticket or ticket!=self.ticket:raise Notice('Заново откройте лот.')
        if submit:self.ticket=None
        result=self.call('save' if submit else 'patch',uid=uid,ticket=ticket,patch=patch)
        if result.get('rejected'):
            self.ticket=ticket
            raise Notice(result['rejected'])
        return dict(ticket=ticket,**result)

    def publish_pack(self,uid,key,title,description,price,drive_url,copies=1000,active=True,payment_msg=''):
        if not re.fullmatch(r'lots:[0-9]+',key):
            raise Notice('Для автовыдачи выберите обычный раздел лотов (lots).')
        url=str(drive_url or '').strip()
        if not url.startswith('https://'):
            raise Notice('Укажите корректную ссылку на Google Drive (https://...).')
        count=max(1,min(2000,int(copies or 1000)))
        auto_text='\n'.join([url]*count)
        clean_title=str(title)[:100]
        # Build strict English-only (no Cyrillic) summary/description/payment_msg for FunPay [en] fields.
        ver_m=re.search(r'1\.\d+(?:\.\d+)?(?:-1\.\d+(?:\.\d+)?)?',clean_title+' '+str(description))
        ver_str=ver_m.group(0) if ver_m else 'Java Edition'
        base_part=clean_title.split('|')[0]
        en_name=re.sub(r'[^A-Za-z0-9 ._+()\-]+',' ',base_part)
        en_name=re.sub(r'\s+',' ',en_name).strip(' |-')
        if len(en_name)<2:
            en_name='Pack'
        en_summary=f'Resource Pack {en_name} | Minecraft {ver_str} | Instant Delivery'[:100]
        en_summary=re.sub(r'\s+',' ',en_summary).strip()
        en_desc=(
            f'Minecraft resource pack for version {ver_str}.\n\n'
            'What you get:\n'
            '- Direct Google Drive download link.\n'
            '- Instant automatic delivery 24/7 right after payment.\n\n'
            'How to install:\n'
            '1. Download the archive from the auto-delivery link.\n'
            '2. Open your .minecraft/resourcepacks folder.\n'
            '3. Place the archive there (or extract .rar) and enable it in game settings.'
        )
        en_pay=f'Thank you for your purchase! Direct Google Drive download link:\n{url}'
        named_patch={
            'fields[summary][ru]':clean_title,
            'fields[summary][en]':en_summary,
            'fields[desc][ru]':str(description),
            'fields[desc][en]':en_desc,
            'fields[payment_msg][ru]':str(payment_msg or f'Спасибо за покупку! Ссылка на скачивание:\n{url}'),
            'fields[payment_msg][en]':en_pay,
            'price':str(price),
            'amount':str(count),
            'active':bool(active),
        }
        ticket=secrets.token_hex(16)
        self.ticket=ticket
        self.call('edit',uid=uid,key=key,oid='',ticket=ticket,namedPatch=named_patch,autoDelivery={'text':auto_text})
        candidates=[count]+[n for n in (500,250,100,50) if n<count]
        last_err=''
        for n_lines in candidates:
            cur_text='\n'.join([url]*n_lines)
            named_patch['amount']=str(n_lines)
            result=self.call('save',uid=uid,ticket=ticket,patch={},namedPatch=named_patch,autoDelivery={'text':cur_text})
            if not result.get('rejected'):
                self.ticket=None
                note=f' (лимит FunPay: {n_lines} шт.)' if n_lines!=count else ''
                return dict(ok=True,msg=(result.get('msg') or 'Лот опубликован на FunPay')+note,copies=n_lines)
            last_err=str(result['rejected'])
            if 'слишком много' not in last_err.lower() and 'secrets' not in last_err.lower():
                break
        self.ticket=None
        raise Notice(last_err or 'FunPay отклонил публикацию.')

    def relist_offer(self,uid,key,oid):
        if not re.fullmatch(r'lots:[0-9]+',str(key)) or not re.fullmatch(r'[0-9]+',str(oid)):
            raise Notice('Перевыставление доступно только для обычных лотов (lots).')
        ticket=secrets.token_hex(16)
        self.ticket=ticket
        self.call('edit',uid=uid,key=key,oid=str(oid),ticket=ticket,relist=True)
        result=self.call('save',uid=uid,ticket=ticket,patch={},relist=True)
        self.ticket=None
        if result.get('rejected'):
            raise Notice(result['rejected'])
        return dict(ok=True,msg=result.get('msg') or 'Лот перевыставлен')
