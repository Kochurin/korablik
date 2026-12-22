"""Русла: официальный API OpenStreetMap. Города на берегах: Wikidata (CC0)."""
import json,os,sys,urllib.request,urllib.parse,time,gzip
from concurrent.futures import ThreadPoolExecutor
from rivers import R
C=os.path.join(os.path.dirname(__file__),'..','data-src','osm')
def get(name,url,accept='application/json'):
    p=os.path.join(C,name+'.json')
    if os.path.exists(p): return json.load(open(p,encoding='utf-8'))
    for i in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'river-routes-build/1.0','Accept':accept,'Accept-Encoding':'gzip'}),timeout=50)
            b=r.read(); b=gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b
            d=json.loads(b); json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False); return d
        except Exception as e: print(name,e,flush=True); time.sleep(3)
def geo(k): d=get('r_'+k,f'https://api.openstreetmap.org/api/0.6/relation/{R[k][0]}/full.json'); print(k,d and len(d['elements']),flush=True)
def cities(k):
    d=get('r_'+k,''); q=[e for e in d['elements'] if e['type']=='relation' and e['id']==R[k][0]][0]['tags']['wikidata']
    s='SELECT ?c ?ru ?en ?xy (MAX(?p) AS ?pop) WHERE {?c wdt:P206 wd:%s; wdt:P625 ?xy; wdt:P1082 ?p. ?c rdfs:label ?ru. FILTER(lang(?ru)="ru") OPTIONAL{?c rdfs:label ?en. FILTER(lang(?en)="en")} FILTER(?p>1500) FILTER NOT EXISTS{?c wdt:P576 ?x}} GROUP BY ?c ?ru ?en ?xy'%q
    d=get('w_'+k,'https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(s)); b=d and d['results']['bindings'] or []
    print(k,q,len(b),', '.join(x['ru']['value'] for x in sorted(b,key=lambda x:-float(x['pop']['value']))[:25]),flush=True)
if __name__=='__main__':
    with ThreadPoolExecutor(3) as p: list(p.map(geo,R))
    with ThreadPoolExecutor(3) as p: list(p.map(cities,R))
