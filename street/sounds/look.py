"""look.py out.png maxHz file[@start+dur] ... : spectrograms under each other"""
import sys,subprocess,numpy as np,matplotlib;matplotlib.use("Agg");import matplotlib.pyplot as plt
from scipy.signal import spectrogram
def load(f,rate=48000,ss=0,t=None):
    a=["ffmpeg","-v","error","-ss",str(ss)]+(["-t",str(t)] if t else [])+["-i",f,"-ac","1","-ar",str(rate),"-f","f32le","-"]
    return np.frombuffer(subprocess.run(a,capture_output=True).stdout,np.float32)
if __name__=="__main__":
    out,top,files=sys.argv[1],float(sys.argv[2]),sys.argv[3:]
    fig,ax=plt.subplots(len(files),1,figsize=(15,3.1*len(files)),squeeze=False)
    for a,f in zip(ax[:,0],files):
        f,_,w=f.partition("@");ss,_,t=(w or "0").partition("+")
        rate=int(min(48000,max(top*2.5,4000)));x=load(f,rate,float(ss),t or None);n=int(2**np.ceil(np.log2(rate*0.09)))
        F,T,S=spectrogram(x,rate,nperseg=n,noverlap=max(n//2,n-max(1,len(x)//1100)) if len(x)<n*550 else n//2);d=10*np.log10(S+1e-13);hi=np.percentile(d,99.7)
        k=F<=top;d=d[k];r=max(1,d.shape[1]//1100);d=d[:,:d.shape[1]//r*r].reshape(len(d),-1,r).max(2)
        a.imshow(d,origin="lower",aspect="auto",vmin=hi-65,vmax=hi,cmap="magma",extent=(float(ss),float(ss)+len(x)/rate,0,top),interpolation="bilinear")
        a.set_title(f"{f.split('/')[-1]}  peak {np.abs(x).max():.2f} rms {20*np.log10(np.sqrt(np.mean(x**2))+1e-9):.1f} dB",fontsize=9)
    plt.tight_layout();plt.savefig(out,dpi=70)
