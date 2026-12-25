"""The engine loops: which stretch of which recording for each engine speed, on and off the throttle."""
from tracks import *
from tracks import track as moving
from scipy.signal import firwin2,fftconvolve,welch
MINI=(.6,.8)
grid=np.array([20,40,80,160,315,630,1250,2500,5000,10000,16000.])
tone={"on":[-26,-13,-4,-3,-8,-11,-14,-18,-26,-38,-55],"off":[-26,-13,-4,-3,-10,-16,-21,-27,-36,-48,-65],"idle":[-26,-12,-5,-5,-9,-14,-19,-24,-32,-44,-60],
 "von":[-22,-9,-3,-4,-8,-9,-10,-14,-22,-34,-50],"voff":[-24,-9,-3,-4,-10,-14,-17,-21,-30,-42,-58]}
def envelope(x):
    f,P=welch(x,RATE,nperseg=8192);c=np.geomspace(25,15000,60)
    v=np.array([P[(f>=q/1.5)&(f<q*1.5)].sum() for q in c]);return c,10*np.log10(v/P.sum()+1e-12)
def shaped(x,want,share=.75,most=15):
    """The loop with the balance of a car heard from behind."""
    c,v=envelope(x);t=np.interp(np.log(c),np.log(grid),want);d=(t-t.max())-(v-v.max());d=np.clip(d*share,-most,most)
    n=2047;f=np.linspace(0,RATE/2,512);h=firwin2(n,f,10**(np.interp(np.log(np.maximum(f,20)),np.log(c),d)/20),fs=RATE)
    y=np.concatenate([x[-n:],x,x[:n]]);y=fftconvolve(y,h,"same");return y[n:-n]
def idling(f,hz):
    x=stereo(f"{RAW}/{f}.ogg");t=np.arange(len(x))/48000;T=np.arange(0,t[-1],.01);return x,T,T*0+hz,t*hz
turned={}
def track(k):
    if k not in turned: turned[k]=idling('522225',25.02) if k=='p308' else moving(k)
    return turned[k]
def windows(k,hz,spread,ways=None,within=None):
    """Stretches of a track near an engine speed: rising, falling or any."""
    x,T,F,ph=track(k);ok=(np.abs(np.log(F/hz))<spread)
    if ways: d=np.gradient(uniform_filter1d(F,15),T)/F;ok&=(d>-.02) if ways=="up" else (d<.02)
    if within: ok&=np.any([(T>=a)&(T<=b) for a,b in within],0)
    e=np.flatnonzero(np.diff(np.r_[0,ok.astype(int),0]));return [(T[a],T[b-1]) for a,b in zip(e[::2],e[1::2]) if T[b-1]-T[a]>.18]
whole=lambda hz: RATE/round(RATE/hz)
def cut(k,hz,seconds,spread,ways=None,within=None,mix=(.5,.5),seed=1,run=(8,18)):
    hz=whole(hz)
    x,T,F,ph=track(k);w=windows(k,hz,spread,ways,within);per=RATE/hz
    m=x@np.array(mix);p=[level(even(m,48000,ph,a,b,hz),per) for a,b in w]
    y,c=loop(p,hz,seconds,seed,run);return y,c,sum(b-a for a,b in w)
P=dict(
 small=[("idle",28.33,2.4,None),
  ("on",43.3,1.5,[("mini",.22,"up",[(0.9,2.2)],1),("mx5",.3,None,[(0,4)],.7)]),
  ("on",66.7,1.4,[("mini",.2,"up",[(1.4,3.6)],.6),("p404",.14,None,[(9,12),(16.3,19)],.8),("mx5",.25,None,[(2.8,6)],.8)]),
  ("on",96.7,1.4,[("mini",.14,None,[(2.5,3.9),(4.2,6),(31.5,33.5)],1),("mx5",.25,"up",None,.8)]),
  ("on",130,1.3,[("mini",.13,"up",[(5,7),(33,38)],1),("mx5",.2,"up",None,.9)]),
  ("on",166.7,1.2,[("mini",.14,"up",[(6,9)],1),("mx5",.12,"up",None,.9)]),
  ("on",203.3,1.2,[("mini",.14,"up",[(6,9.1)],1),("mx5",.12,"up",None,.9)]),
  ("off",83.3,1.4,[("mini",.3,"down",[(47,51),(51.5,53.8)],1),("mx5",.3,"down",[(31,33)],.6)]),
  ("off",123.3,1.3,[("mini",.15,"down",[(44.3,51),(51.3,54)],1),("mx5",.25,"down",None,.7)]),
  ("off",173.3,1.2,[("mini",.2,"down",[(44.3,48)],1),("mx5",.13,"down",None,.8)])],
 van=[("idle",28.33,2.2,[("d190",.2,None,[(27.5,34)],1)]),
  ("on",43.3,1.6,[("d190",.25,"down",None,1)]),
  ("on",63.3,1.5,[("d190",.2,None,[(6.8,14),(15,25),(34.6,37)],1)]),
  ("on",83.3,1.4,[("d190",.12,None,[(6.6,11.5),(15,21)],1)]),
  ("on",103.3,1.3,[("d190",.17,None,[(9.8,11.6),(18.8,21.5)],1)]),
  ("off",53.3,1.5,[("d190",.25,"down",None,1)]),
  ("off",90,1.4,[("d190",.18,"down",None,1)])])
def calm(y,window=.22,share=.85):
    """A loop without swells: every band keeps its level all the way round."""
    n=len(y);Y=np.fft.rfft(y);f=np.fft.rfftfreq(n,1/RATE);edge=np.geomspace(90,14000,13);l=np.log(np.maximum(f,1));out=np.zeros(n)
    c=np.log(np.r_[edge[0]/1.5,edge,edge[-1]*1.5])
    for i in range(len(c)):
        w=np.clip(1-np.abs(l-c[i])/(c[min(i+1,len(c)-1)]-c[max(i-1,0)])*(2 if 0<i<len(c)-1 else 1),0,1)
        if i==0: w[l<c[0]]=1
        if i==len(c)-1: w[l>c[-1]]=1
        b=np.fft.irfft(Y*w,n);e=np.sqrt(uniform_filter1d(uniform_filter1d(b**2,int(RATE*window),mode="wrap"),int(RATE*window/2),mode="wrap"))+1e-9
        out+=b*(np.sqrt((b**2).mean())/e)**share
    return out
def build():
    out={}
    for car,L in P.items():
        for kind,hz,sec,parts in L:
            hz=whole(hz)
            name=f"{car}-{kind}-{round(hz*30)}"
            if parts is None:
                parts=[("p308",.15,None,None,1)]
            y=0;note=[]
            for k,spread,ways,within,g in parts:
                z,c,t=cut(k,hz,sec,spread,ways,within,MINI if k=="mini" else (.5,.5));note.append(f"{k} {t:.1f}s fit {c:.2f}");y=y+g*z
            y=shaped(y,tone[("v" if car=="van" and kind!="idle" else "")+kind]);y=calm(y)
            y*=.12/np.sqrt((y**2).mean());out[name]=(y,hz);print(name,len(y)/RATE,note,"peak %.2f"%np.abs(y).max(),flush=True)
    return out
