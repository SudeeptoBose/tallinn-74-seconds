import numpy as np,gzip,json
rng=np.random.default_rng(7)
a=np.load('c.npy',mmap_mode='r'); N=len(a)
p=np.array(a['p']); k=np.array(a['k']); s=np.array(a['s']); t=np.array(a['t'])
# replay clock: three passes laid end to end, in seconds
clk=np.zeros(N,'f4'); off=0; passes=[]
for q in np.unique(s):
    m=s==q; d=t[m]; lo,hi=d.min(),d.max(); clk[m]=d-lo+off; passes.append([round(float(off),2),round(float(off+hi-lo),2),int(m.sum())]); off+=hi-lo
# ground height on a 4 m grid, to know how high a point stands
gx=((p[:,0]+760)//4).astype('i4');gy=((p[:,1]+760)//4).astype('i4');G=400
cell=gx*G+gy; gm=k==2; sm=np.bincount(cell[gm],p[gm,2],G*G);ct=np.bincount(cell[gm],minlength=G*G)
from scipy.ndimage import distance_transform_edt
g=np.where(ct>0,sm/np.maximum(ct,1),0).reshape(G,G); idx=distance_transform_edt(ct.reshape(G,G)==0,return_distances=False,return_indices=True); g=g[tuple(idx)]
h=p[:,2]-g[gx,gy]
# even out density: count of points per 0.6 m cube
v=np.floor((p-p.min(0))/.6).astype('i8'); key=(v[:,0]*4096+v[:,1])*512+v[:,2]
u,inv,c=np.unique(key,return_inverse=True,return_counts=True); dens=c[inv]
w=dens.astype('f4')**-.75
w*=np.choose(np.searchsorted([1,2,5,6,9],k),[1.1,.8,.55,1.5,1.])
w*=np.where((k==6)&(h<8),1.5,1)*np.where(h>38,6,np.where(h>24,2.2,1))
r=np.hypot((p[:,0]+70)/500,(p[:,1]-160)/600); e=np.clip((1.12-r)/.42,0,1); w*=.004+e*e*(3-2*e)
full=np.argsort(rng.exponential(size=N).astype('f4')/w); order=full[:2_400_000]
# extra points for the lens: what is left of the scan around the three places the page visits
rest=full[2_400_000:]; sites=((158,612,110,1.),(-350,20,170,.8),(45,150,150,1.6)); wl=np.zeros(len(rest),'f4')
for x,y,R,b in sites: wl=np.maximum(wl,b*np.clip(1.5-np.hypot(p[rest,0]-x,p[rest,1]-y)/R,0,1))
wl*=np.where(k[rest]==6,2.,np.where(k[rest]==2,.7,1.)); ok=wl>0; rest=rest[ok]; rest=rest[np.argsort(rng.exponential(size=len(rest))/wl[ok])[:800_000]]
order=np.concatenate([order,rest])
o=np.array([-760,-760,-10],'f4'); q=1/40.  # 2.5 cm
rgb=np.array(a['c'][np.sort(order)]); 
P=np.clip(np.round((p[order]-o)/q),0,65535).astype('u4'); C=np.array(a['c'])[order].astype('f4'); I=np.array(a['i'])[order].astype('f4')
I=np.clip((I-18000)/(54000-18000),0,1)*63
Y=C@[.299,.587,.114]; C=np.clip(Y[:,None]+(C-Y[:,None])*1.3,0,255); C=255*(C/255)**.85
C6=np.round(C/255*63).astype('u1'); K=np.select([k[order]==2,k[order]==6,k[order]==5],[0,1,2],3).astype('u1'); T=np.round(clk[order]/off*4095).astype('u2'); H=np.clip(h[order]*2,0,255).astype('u1')
def spread(x):
    x=x.astype('u8')&0xffff
    for sft,mk in((16,0x0000FF0000FF),(8,0x00F00F00F00F),(4,0x0C30C30C30C3),(2,0x249249249249)): x=(x|x<<np.uint64(sft))&np.uint64(mk)
    return x
n=400_000; sizes=[]
def zz(d): d=d.astype('i4'); d=((d+32768)&65535)-32768; return ((d<<1)^(d>>31)).astype('u4')&65535
for j in range(8):
    sl=slice(j*n,(j+1)*n); A=P[sl]; m=np.argsort(spread(A[:,0])|spread(A[:,1])<<np.uint64(1)|spread(A[:,2])<<np.uint64(2)); A=A[m]; b=b''
    for ax in range(3): d=zz(np.diff(A[:,ax].astype('i4'),prepend=0)); b+=(d>>8).astype('u1').tobytes()+(d&255).astype('u1').tobytes()
    cc=C6[sl][m].astype('i2'); b+=cc[:,1].astype('u1').tobytes()+((cc[:,0]-cc[:,1])&255).astype('u1').tobytes()+((cc[:,2]-cc[:,1])&255).astype('u1').tobytes()
    b+=np.round(I[sl][m]).astype('u1').tobytes()+K[sl][m].tobytes()+H[sl][m].tobytes(); tt=zz(np.diff(T[sl][m].astype('i4'),prepend=0)); b+=(tt>>8).astype('u1').tobytes()+(tt&255).astype('u1').tobytes()
    z=gzip.compress(b,9); open(f'site/data/'+(f'town-{j}' if j<6 else f'lens-{j-6}')+'.bin','wb').write(z); sizes.append(len(z))
print(sizes,passes,off,{i:int((K==i).sum()) for i in range(4)},'raw classes',[int((k==i).sum()) for i in (2,6,5)])
def top(x,y,r):
    m=np.hypot(p[:,0]-x,p[:,1]-y)<r; i=np.flatnonzero(m)[p[m,2].argmax()]; near=np.hypot(p[:,0]-x,p[:,1]-y)<45; return [round(float(z),2) for z in p[i]],round(float(p[i,2]-np.median(p[near&gm,2])),1)
for nme,x,y,rr in(('olaf',158,616,12),('niguliste',-126,9,12),('dome',-328,134,12),('nevsky',-295,-12,20),('herman',-431,-79,10),('hall',45,149,40),('spirit',55,247,20)): print(nme,*top(x,y,rr))
