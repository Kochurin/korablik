"""Карта: суша и озёра Natural Earth, обзорные линии рек. Запускать после build_data.py."""
import json,os
from shapely.geometry import shape,LineString,box
from shapely.ops import unary_union
OUT=os.path.join(os.path.dirname(__file__),'..','public','data'); D=os.path.join(os.path.dirname(__file__),'..','data-src')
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
def dec(s):
    i=x=y=0;o=[]
    def num():
        nonlocal i; r=sh=0
        while True:
            b=ord(s[i])-63;i+=1;r|=(b&31)<<sh;sh+=5
            if b<32: return ~(r>>1) if r&1 else r>>1
    while i<len(s): x+=num();y+=num();o.append((x/1e4,y/1e4))
    return o
idx=json.load(open(OUT+'/index.json',encoding='utf-8'))['rivers']; R={k:(0,v.get('into')) for k,v in idx.items()}
L={k:dec(json.load(open(f'{OUT}/rivers/{k}.json'))) for k in idx}
def polys(g): return [] if g.is_empty else [g] if g.geom_type=='Polygon' else [x for x in getattr(g,'geoms',[]) if x.geom_type=='Polygon']
zones=[box(-20,30,180,80),box(-105,18,-70,55)]; land=[];det=[]
mouths=[L[k][-1] for k in R if not R[k][1]]
fine=unary_union([box(x-4,y-2.2,x+4,y+2.2) for x,y in mouths])
G=[shape(f['geometry']).buffer(0) for f in json.load(open(D+'/ne/50m_land.json'))['features']]
F=[shape(f['geometry']).buffer(0) for f in json.load(open(D+'/ne/10m_land.json'))['features']]
for z in zones:
    a=unary_union([g.intersection(z) for g in G if g.intersects(z)]).difference(fine)
    b=unary_union([g.intersection(z).intersection(fine) for g in F if g.intersects(z)])
    for q in polys(unary_union([a.simplify(.03),b.simplify(.004)]).buffer(.002)):
        if q.area>.004: land.append(q)
lakes=[]
allr=unary_union([LineString(p).simplify(.01).buffer(.6) for p in L.values()])
for f in json.load(open(D+'/ne/10m_lakes.json',encoding='utf-8'))['features']+json.load(open(D+'/ne/10m_lakes_europe.json',encoding='utf-8'))['features']:
    if not f['geometry']: continue
    g=shape(f['geometry']).buffer(0)
    if g.intersects(allr) or (g.area>.25 and any(g.intersects(z) for z in zones)): lakes+=[q for q in polys(g.simplify(.006)) if q.area>.0015]
E=lambda r:enc(rnd(list(r.coords)))
m=dict(land=[[E(q.exterior)]+[E(i) for i in q.interiors if i.length>.3] for q in land],lakes=[[E(q.exterior)]+[E(i) for i in q.interiors if i.length>.15] for q in lakes],
 rivers={k:enc(rnd(list(LineString(p).simplify(.02).coords))) for k,p in L.items()})
s=json.dumps(m,separators=(',',':')); open(OUT+'/map.json','w').write(s)
print('карта КБ',len(s)//1024)
