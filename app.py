"""FunDesk. Local UI server and single-threaded scheduler."""
import time, secrets, os, threading, json, queue, webbrowser, sys, base64
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from bridge import ROOT, Bridge, Notice, BrowserError
from artwork import Images,kind
from packs import load_manifest_packs, inspect_zip_bytes, inspect_rar_bytes, make_autodelivery_text

HOST='127.0.0.1'
PORT=18341
ADDRESS=f'{HOST}:{PORT}'
BASE='http://'+ADDRESS
TOKEN=secrets.token_urlsafe(32)
HOME=Path(os.getenv('LOCALAPPDATA',str(Path.home()/'.local'/'share')))/'FunDesk'
JOBS=queue.Queue(24)
STOP=threading.Event()
def fresh():
    return dict(uid=None,name='',balance='',orders={},offers=[],last=0,warning='',online=False,
                timers={},events=[],more={},paused=False,interval=4,refresh=15)
def write(path,data):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    tmp.replace(path)
def read(path):
    return json.loads(path.read_text(encoding='utf8'))

class Desk:
    def __init__(self,home,bridge):
        home.mkdir(parents=True,exist_ok=True)
        self.db=home/'state.json'
        self.cache=home/'catalog.json'
        self.bridge=bridge
        self.cat=read(self.cache if self.cache.exists() else ROOT/'catalog.json')
        self.state=fresh()
        if self.db.exists():
            self.state.update(read(self.db))
        self.resume=False
        self.images=Images(home)
        self.state['online']=False
        self.next_sync=0
        self.next_action=0
        self.snapshot={}
        self.publish(False)
    def publish(self,save=True):
        if save:
            write(self.db,self.state)
        self.snapshot={'state':json.dumps(self.state,ensure_ascii=False).encode(),
                       'catalog':json.dumps(self.cat,ensure_ascii=False).encode()}
    def log(self,msg):
        self.state['events']=[[int(time.time()),msg]]+self.state['events'][:99]
    def sync(self,deep=False,interactive=False):
        s=self.state
        self.bridge.start()
        result=self.bridge.sync(s,self.cat,deep,interactive)
        self.next_sync=time.time()+s['refresh']*60
        write(self.cache,self.cat)
        self.log(result)
        return {'msg':result}
    def groups(self):
        g={}
        for row in self.state['offers']:
            k=row['key']
            if k in self.cat and k.startswith('lots:'):
                title,_,gid=self.cat[k]
                item=g.setdefault(gid,[title,set()])
                item[1].add(k.split(':')[1])
        return g
    def lift(self,gid):
        s=self.state
        title,ids=self.groups()[gid]
        timer=s['timers'].setdefault(gid,{})
        now=int(time.time())
        if timer.get('until',0)>now:
            raise Notice('Срок ожидания ещё не прошёл.')
        if time.time()<self.next_action:
            raise Notice('Подождите несколько секунд между поднятиями.')
        self.next_action=time.time()+10
        # Persist a safety stop first, so a lost response never triggers an immediate retry.
        enabled=timer.get('auto',False)
        timer.update(auto=False,status='Проверьте результат на FunPay')
        self.publish()
        try:
            ok,wait,msg=self.bridge.raise_group(s['uid'],gid,sorted(ids))
        except Exception:
            timer['status']='Проверьте FunPay перед повтором'
            self.log(title+' · Поднятие остановлено')
            raise
        now=int(time.time())
        if ok:
            timer['last']=now
        earliest=now+wait
        timer.update(auto=enabled,until=earliest,next=max(earliest, timer.get('last',0)+s['interval']*3600),
                     status=msg,estimate=not wait and ok)
        if not wait and ok:
            timer['until']=timer['next']
        self.log(title+' · '+msg)
        return {'msg':msg}
    def run(self,action,b):
        s=self.state
        if action in ('login','sync','disconnect'):
            self.resume=False
        if action in ('login','sync'):
            s['detached']=False
            return self.sync(bool(b.get('deep')),True)
        if action=='disconnect':
            self.bridge.close()
            self.state=dict(fresh(),detached=True)
            return {'msg':'Панель отключена. Вход в браузере сохранён.'}
        local_pause=(action=='settings' and b.get('paused')) or (action=='auto' and not b.get('auto'))
        if (not s['uid'] or not s['online']) and not local_pause and self.bridge.linked():
            try:
                self.sync(False,False)
            except Exception:
                pass
        if not s['uid'] or (b.get('uid') and b.get('uid')!=s['uid']) or (not s['online'] and not local_pause):
            raise Notice('Сначала синхронизируйте профиль.')
        if action=='settings':
            interval=int(b['interval'])
            refresh=int(b['refresh'])
            if interval not in (1,2,4,6,8,12,24) or refresh not in (5,15,30,60):
                raise Notice('Неверный интервал.')
            s.update(interval=interval,refresh=refresh,paused=bool(b['paused']))
            self.next_sync=time.time()+refresh*60
            for t in s['timers'].values():
                due=t.get('last',0)+interval*3600
                if t.get('estimate'):
                    t['until']=due
                t['next']=max(t.get('until',0),due)
            self.log('Расписание обновлено')
            return {'msg':'Расписание сохранено'}
        if action in ('auto','raise'):
            gid=str(b['gid'])
            groups=self.groups()
            if 'Лоты —' in s['warning'] and (action=='raise' or b.get('auto')):
                raise Notice('Сначала обновите список лотов.')
            if gid not in groups:
                raise Notice('Нет активных лотов в этой игре.')
            if action=='raise':
                return self.lift(gid)
            timer=s['timers'].setdefault(gid,{})
            timer['auto']=bool(b['auto'])
            self.log(groups[gid][0]+(' · Автоподнятие включено' if timer['auto'] else ' · Автоподнятие выключено'))
            return {'msg':'Расписание обновлено'}
        if action=='edit':
            key=b['key']
            oid=b.get('id','')
            if key not in self.cat or (oid and not any(x['id']==oid and x['key']==key for x in s['offers'])):
                raise Notice('Раздел или лот не найден.')
            return self.bridge.edit(s['uid'],key,oid)
        if action=='pack_publish':
            key=str(b.get('category') or 'lots:2539')
            if key not in self.cat:
                raise Notice('Раздел не найден в каталоге FunPay.')
            title=str(b.get('title') or '').strip()
            desc=str(b.get('description') or '').strip()
            price=b.get('price')
            url=str(b.get('drive_url') or '').strip()
            copies=int(b.get('copies') or 1000)
            active=bool(b.get('active',True))
            if not title or not url:
                raise Notice('Заполните название и ссылку на Google Drive.')
            res=self.bridge.publish_pack(s['uid'],key,title,desc,price,url,copies,active)
            self.log(f"Опубликован ресурспак: {title} ({copies} строк автовыдачи)")
            self.next_sync=time.time()+4
            return res
        if action=='relist_offer':
            key=str(b.get('key') or '')
            oid=str(b.get('id') or '')
            if not oid or not any(x['id']==oid and x['key']==key for x in s['offers']):
                raise Notice('Лот не найден в профиле.')
            res=self.bridge.relist_offer(s['uid'],key,oid)
            self.log(f'Перевыставлен лот #{oid}')
            self.next_sync=time.time()+5
            return res
        if action in ('patch','save'):
            result=self.bridge.update(s['uid'],b['ticket'],b['patch'],action=='save')
            if action=='save':
                self.log(result['msg'])
                self.next_sync=time.time()+3
            return result
        raise Notice('Неизвестная операция.')
    def tick(self):
        s=self.state
        if self.bridge.wake.is_set():
            self.bridge.wake.clear()
            if not s.get('detached') and self.bridge.linked():
                self.resume=True
        if not self.bridge.linked():
            if s['online']:
                s.update(online=False,warning='Ожидание расширения FunDesk в браузере.')
                self.publish()
            return
        if self.resume or (s['online'] and time.time()>=self.next_sync):
            new_link=self.resume and not s.get('uid')
            self.resume=False
            self.sync(interactive=new_link)
            self.publish()
        if not s['online'] or s['paused'] or 'Лоты —' in s['warning'] or time.time()<self.next_action:
            return
        for gid in self.groups():
            t=s['timers'].get(gid,{})
            if t.get('auto') and time.time()>=max(t.get('until',0),t.get('next',0)):
                self.lift(gid)
                self.publish()
                break

