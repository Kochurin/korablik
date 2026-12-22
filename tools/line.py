"""Русло одной непрерывной линией от истока к устью из линий OpenStreetMap."""
import json,os,heapq,math
from collections import defaultdict
from rivers import R
D=os.path.join(os.path.dirname(__file__),'..','data-src')
rad=math.pi/180
def km(a,b):
    h=math.sin((b[1]-a[1])*rad/2)**2+math.cos(a[1]*rad)*math.cos(b[1]*rad)*math.sin((b[0]-a[0])*rad/2)**2
    return 2*6371.0088*math.asin(min(1,math.sqrt(h)))
SKIP={'tributary','spring','source','mouth'}
def load(k):
    d=json.load(open(f'{D}/osm/r_{k}.json',encoding='utf-8'))['elements']
    N={e['id']:(e['lon'],e['lat']) for e in d if e['type']=='node'}
    rel=[e for e in d if e['type']=='relation' and e['id']==R[k][0]][0]
    role={m['ref']:m['role'] for m in rel['members'] if m['type']=='way'}
    W=[(e,role.get(e['id'],'')) for e in d if e['type']=='way' and e['id'] in role]
    return N,[w for w in W if w[1] not in SKIP and w[0].get('tags',{}).get('waterway') not in ('riverbank','dam','weir')]
def trace(k):
    N,W=load(k); G=defaultdict(dict); ends=set()
    for e,role in W:
        ns=[n for n in e['nodes'] if n in N]
        L=sum(km(N[a],N[b]) for a,b in zip(ns,ns[1:]))
        side=1 if role in('','main_stream') else 1.6      # боковые рукава проигрывают основному руслу
        # сжимаем линию до промежуточных узлов: перекрёстки могут быть в любом узле
        for a,b in zip(ns,ns[1:]):
            w=km(N[a],N[b])
            G[a][b]=min(G[a].get(b,1e9),w*side); G[b].setdefault(a,w*20)  # против течения почти никогда
        ends|={ns[0],ns[-1]}
    # разрывы (озёра, водохранилища, плотины): соединяем близкие концы линий с большим весом
    comp={}
    for s in G:
        if s in comp: continue
        st=[s]; comp[s]=s
        while st:
            u=st.pop()
            for v in G[u]:
                if v not in comp: comp[v]=s; st.append(v)
    E=[n for n in ends if n in comp]; gaps=[]
    if len(set(comp.values()))>1:
        for i,a in enumerate(E):
            c=sorted((km(N[a],N[b]),b) for b in E if comp[b]!=comp[a] and abs(N[a][1]-N[b][1])<1)[:3]
            for w,b in c:
                if w<60: G[a][b]=min(G[a].get(b,1e9),w*3+1); gaps.append((a,b))
    gapset=set(gaps)
    def dij(s):
        dist={s:0}; prev={}; h=[(0,s)]
        while h:
            d,u=heapq.heappop(h)
            if d>dist[u]: continue
            for v,w in G[u].items():
                if d+w<dist.get(v,1e18): dist[v]=d+w; prev[v]=u; heapq.heappush(h,(d+w,v))
        return dist,prev
    # исток: начало линии, от которого путь по течению самый длинный
    into=set(b for a in G for b,w in G[a].items() if w<15*km(N[a],N[b])+1e-9)
    down=lambda a:[b for b,w in G[a].items() if (a,b) in gapset or w<=1.7*km(N[a],N[b])+1e-9]
    outdeg={a:len(down(a)) for a in G}
    indeg=defaultdict(int)
    for a in G:
        for b in down(a): indeg[b]+=1
    src=[n for n in ends if n in G and indeg[n]==0 and outdeg[n]>0]; snk=[n for n in ends if n in G and outdeg[n]==0]
    return N,G,gapset,dij,src,snk,len(set(comp.values())),down
def path(k,force_src=None,force_snk=None):
    N,G,gaps,dij,src,snk,nc,down=trace(k)
    near=lambda p,S:min(S,key=lambda n:km(N[n],p))
    S=[near(force_src,list(G))] if force_src else src
    best=None
    for s in S[:60]:
        # только по течению
        dist={s:0};prev={};h=[(0,s)]
        while h:
            d,u=heapq.heappop(h)
            if d>dist[u]: continue
            for v in down(u):
                w=G[u][v]
                if d+w<dist.get(v,1e18): dist[v]=d+w;prev[v]=u;heapq.heappush(h,(d+w,v))
        T=[near(force_snk,list(dist))] if force_snk else [t for t in snk if t in dist]
        for t in T:
            if best is None or dist[t]>best[0]: best=(dist[t],s,t,prev)
    _,s,t,prev=best; p=[t]
    while p[-1]!=s: p.append(prev[p[-1]])
    p.reverse()
    g=[round(km(N[a],N[b]),2) for a,b in zip(p,p[1:]) if (a,b) in gaps]
    pts=[N[n] for n in p]
    return pts,g,len(src),len(snk),nc
if __name__=='__main__':
    import sys
    for k in sys.argv[1:] or R:
        try:
            pts,g,a,b,nc=path(k); L=sum(map(km,pts,pts[1:]))
            print(f'{k:12}{L:7.0f} из {R[k][7]:5} {L/R[k][7]:.2f}  кусков {nc} истоков {a} устьев {b} разрывы {g} {tuple(round(x,3) for x in pts[0])} -> {tuple(round(x,3) for x in pts[-1])}',flush=True)
        except Exception as e: print(k,'ошибка',repr(e),flush=True)
