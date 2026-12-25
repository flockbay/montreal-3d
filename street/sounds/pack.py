"""Cuts, shapes and packs every sound into one sheet: street/public/sounds/street.{webm,m4a} and its map in soundSheet.ts"""
import sys,json,hashlib,subprocess,os,pickle
from engines import *
from scipy.signal import butter,sosfiltfilt
import soundfile as sf
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..");GAP=.06;WRAP=.09
def mono(f,a,t): return stereo(f"{RAW}/{f}.ogg",a,t,RATE).mean(1)
def high(x,hz): return sosfiltfilt(butter(2,hz,"highpass",fs=RATE,output="sos"),x)
def low(x,hz): return sosfiltfilt(butter(2,hz,"lowpass",fs=RATE,output="sos"),x)
def noise_loop(x,seconds,fade=.35):
    n,m=int(seconds*RATE),int(fade*RATE);assert len(x)>=n+m,(len(x),n+m)
    return np.concatenate([join(x[n:n+m],x[:m],m),x[m:n]])
def tonal_loop(x,seconds,fade=.06):
    """A steady tone: the end is laid where it agrees best with the beginning."""
    m=int(fade*RATE);n0=int(seconds*RATE);best=max(range(n0-int(.03*RATE),min(len(x)-m,n0+int(.03*RATE))),key=lambda n:(x[n:n+m]*x[:m]).sum()/np.sqrt((x[n:n+m]**2).sum()+1e-9))
    return np.concatenate([join(x[best:best+m],x[:m],m),x[m:best]])
def rms(x,to): return x*to/np.sqrt((x**2).mean())
def shot(x,peak=.7,out=.08,start=.0015):
    """Begins at its first beat and dies away to nothing."""
    x=x.copy();x-=x.mean();a=np.abs(x);i=max(0,np.argmax(a>a.max()*.06)-int(start*RATE));x=x[i:];n=int(start*RATE);x[:n]*=np.linspace(0,1,n);m=int(out*RATE);x[-m:]*=np.cos(np.linspace(0,np.pi/2,m))**2
    return x*peak/np.abs(x).max()
road=[-30,-16,-9,-7,-6,-5,-5,-10,-19,-29,-42]
loops={};shots={}
for k,(y,hz) in build().items(): loops[k]=(y,round(hz*30))
L=lambda k,y,to=.12: loops.__setitem__(k,(np.tanh(rms(y,to)/.9)*.9,0))
L("road",calm(noise_loop(shaped(high(mono("50911",22,8),35),road,.9,24),4.2)))
L("loose",calm(noise_loop(high(mono("251662",3,8),60),3.1),share=.4))
L("snow",calm(noise_loop(shaped(high(mono("71099",5.7,4.6),50),[-30,-20,-12,-9,-8,-6,-7,-11,-17,-25,-36],.8,20),3.1),share=.5))
L("wind",calm(noise_loop(low(high(mono("361487",.8,8),45),1500),4.1),share=.5))
L("squeal",calm(noise_loop(high(mono("71739",4.6,4),350),2.3,.25),share=.5))
L("birds",noise_loop(high(mono("512108",74,12),90),9.5,1),.09)
L("hush",noise_loop(high(mono("171047",28,9),45),6.5,1),.09)
for k,f,a,t,s in [("horn-a","505322",2.45,.65,.36),("horn-b","545015",5.03,.4,.29),("horn-c","558842",.45,.44,.33)]:
    L(k,tonal_loop(high(mono(f,a,t),180),s),.16)