def worker(desk):
    try:
        while not STOP.is_set():
            out=None
            action='timer'
            try:
                try:
                    action,body,out=JOBS.get(timeout=1)
                except queue.Empty:
                    desk.tick()
                    continue
                result=desk.run(action,body)
                desk.publish()
            except Exception as exc:
                msg=str(exc) if isinstance(exc,Notice) else 'Операция остановлена. Проверьте данные и формат ответа FunPay.'
                if action in ('timer','sync','login') or (isinstance(exc,BrowserError) and action not in ('relist_offer','pack_publish')):
                    desk.state.update(online=False,warning=msg)
                desk.log(msg)
                desk.publish()
                result={'error':msg}
            if out:
                out.put(result)
    finally:
        desk.bridge.close()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*_):
        pass
    def reply(self,body,status=200,mime='application/json; charset=utf-8'):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','private, max-age=86400' if mime in ('image/jpeg','image/png','image/webp') and status==200 else 'no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com")
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError,ConnectionResetError):
            pass
    def allowed(self):
        return self.headers.get('Host')==ADDRESS and self.headers.get('Sec-Fetch-Site') in (None,'none','same-origin')
    def do_GET(self):
        if not self.allowed():
            return self.reply({},403)
        if self.path in ('/api/state','/api/catalog'):
            if self.headers.get('X-Desk')!=TOKEN:
                return self.reply({},403)
            return self.reply(self.server.desk.snapshot[self.path[5:]])
        if self.path=='/api/link' and self.headers.get('X-Desk')==TOKEN:
            b=self.server.desk.bridge
            return self.reply(dict(linked=b.linked(),syncing=b.syncing))
        if self.path=='/api/packs/manifest' and self.headers.get('X-Desk')==TOKEN:
            try:
                return self.reply({'items':load_manifest_packs()})
            except Exception as e:
                return self.reply({'error':str(e)},500)
        if self.path.startswith('/art/'):
            img=self.server.desk.images.image(self.path[5:],self.server.desk.cat)
            if img and kind(img):return self.reply(img,200,kind(img))
            return self.reply(b'',204,'image/png')
        files={'/':('index.html','text/html'),'/ui.js':('ui.js','text/javascript'),'/snow.js':('snow.js','text/javascript'),'/style.css':('style.css','text/css'),'/icons.svg':('icons.svg','image/svg+xml'),'/logo-mark.png':('logo-mark.png','image/png'),'/logo-full.png':('logo-full.png','image/png'),'/intro.mp3':('intro.mp3','audio/mpeg')}
        if self.path not in files:
            return self.reply({},404)
        file,mime=files[self.path]
        content=(ROOT/'web'/file).read_bytes()
        if file=='index.html':
            content=content.replace(b'@@TOKEN@@',TOKEN.encode())
        self.reply(content,200,mime+'; charset=utf-8')
    def do_POST(self):
        if self.path in ('/addon/next','/addon/reply','/addon/ready'):
            b=self.server.desk.bridge
            if self.headers.get('Host')!=ADDRESS or not secrets.compare_digest(self.headers.get('X-Link','').encode(),b.key.encode()):
                return self.reply({},403)
            try:
                size=int(self.headers.get('Content-Length',0))
                if not 0<size<=8000000:raise ValueError()
                body=json.loads(self.rfile.read(size))
                if not isinstance(body,dict) or not body.get('client'):raise ValueError()
                return self.reply(b.receive(self.path.split('/')[-1],body))
            except (KeyError,TypeError,ValueError):
                return self.reply({},400)
        if not self.allowed() or self.headers.get('Origin')!=BASE or self.headers.get('X-Desk')!=TOKEN or self.headers.get_content_type()!='application/json':
            return self.reply({},403)
        if self.path=='/api/packs/inspect':
            try:
                n=int(self.headers['Content-Length'])
                if not 0<n<=100000000:
                    raise ValueError('Файл слишком большой (макс. ~70 МБ).')
                data=json.loads(self.rfile.read(n))
                name=str(data.get('filename') or 'pack.zip')
                raw=base64.b64decode(data.get('content_b64') or '')
                if name.lower().endswith('.rar'):
                    rec=inspect_rar_bytes(raw,name)
                else:
                    rec=inspect_zip_bytes(raw,name)
                return self.reply({'item':rec})
            except Exception as exc:
                return self.reply({'error':'Не удалось разобрать архив: '+str(exc)},400)
        if self.path=='/api/packs/autodelivery':
            try:
                n=int(self.headers['Content-Length'])
                data=json.loads(self.rfile.read(n))
                text=make_autodelivery_text(data.get('url',''),data.get('copies',1000))
                return self.reply({'text':text,'lines':len(text.splitlines()) if text else 0})
            except Exception as exc:
                return self.reply({'error':str(exc)},400)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=1000000 or not self.path.startswith('/api/'):
                raise ValueError
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict):
                raise ValueError
        except (TypeError,ValueError):
            return self.reply({},400)
        out=queue.Queue(1)
        try:
            JOBS.put_nowait((self.path[5:],data,out))
            self.reply(out.get(timeout=240))
        except (queue.Empty,queue.Full):
            self.reply({'error':'Сервер занят. Проверьте результат перед повтором.'},503)

if __name__=='__main__':
    srv=ThreadingHTTPServer((HOST,PORT),Handler)
    srv.desk=Desk(HOME,Bridge(HOME))
    thread=threading.Thread(target=worker,args=(srv.desk,),daemon=True)
    thread.start()
    print('FunDesk  '+BASE+'   |   Stop: Ctrl+C',flush=True)
    if '--no-open' not in sys.argv:
        webbrowser.open(BASE)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        STOP.set()
        srv.server_close()
        thread.join(8)
