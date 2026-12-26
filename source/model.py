import numpy as np,json,struct
from scipy.ndimage import distance_transform_edt,median_filter
a=np.load('c.npy',mmap_mode='r');p=np.array(a['p']);k=np.array(a['k']);C=np.array(a['c']);S=1.2
inside=((p[:,0]+70)/470)**2+((p[:,1]-160)/600)**2<1.03; 
# full-colour cloud, 3 million points, for Blender or CloudCompare
rng=np.random.default_rng(1);i=np.flatnonzero(inside&((k!=2)|(rng.random(len(k))<.45)));i=np.sort(rng.choice(i,3_000_000,replace=False))
v=np.empty(len(i),dtype=[('x','<f4'),('y','<f4'),('z','<f4'),('red','u1'),('green','u1'),('blue','u1')])
for j,n in enumerate('xyz'): v[n]=p[i,j]
for j,n in enumerate(('red','green','blue')): v[n]=C[i,j]
with open('model/tallinn-old-town-points.ply','wb') as f:
    f.write(('ply\nformat binary_little_endian 1.0\ncomment Laser data 14.04.2023, Republic of Estonia Land and Spatial Development Board\nelement vertex %d\n'%len(i)+''.join(f'property float {n}\n' for n in 'xyz')+''.join(f'property uchar {n}\n' for n in('red','green','blue'))+'end_header\n').encode());f.write(v.tobytes())
# surface: highest solid return per cell (trees left out, they turn to spikes)
m=inside&(k!=5);P=p[m];Q=C[m];W,H=int(940/S)+2,int(1200/S)+2
ix=((P[:,0]+540)/S).astype(int).clip(0,W-1);iy=((P[:,1]+440)/S).astype(int).clip(0,H-1);o=np.argsort(P[:,2],kind='stable')
z=np.full((H,W),np.nan,'f4');c=np.zeros((H,W,3),'u1');z[iy[o],ix[o]]=P[o,2];c[iy[o],ix[o]]=Q[o]
bad=np.isnan(z);d,idx=distance_transform_edt(bad,return_indices=True);z=z[tuple(idx)];c=c[tuple(idx)]
med=median_filter(z,3);low=z<60;z=np.where(low&(np.abs(z-med)>1.5),med,z)
yy,xx=np.mgrid[0:H,0:W];X=xx*S-540;Y=yy*S-440;ok=(((X+70)/470)**2+((Y-160)/600)**2<1)&(d<9)
q=ok[:-1,:-1]&ok[1:,:-1]&ok[:-1,1:]&ok[1:,1:];A=(yy*W+xx)[:-1,:-1][q];use=np.zeros(W*H,bool)
flip=np.abs(z[:-1,:-1]-z[1:,1:])[q]<np.abs(z[1:,:-1]-z[:-1,1:])[q]
T=np.where(flip[:,None],np.stack([A,A+1,A+W+1,A,A+W+1,A+W],1),np.stack([A,A+1,A+W,A+1,A+W+1,A+W],1)).reshape(-1)
use[T]=1;re=np.cumsum(use)-1;T=re[T].astype('<u4');pos=np.stack([X,z-15,-Y],-1).reshape(-1,3)[use].astype('<f4')
lin=np.where((c/255.)<=.04045,c/255./12.92,((c/255.+.055)/1.055)**2.4);col=np.concatenate([np.round(lin*255),np.full((H,W,1),255)],-1).reshape(-1,4)[use].astype('u1')
B=pos.tobytes()+col.tobytes()+T.tobytes();n=len(pos)
J={"asset":{"version":"2.0","copyright":"Laser data 14.04.2023, Republic of Estonia Land and Spatial Development Board"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0,"name":"Tallinn Old Town"}],"materials":[{"pbrMetallicRoughness":{"metallicFactor":0,"roughnessFactor":.95},"doubleSided":True}],"meshes":[{"primitives":[{"attributes":{"POSITION":0,"COLOR_0":1},"indices":2,"material":0}]}],"buffers":[{"byteLength":len(B)}],"bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":n*12,"target":34962},{"buffer":0,"byteOffset":n*12,"byteLength":n*4,"target":34962},{"buffer":0,"byteOffset":n*16,"byteLength":len(T)*4,"target":34963}],"accessors":[{"bufferView":0,"componentType":5126,"count":n,"type":"VEC3","min":pos.min(0).tolist(),"max":pos.max(0).tolist()},{"bufferView":1,"componentType":5121,"normalized":True,"count":n,"type":"VEC4"},{"bufferView":2,"componentType":5125,"count":len(T),"type":"SCALAR"}]}
j=json.dumps(J).encode();j+=b' '*(-len(j)%4)
open('model/tallinn-old-town.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(B))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(B),0x004E4942)+B);print(n,len(T)//3)
