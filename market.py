import re
from datetime import datetime, timezone, timedelta
MSK=timezone(timedelta(hours=3))
class Notice(Exception):
    pass

def stamp(raw):
    s = raw.strip().lower().replace(" "," ")
    now = datetime.now(MSK)
    t = re.search(r"(\d{1,2}):(\d{2})",s)
    if not t:
        return 0
    try:
        day = now.replace(hour=int(t[1]), minute=int(t[2]), second=0, microsecond=0)
        if re.search("вчера|yesterday|вчора", s):
            day -= timedelta(days=1)
        elif not re.search("сегодня|today|сьогодні", s):
            m = re.search(r"(\d{1,2})[. /-]+([а-яёa-zіїє]+|\d{1,2})\.?(?:[ /-]+(\d{4}))?",s)
            if not m:
                return 0
            names = ["янв jan січ","фев feb лют","мар mar бер","апр apr кві","ма may тра","июн jun чер","июл jul лип","авг aug сер","сен sep вер","окт oct жов","ноя nov лис","дек dec гру"]
            month = int(m[2]) if m[2].isdigit() else next(i for i,n in enumerate(names,1) if any(m[2].startswith(x) for x in n.split()))
            day = day.replace(year=int(m[3] or now.year), month=month,day=int(m[1]))
            if not m[3] and day>now+timedelta(days=1):
                day = day.replace(year=now.year-1)
        return int(day.timestamp())
    except (ValueError,StopIteration):
        return 0

def money(raw):
    m = re.search(r"([\d.,]+)([^\d.,]+)", re.sub(r"\s+","",raw))
    if not m:
        raise Notice("Неизвестный формат суммы заказа. История сохранена.")
    cur = m[2].upper()
    return round(float(m[1].replace(",","."))*100), {"РУБ":"₽","RUB":"₽","USD":"$","EUR":"€","UAH":"₴"}.get(cur,cur)

def cooldown(data):
    try:
        wait = int(float(data.get("wait") or 0))
        if wait>0:
            return wait
    except (ValueError,TypeError):
        pass
    if not data.get("error"):
        return 0
    msg = str(data.get("msg") or data["error"]).lower()
    clock = re.search(r"(\d+):(\d\d):(\d\d)",msg)
    if clock:
        return sum(int(a)*b for a,b in zip(clock.groups(),(3600,60,1)))
    total = 0
    for n,unit in re.findall(r"(\d+)\s*(час|мин|сек|годин|хв|hour|min|sec|[чмсhms]\b)",msg):
        total += int(n)*(3600 if unit[0] in "чгh" else 60 if unit[0] in "мхm" else 1)
    if not total and re.search("подождите|please wait|зачекайте",msg):
        total = 3600 if re.search("час|hour|годин",msg) else 60 if re.search("минут|minute|хвил",msg) else 0
    return total
