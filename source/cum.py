import numpy as np
a=np.load('c.npy',mmap_mode='r');s=np.array(a['s']);t=np.array(a['t']);c=np.zeros(76,int);off=0
for q in np.unique(s):
    d=t[s==q];d=d-d.min();c+=np.bincount(np.ceil(d+off).astype(int),minlength=76)[:76];off+=d.max()
print((np.cumsum(c)/1000).round().astype(int).tolist())