S=lambda k,y,**o: shots.__setitem__(k,shot(y,**o))
S("start-small",mono("555319",.46,2.1),out=.6);S("start-van",high(mono("842194",1.8,2.1),30),out=.6)
S("shift-1",high(mono("697835",2.815,.3),60));S("shift-2",high(mono("697835",10.48,.3),60))
S("tap",high(mono("332056",0,.28),70)+.0);S("knock",mono("592388",1.55,.45),out=.2)
door=mono("433585",.16,.5)
S("crash",mono("237375",.41,1.05),out=.4);S("thud",low(door[int(.115*RATE):],900),out=.15)
S("glass",high(mono("877216",10.15,.85),300),out=.25);S("bin",mono("450810",35.3,1.15),out=.3);S("plastic",mono("151468",3.8,.3),out=.1)
S("post",mono("711881",.06,.95),out=.4);S("pole",mono("57918",0,.3),out=.12)
S("kerb",high(mono("591079",32.375,.55),30),out=.2)
S("door-close",door,out=.15);S("door-open",mono("433585",1.95,.32),out=.1)
S("bell",high(mono("431320",0,1.3),900),out=.5)
for i,a in enumerate([.02,1.03,2.2,3.45]): S(f"step-{i+1}",mono("813622",a,.2),out=.06)
for i,a in enumerate([1.02,2.77,5.5,9.36]): S(f"snowstep-{i+1}",high(mono("613849",a,.36),70),out=.1)
S("chirp-1",high(mono("512108",6.9,.6),2400),out=.3);S("chirp-2",high(mono("512108",12,.6),2400),out=.3)
# The two notes of a crossing signal, the one tone here that comes from an electric speaker anyway.
t=np.arange(int(.42*RATE))/RATE;note=lambda f,a,b:np.where((t>=a)&(t<b),np.sin(2*np.pi*f*(t-a))*np.clip((t-a)/.012,0,1)*np.clip((b-t)/.05,0,1),0)
S("cuckoo",note(1100,0,.15)+note(880,.2,.4)+.12*note(2200,0,.15)+.12*note(1760,.2,.4),out=.03)
S("crack",high(mono("109359",.97,.8),45),out=.3);S("rustle",high(mono("106113",0,1.15),120),out=.35)
MARK=.1
sheet=[np.zeros(int(MARK*RATE)),np.hanning(33)*.9,np.zeros(int(.15*RATE))];at=sum(map(len,sheet));places={}
def add(*p):
    global at
    for q in p: sheet.append(q);at+=len(q)
for k,(y,turns) in loops.items():
    n=int(WRAP*RATE);z=np.concatenate([np.tile(y,1+n//len(y))[-n:],y,np.tile(y,1+n//len(y))[:n]]);f=int(.004*RATE);z[:f]*=np.linspace(0,1,f);z[-f:]*=np.linspace(1,0,f)
    places[k]=[round((at+n)/RATE,6),round(len(y)/RATE,6)]+([turns] if turns else []);add(z,np.zeros(int(.01*RATE)))
for k,y in shots.items():
    add(np.zeros(int(GAP*RATE)));places[k]=[round(at/RATE,6),round(len(y)/RATE,6)];add(y)
add(np.zeros(int(.2*RATE)))
x=np.concatenate(sheet);print("seconds",len(x)/RATE,"peak",np.abs(x).max(),"over",{k:round(float(np.abs(v[0]).max()),2) for k,v in loops.items() if np.abs(v[0]).max()>.95})
x=np.clip(x,-.98,.98);sf.write(RAW+"/sheet.wav",x,RATE,subtype="PCM_24");os.makedirs(OUT+"/public/sounds",exist_ok=True)
ff=lambda *a: subprocess.run(["ffmpeg","-v","error","-y","-i",RAW+"/sheet.wav","-map_metadata","-1","-fflags","+bitexact",*a],check=True)
ff("-ar","48000","-c:a","libopus","-b:a","44k","-vbr","on","-application","audio",OUT+"/public/sounds/street.webm")
ff("-c:a","aac_at","-b:a","56k","-movflags","+faststart",OUT+"/public/sounds/street.m4a")
h=hashlib.sha1(open(RAW+"/sheet.wav","rb").read()).hexdigest()[:8]
rows="".join(f'  {json.dumps(k)}: {json.dumps(v)},\n' for k,v in places.items())
open(OUT+"/app/villeray/driving/soundSheet.ts","w").write(f'''/**
 * Where each sound lies on the sheet /sounds/street: its second, how long it lasts and, for an engine,
 * its turns per minute. Loops have some of their other end on both sides. A mark near the start tells
 * how far a decoder moved everything.
 */
export const sheet = {{
  edition: "{h}",
  mark: {MARK+16/RATE:.6f},
  places: {{
{rows}  }},
}} as const;
''')
for f in("webm","m4a"): print(f,os.path.getsize(OUT+f"/public/sounds/street.{f}")//1000,"kB")
