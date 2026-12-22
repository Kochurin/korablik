"""Собирает public/data: index.json (длины, города, скорости), rivers/<id>.json (линии), map.json (суша и озёра)."""
import numpy as np
import json,os,io,zipfile,math,urllib.request,urllib.parse,re
from line import path,km,R,D
from shapely.geometry import LineString,Point
OUT=os.path.join(os.path.dirname(__file__),'..','public','data'); os.makedirs(OUT+'/rivers',exist_ok=True)
ARR={}
# города, которых нет в Wikidata по идентификатору GeoNames, и те, что стоят чуть дальше от русла
RU={'Köln':'Кёльн','Duisburg':'Дуйсбург','Bonn':'Бонн','Basel':'Базель','Nijmegen':'Неймеген','Ludwigshafen am Rhein':'Людвигсхафен','Leverkusen':'Леверкузен','Konstanz':'Констанц','Worms':'Вормс','Neuwied':'Нойвид','Wesel':'Везель','Galaţi':'Галац','Brăila':'Брэила','Regensburg':'Регенсбург','Ingolstadt':'Ингольштадт','Drobeta-Turnu Severin':'Дробета-Турну-Северин','Tulcea':'Тулча','Oktyabr’sk':'Октябрьск','Donskoy':'Донской','Aihui':'Хэйхэ'}
EN={'Köln':'Cologne','Galaţi':'Galați','Aihui':'Heihe','Oktyabr’sk':'Oktyabrsk'}
FORCE={'Yakutsk':20,'Tolyatti':20,'Tol’yatti':20,'Bratsk':25,'Salekhard':20,'Volgodonsk':20,'Igarka':12,'Yeniseysk':10}
DROP={'High Wycombe','Catford','Esher','Fulham','Hounslow','Bexley','Bexleyheath','Slough','Turgoyak','Verkhnyaya Tura','Kreflingen','Kenner','Metairie','Feltham'}
FIX={'Поселок Стрелка':'Стрелка','Цаган Аман':'Цаган-Аман'}
def rdp(p,tol):
    """Упрощение Дугласа — Пекера, допуск в километрах."""
    keep=[False]*len(p); keep[0]=keep[-1]=True; st=[(0,len(p)-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        c=math.cos(math.radians(p[a][1])); ax,ay=p[a]; bx,by=p[b]; dx,dy=(bx-ax)*c,by-ay; L=dx*dx+dy*dy; m=-1;mi=a
        for i in range(a+1,b):
            x,y=(p[i][0]-ax)*c,p[i][1]-ay
            t=max(0,min(1,(x*dx+y*dy)/L)) if L else 0
            d=(x-t*dx)**2+(y-t*dy)**2
            if d>m: m=d;mi=i
        if math.sqrt(m)*111.2>tol: keep[mi]=True; st+=[(a,mi),(mi,b)]
    return [q for q,k in zip(p,keep) if k]
def rnd(p):
    o=[]
    for q in p:
        q=(round(q[0]*1e4),round(q[1]*1e4))
        if not o or o[-1]!=q: o.append(q)
    return o
def enc(ip):
    s='';x=y=0
    def n(v):
        v=~(v<<1) if v<0 else v<<1; r=''
        while v>=32: r+=chr((32|(v&31))+63); v>>=5
        return r+chr(v+63)
    for a,b in ip: s+=n(a-x)+n(b-y); x,y=a,b
    return s
def cums(p):
    c=[0]
    for a,b in zip(p,p[1:]): c.append(c[-1]+km(a,b))
    return c
def nearest(p,c,q):
    P=ARR.setdefault(id(p),np.array(p)); C=np.asarray(c); k=math.cos(math.radians(q[1])); S=np.array([k,1.0])
    A=(P[:-1]-q)*S; B=(P[1:]-q)*S; V=B-A; L=(V*V).sum(1); L[L==0]=1e-18
    t=np.clip(-(A*V).sum(1)/L,0,1); X=A+V*t[:,None]; d=np.hypot(X[:,0],X[:,1]); i=int(d.argmin())
    m=P[i]+(P[i+1]-P[i])*t[i]
    return float(d[i])*111.2,float(C[i]+t[i]*(C[i+1]-C[i])),(float(m[0]),float(m[1]))
def order():
    done=[]; 
    while len(done)<len(R):
        for k,v in R.items():
            if k not in done and (v[1] is None or v[1] in done): done.append(k)
    return done
L={}; join={}
for k in order():
    raw=path(k)[0]; into=R[k][1]
    if into:
        P=L[into]; d,_,q=nearest(P,cums(P),raw[-1]); assert d<6,(k,d)
        raw.append(q); print(k,'впадает, зазор км',round(d,2))
    p=[(a/1e4,b/1e4) for a,b in rnd(rdp(raw,0.05))]; L[k]=p
    if into: join[k]=round(nearest(L[into],cums(L[into]),p[-1])[1],1)
# города
towns=[]
for l in zipfile.ZipFile(D+'/gn/cities1000.zip').read('cities1000.txt').decode().splitlines():
    f=l.split('\t')
    if f[7] in('PPLX','PPLH','PPLQ','PPLW'): continue
    towns.append((f[0],f[1],float(f[5]),float(f[4]),int(f[14] or 0),f[8],f[3]))
from shapely.prepared import prep
near={}
for k,p in L.items():
    c=cums(p); xs=[a for a,_ in p]; ys=[b for _,b in p]; lim0=dict(danube=60000,rhine=60000,mississippi=30000,thames=20000).get(k,0)
    ls=LineString(p).simplify(.002); got=[]; zone=prep(ls.buffer(.3)); x0,x1,y0,y1=min(xs)-.25,max(xs)+.25,min(ys)-.15,max(ys)+.15
    for t in towns:
        if not(x0<t[2]<x1 and y0<t[3]<y1): continue
        if not zone.intersects(Point(t[2],t[3])): continue
        d,at,_=nearest(p,c,(t[2],t[3])); pop=t[4]
        lim=FORCE[t[1]] if t[1] in FORCE else 9 if pop>400000 else 6.5 if pop>80000 else 4.5 if pop>15000 else 3.5
        if t[1] in DROP or pop<max(lim0,1500) or d>lim: continue
        got.append((at,t,d))
    near[k]=got
ids=sorted({t[0] for g in near.values() for _,t,_ in g}); names={}
cache=D+'/gn/ru.json'
if os.path.exists(cache): names=json.load(open(cache,encoding='utf-8'))
miss=[i for i in ids if i not in names]
print('спросить названий',len(miss),flush=True)
for i in range(0,len(miss),80):
    q='SELECT ?g ?l ?e WHERE{VALUES ?g{%s} ?c wdt:P1566 ?g; rdfs:label ?l. FILTER(lang(?l)="ru") OPTIONAL{?c rdfs:label ?e. FILTER(lang(?e)="en")}}'%' '.join(f'"{x}"' for x in miss[i:i+80])
    r=urllib.request.Request('https://query.wikidata.org/sparql?format=json',urllib.parse.urlencode({'query':q}).encode(),{'User-Agent':'river-routes-build/1.0'})
    for b in json.load(urllib.request.urlopen(r,timeout=55))['results']['bindings']:
        v=b['l']['value']; g=b['g']['value']
        if not names.get(g) or len(v)<len(names[g][0]): names[g]=[v,b.get('e',{}).get('value','')]
for i in miss: names.setdefault(i,None)
json.dump(names,open(cache,'w',encoding='utf-8'),ensure_ascii=False)
idx={'v':1,'rivers':{}}; total=0
for k,p in L.items():
    c=cums(p); n=R[k]; cs=[]
    for at,t,d in sorted(near[k],key=lambda x:-x[1][4]):
        nm=names.get(t[0])
        if t[1] in RU: nm=[RU[t[1]],EN.get(t[1],t[1])]
        if not nm or not re.match('^[А-ЯЁ]',nm[0]) or re.search('район|округ|поселени|волост|община|область|сельсовет|микрорайон',nm[0]): 
            if t[4]>15000: print('  без имени',k,t[1],t[4],nm)
            continue
        ru=re.sub(r'\s*\(.*\)','',nm[0]); ru=FIX.get(ru,ru); gap=4 if n[7]<700 else 8 if n[7]<2000 else 12
        if any(abs(at-x['km'])<gap or x['ru']==ru for x in cs): continue
        if at<1 or at>c[-1]-.5: at=min(max(at,0),c[-1])
        cs.append(dict(ru=ru,en=re.sub(r'\s*\(.*\)|,.*','',nm[1]) or t[1],km=round(at,1),pop=t[4],lon=round(t[2],3),lat=round(t[3],3)))
    # на длинных реках мелкие посёлки оставляем только там, где больше ничего нет
    big=sorted(cs,key=lambda x:-x['pop']); keep=[]; space=n[7]/45
    for x in big:
        if x['pop']>=50000 or all(abs(x['km']-y['km'])>space for y in keep): keep.append(x)
    cs=sorted(keep,key=lambda x:x['km'])
    xs=[a for a,_ in p]; ys=[b for _,b in p]
    r=dict(ru=n[2],en=n[3],len=round(c[-1],1),speed=n[4],into=n[1],join=join.get(k),end=n[5],endEn=n[6],ref=n[7],box=[min(xs),min(ys),max(xs),max(ys)],cities=cs)
    idx['rivers'][k]={a:b for a,b in r.items() if b is not None}
    s=json.dumps(enc(rnd(p))); total+=len(s); open(f'{OUT}/rivers/{k}.json','w').write(s)
    print(f'{k:11} точек {len(p):5} {len(s)/1024:5.0f} КБ городов {len(cs)}:',', '.join(f"{x['ru']}" for x in cs))
idx['rivers']={k:idx['rivers'][k] for k in R}
json.dump(idx,open(OUT+'/index.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('линии КБ',total//1024,'индекс КБ',os.path.getsize(OUT+'/index.json')//1024)
