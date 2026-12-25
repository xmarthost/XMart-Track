# Original music for "XMart Family" (30 s): gentle piano-like synth, soft beat, notification chimes.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=30.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(5)
def tt(d): return np.arange(int(d*SR))/SR
def add(sig,t0,g=1.0,pan=0.0):
    i=int(t0*SR); j=min(N,i+len(sig))
    if i>=N: return
    s=sig[:j-i]*g; L[i:j]+=s*np.sqrt((1-pan)/2)*1.414; R[i:j]+=s*np.sqrt((1+pan)/2)*1.414
def lp(x,f): return sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=SR,output='sos'),x)
def nf(n): return 440*2**((n-69)/12)
def piano(n,d=2.2,vel=1.0):
    t=tt(d); f=nf(n)
    x=sum(a*np.sin(2*np.pi*f*h*t*(1+0.0004*h))*np.exp(-t*(1.6+h*0.9)) for h,a in [(1,1),(2,.45),(3,.18),(4,.08),(5,.04)])
    att=np.minimum(1,t/0.004); return x*att*vel
BPM=84; B=60/BPM; BAR=4*B
# warm progression: first 9 s darker (Am F C G), then brighter (C G Am F -> C)
CH=[[57,60,64],[53,57,60],[48,52,55],[55,59,62],[48,52,55],[55,59,62],[57,60,64],[53,57,60],[48,52,55],[53,57,60],[55,59,62],[48,52,55]]
RT=[45,41,48,43,48,43,45,41,48,41,43,48]
nb=int(DUR/BAR)+1
for b in range(nb):
    t0=b*BAR; c=CH[b%len(CH)]; r=RT[b%len(RT)]
    if t0>=DUR: break
    # soft pad
    d=BAR+0.6; t=tt(d)
    pad=sum(np.sin(2*np.pi*nf(n)*t)+0.3*np.sin(2*np.pi*nf(n)*2.003*t) for n in c)
    pad=lp(pad,1400)*np.minimum(1,t/0.6)*np.clip((d-t)/0.6,0,1)
    add(pad,t0,0.022,-0.2); add(pad,t0+0.01,0.022,0.2)
    # bass note
    add(piano(r,BAR,1.0),t0,0.10)
    # arpeggio (8ths), lighter in the hook
    pat=[0,1,2,1,2,1,0,2]
    for k in range(8):
        tk=t0+k*B/2
        if tk>=DUR-0.3: break
        n=c[pat[k]]+12+(12 if k in (3,5) and t0>8.5 else 0)
        add(piano(n,1.6,0.8 if k%2 else 1.0),tk,0.06,-0.35 if k%2 else 0.35)
    # melody bits (from scene 2 on)
    if 3<=t0<25:
        mel=[c[2]+12,c[1]+12,c[0]+24]
        add(piano(mel[b%3],2.4),t0+B*0,0.07,0.1); add(piano(mel[(b+1)%3],2.0),t0+B*2.5,0.05,0.1)
# soft beat from 3 s to 25 s
t=3.0; beat=0
while t<25.2:
    d=0.3; tk=tt(d); f=50+70*np.exp(-tk*28)
    if beat%2==0: add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*10),t,0.28)
    if beat%2==1: add(lp(rng.standard_normal(int(0.15*SR)),3500)*np.exp(-tt(0.15)*25),t,0.08)  # brushed snare
    add(hp(rng.standard_normal(int(0.04*SR)),8000)*np.exp(-tt(0.04)*70),t+B/2,0.04,0.4)
    t+=B; beat+=1
# effects
def chime(t0,base=88,g=0.13):
    for i,n in enumerate([base,base+7]):
        d=1.2; x=(np.sin(2*np.pi*nf(n)*tt(d))+0.2*np.sin(2*np.pi*nf(n)*3*tt(d)))*np.exp(-tt(d)*5)*np.minimum(1,tt(d)/0.002)
        add(x,t0+i*0.11,g,0.2)
def tap(t0):
    d=0.05; add(hp(rng.standard_normal(int(d*SR)),3000)*np.exp(-tt(d)*120),t0,0.18)
    add(np.sin(2*np.pi*1200*tt(0.06))*np.exp(-tt(0.06)*70),t0,0.06)
def whoosh(t0,d=0.6):
    x=rng.standard_normal(int(d*SR)); tk=tt(d)
    y=lp(x,2500)*np.sin(np.pi*tk/d)**2; add(y,t0,0.10)
def tick(t0): add(hp(rng.standard_normal(int(0.012*SR)),5000)*np.exp(-tt(0.012)*300),t0,0.10,-0.3)
for k in range(6): tick(0.1+k*0.5)                 # clock ticking in the hook
whoosh(2.7,0.8); tap(3.1)
for t0 in (9.5,10.9,12.3): chime(t0, 88 if t0!=10.9 else 84)
whoosh(13.8); tap(16.15); whoosh(16.9,0.5); whoosh(20.6)
chime(23.1,91,0.16); chime(23.35,96,0.10)
for i,n in enumerate([72,76,79,84]): add(piano(n,3.0),25.3+i*0.12,0.09)
add(piano(48,4.0),25.3,0.12); add(piano(55,4.0),25.3,0.08)
mix=np.stack([L,R],1)
fade=np.ones(N); fi=int(0.5*SR); fade[:fi]=np.linspace(0,1,fi); fo=int(2.0*SR); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]; mix/=np.max(np.abs(mix))/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16))
print('ok',mix.shape[0]/SR)
