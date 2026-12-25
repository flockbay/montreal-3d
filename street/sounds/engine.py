"""Loops at fixed engine speeds, cut out of a recording whose engine speed changes: the firing of the cylinders is
followed, the recording is played back at the pace that keeps it even, and whole engine cycles are joined up."""
import numpy as np
from scipy.signal import stft,butter,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d
from look import load
import os,subprocess
RATE=32000
# Where grab.py put the recordings.
RAW=os.environ["RAW"]
def stereo(f,ss=0,t=None,rate=48000):
    a=["ffmpeg","-v","error","-ss",str(ss)]+(["-t",str(t)] if t else [])+["-i",f,"-ac","2","-ar",str(rate),"-f","f32le","-"]
    return np.frombuffer(subprocess.run(a,capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
def follow(x,rate,guide,width=.13,orders=(.5,1,1.5,2,3,4)):
    """Firing frequency over time near a line of (second, Hz) points, then its phase in firings."""
    whole,full=x,rate;x=resample_poly(x,1,rate//4000);rate=4000
    hop=int(rate*.01);n=512
    F,T,S=stft(x,rate,nperseg=n,noverlap=n-hop,nfft=n*4);L=np.log(np.abs(S)+1e-7);L-=uniform_filter1d(L,int(40/(F[1])),axis=0)
    g=np.interp(T,*zip(*guide));R=np.linspace(-width,width,81)
    score=np.zeros((len(T),81));idx=np.arange(len(T))
    for o in orders:
        for k,r in enumerate(R): score[:,k]+=L[np.clip((g*(1+r)*o/F[1]).round().astype(int),0,len(F)-1),idx]*(1 if o in(1,2) else .5)
    best=score[0].copy();back=np.zeros((len(T),81),int);kk=np.arange(81);cost=.25*(kk[:,None]-kk[None])**2
    for t in range(1,len(T)):
        c=best[None]-cost;back[t]=c.argmax(1);best=c.max(1)+score[t]
    k=best.argmax();path=[k]
    for t in range(len(T)-1,0,-1): k=back[t][k];path.append(k)
    x,rate=whole,full
    f=g*(1+R[np.array(path[::-1])]);f=uniform_filter1d(f,7)
    ts=np.arange(len(x))/rate;fs=np.interp(ts,T,f);ph=np.cumsum(fs)/rate
    # The firing itself says where in its turn the engine is.
    w=int(rate*.06);h=x*np.exp(-2j*np.pi*ph)
    for _ in range(3): h=uniform_filter1d(h.real,w)+1j*uniform_filter1d(h.imag,w)
    off=np.unwrap(np.angle(h))/(2*np.pi);off=uniform_filter1d(off,int(rate*.03))
    return T,f,ph+off
def even(x,rate,ph,a,b,hz):
    """The stretch from a to b seconds with its firings evenly apart."""
    i,j=int(a*rate),int(b*rate);p=np.maximum.accumulate(ph[i:j]+np.arange(j-i)*1e-9)
    per=RATE/hz;m=int(p[-1]-np.ceil(p[0]));q=np.ceil(p[0])+np.arange(int(m*per))/per
    s=np.interp(q,p,np.arange(i,j))
    # Band-limited reading at uneven places.
    k=np.floor(s).astype(int);fr=s-k;out=np.zeros(len(s));W=12
    for d in range(-W+1,W+1):
        u=d-fr;out+=x[np.clip(k+d,0,len(x)-1)]*np.sinc(u)*np.cos(np.pi*u/(2*W))**2
    return out
def level(x,per,win=10):
    r=np.sqrt(uniform_filter1d(x**2,int(per*win),mode="nearest"))+1e-6
    return x/r
def join(a,b,n):
    """b after a, over n samples, as loud as both on the way."""
    t=(np.arange(n)+.5)/n;u,v=np.cos(t*np.pi/2),np.sin(t*np.pi/2)
    p,q=a[-n:],b[:n];rho=max(-.3,min(1,(p*q).mean()/np.sqrt((p**2).mean()*(q**2).mean()+1e-12)))
    w=1/np.sqrt(1+2*rho*u*v)
    return np.concatenate([a[:-n],(p*u+q*v)*w,b[n:]])
def loop(pieces,hz,seconds,seed=1,run=(10,22),fade=4):
    """pieces are even() stretches. Runs of firings in a random order, each where it fits best, and back to the start."""
    per=RATE/hz;rng=np.random.default_rng(seed);want=int(round(seconds*hz/4))*4
    at=lambda k:int(round(k*per));pool=[p for p in pieces if len(p)>at(run[0]+2*fade+4)]
    def corr(a,b): return (a*b).sum()/np.sqrt((a**2).sum()*(b**2).sum()+1e-12)
    n=at(fade)
    p=max(pool,key=len);m=int(len(p)/per)
    if m>=want+2*fade+4:   # long enough in one go
        best=max(range(0,m-want-fade,1),key=lambda s:corr(p[at(s):at(s)+n],p[at(s+want):at(s+want)+n]))
        head=p[at(best):at(best)+n];body=p[at(best)+n:at(best)+at(want)];tail=p[at(best)+at(want):at(best)+at(want)+n]
        return np.concatenate([join(tail,head,n),body])[:at(want)],corr(tail,head)
    out=None;have=0;worst=1;used=[]
    first=None
    while True:
        L=min(rng.integers(*run),want-have) if out is not None else rng.integers(*run)
        L=int(max(L,fade))
        c=[]
        for pi,p in enumerate(pool):
            m=int(len(p)/per)
            for s in range(0,m-L-fade):
                r=corr(out[-n:],p[at(s):at(s)+n]) if out is not None else rng.random()*.1
                if have+L>=want: r+=corr(p[at(s+L):at(s+L)+n],first)
                r-=.35*sum(1 for u in used[-3:] if u[0]==pi and abs(u[1]-s)<4)
                c.append((r+rng.random()*.03,pi,s))
        r,pi,s=max(c);used.append((pi,s));q=pool[pi][at(s):at(s)+at(L)+n]
        if out is None: out=q;first=q[:n].copy()
        else: worst=min(worst,corr(out[-n:],q[:n]));out=join(out,q,n)
        have+=L
        if have>=want: break
    N=at(want);tail=out[N:N+n];worst=min(worst,corr(tail,out[:n]));o=out[:N].copy();o[:n]=join(tail,out[:n],n)[:n]
    return o,worst
