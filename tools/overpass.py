"""Запрос к Overpass с кешем в data-src/osm и запасными зеркалами."""
import json,urllib.request,urllib.parse,time,os,sys
M=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter']
C=os.path.join(os.path.dirname(__file__),'..','data-src','osm')
def ask(name,q,check=lambda d:d['elements']):
    p=os.path.join(C,name+'.json')
    if os.path.exists(p): return json.load(open(p,encoding='utf-8'))
    for i in range(9):
        u=M[i%3]
        try:
            r=urllib.request.Request(u,urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'river-routes-build/1.0'})
            d=json.load(urllib.request.urlopen(r,timeout=300))
            if 'remark' in d: raise Exception(d['remark'])
            if not check(d): raise Exception('пусто')
            json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False); return d
        except Exception as e: print(name,u,e,file=sys.stderr); time.sleep(4)
    raise SystemExit('Overpass не ответил: '+name)
