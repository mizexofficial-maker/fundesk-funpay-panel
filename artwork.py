"""Public game images only, with local cache, no account headers."""
from html.parser import HTMLParser
import re,threading,time,ssl,hashlib
from urllib.parse import urljoin, urlsplit
from urllib.request import build_opener, Request, HTTPRedirectHandler
from urllib.error import HTTPError
from pathlib import Path

BASE='https://funpay.com'
BAD_COVER_MD5={'6cbdb526f5082e1e0f2005a7d39b8e13'}
GENERIC_COVER_RE=re.compile(r'funpay_poke|default|placeholder|no[-_]?image',re.I)
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def get(url,cap,query=False):
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc not in ('funpay.com','sfunpay.com') or u.query or u.fragment:
        raise ValueError()
    if not query and not re.fullmatch(r'/(?:s/file/|img/circles/)[a-zA-Z0-9/_\.\-]+\.(?:jpe?g|png|webp)',u.path,re.I):
        raise ValueError()
    with build_opener(NoRedirect()).open(Request(url,headers={'Accept-Language':'ru','Accept-Encoding':'identity'}),timeout=10) as resp:
        return resp.read(cap)

class Cover(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth=0
        self.src=''
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=='div' and (self.depth or 'cd-container' in d.get('class','').split()):
            self.depth+=1
        if self.depth and tag=='img' and not self.src:
            self.src=d.get('src') or d.get('data-src') or ''
    def handle_endtag(self,tag):
        if self.depth and tag=='div':
            self.depth-=1

def kind(b):
    if b[:3]==b'\xff\xd8\xff':return 'image/jpeg'
    if b.startswith(b'\x89PNG\r\n\x1a\n'):return 'image/png'
    if b[:4]==b'RIFF' and b[8:12]==b'WEBP':return 'image/webp'
    return None

def fetch_art(key):
    assert re.fullmatch(r'(lots|chips):\d+',key)
    page=get(BASE+'/'+key.replace(':','/')+'/',96000,True)
    c=Cover()
    c.feed(page.decode('utf8','ignore'))
    if not c.src or GENERIC_COVER_RE.search(c.src):return None
    original=urljoin(BASE,c.src)
    b=get(original,1600001)
    if kind(b) and len(b)<=1600000 and not _is_bad_cover(b):
        return b
    return None

def _is_bad_cover(b):
    return len(b)==247212 or hashlib.md5(b).hexdigest().startswith('6cbdb526f5')

class Images:
    def __init__(self,home):
        self.dir=home/'Icons'
        self.dir.mkdir(exist_ok=True,parents=True)
        self.limit=threading.BoundedSemaphore(3)
        self.lock=threading.Lock()
        self.due={}
        self.inflight=set()
        self.pause=0
    def image(self,gid,cat):
        if not re.fullmatch('[0-9]{1,8}',gid):return None
        path=self.dir/(gid+'.img')
        seed=Path(__file__).parent/'covers'/(gid+'.jpg')
        stamp=time.time()
        old=path if path.exists() else seed if seed.exists() else None
        if old:
            try:
                raw=old.read_bytes()
                if _is_bad_cover(raw):
                    if old==path:
                        try:path.unlink()
                        except OSError:pass
                    old=None
            except OSError:
                old=None
        if old and stamp-old.stat().st_mtime < 7*86400:return old.read_bytes()
        previous=old.read_bytes() if old else None
        with self.lock:
            if self.pause>stamp or self.due.get(gid,0)>stamp or gid in self.inflight:return previous
            key=next((k for k,v in list(cat.items()) if v[2]==gid),None)
            if not key:return previous
            self.inflight.add(gid)
        try:
            with self.limit:
                if self.pause>time.time():return previous
                result=fetch_art(key)
                time.sleep(.25)
            if result:
                temp=path.with_suffix('.part')
                temp.write_bytes(result)
                temp.replace(path)
                return result
        except HTTPError as e:
            if e.code in (403,429):self.pause=time.time()+600
        except (OSError,ValueError,TimeoutError):
            pass
        finally:
            with self.lock:
                self.due[gid]=time.time()+1800
                self.inflight.discard(gid)
        return previous
