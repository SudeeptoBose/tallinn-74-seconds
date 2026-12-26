import laspy,numpy as np,sys
t=sys.argv[1]; o=[]
with laspy.open(f'raw/{t}_2023.laz') as f:
    for p in f.chunk_iterator(3_000_000):
        x=np.asarray(p.x)-542250;y=np.asarray(p.y)-6588900;c=np.asarray(p.classification)
        m=(((x+60)/660)**2+((y-150)/760)**2<1)&(y<749)&(c!=7)&(c!=18)
        a=np.empty(m.sum(),dtype=[('p','f4',3),('c','u1',3),('k','u1'),('i','u2'),('t','f8'),('s','u2'),('r','u1'),('n','u1')])
        a['p'][:,0]=x[m];a['p'][:,1]=y[m];a['p'][:,2]=np.asarray(p.z)[m]
        for j,n in enumerate(('red','green','blue')): a['c'][:,j]=np.asarray(p[n])[m]>>8
        a['k']=c[m];a['i']=np.asarray(p.intensity)[m];a['t']=np.asarray(p.gps_time)[m];a['s']=np.asarray(p.point_source_id)[m];a['r']=np.asarray(p.return_number)[m];a['n']=np.asarray(p.number_of_returns)[m]
        o.append(a)
np.save(f'c_{t}.npy',np.concatenate(o))
