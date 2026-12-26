import numpy as np,datetime as D
a=np.concatenate([np.load(f'c_{t}.npy') for t in ('588541','588542','589541','589542')]);np.save('c.npy',a);print(len(a))
for s in np.unique(a['s']):
    b=a[a['s']==s];t=b['t'];i0,i1=t.argmin(),t.argmax()
    f=lambda v:(D.datetime(1980,1,6)+D.timedelta(seconds=v+1e9-18)).isoformat()
    print(s,len(b),f(t.min()),round(t.max()-t.min(),1),b['p'][i0],b['p'][i1],b['p'][:,0].min(),b['p'][:,0].max())
for n,x,y in (('olaf',158,616),('nevsky',-411,-135),('dome',-329,135),('nikolai',-126,9),('hall',-295,-12),('herman',-432,-79),('spirit',-172,252)):
    d=np.hypot(a['p'][:,0]-x,a['p'][:,1]-y);b=a[d<40];g=b[b['k']==2]['p'][:,2]
    print(n,'top',b['p'][:,2].max(),'ground',np.percentile(g,[5,50,95]),'xy',b['p'][b['p'][:,2].argmax()],'pts>30m up',(b['p'][:,2]>np.median(g)+30).sum())
