# Music + sound effects for Video 1 (AI Dash Cam), 32.0 s, 48 kHz stereo. Self-generated, no samples.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=32.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(7)
def add(sig,t0,g=1.0,pan=0.0):
    i=int(t0*SR); j=min(N,i+len(sig))
    if i>=N or j<=0: return
    s=sig[:j-i]*g; L[i:j]+=s*np.sqrt((1-pan)/2)*1.414; R[i:j]+=s*np.sqrt((1+pan)/2)*1.414
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def tt(d): return np.arange(int(d*SR))/SR
def env(d,a=0.005,r=None,k=None):
    t=tt(d); e=np.minimum(1,t/a) if a>0 else np.ones_like(t)
    if k: e*=np.exp(-t*k)
    if r: e*=np.clip((d-t)/r,0,1)
    return e
def saw(f,d): t=tt(d); return 2*((t*f)%1)-1
def note(n): return 440*2**((n-69)/12)
# ---- 0-3 s: tense low synth (drone + heartbeat + rising filter) ----
d=3.2; t=tt(d)
dr=sum(saw(note(n)*(1+dt),d) for n in (33,40,45) for dt in (-0.003,0.003))
dr=sosfilt(butter(2,300,'low',fs=SR,output='sos'),dr)  # dark
dr*=np.minimum(1,t/0.5)*np.clip((d-t)/0.3,0,1)*(0.6+0.4*np.sin(2*np.pi*0.8*t)**2)
add(dr,0,0.22)
for k,t0 in enumerate(np.arange(0.2,2.9,0.75)):
    for o,gg in ((0,0.6),(0.17,0.4)):
        dd=0.3; tk=tt(dd); f=40+60*np.exp(-tk*25)
        add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*10),t0+o,gg)
x=rng.standard_normal(int(2.8*SR)); tk=tt(2.8)
add(bp(x,800,4000)*(tk/2.8)**3,0.2,0.12)   # noise riser into the drop
# alarm beeps under the hook
for t0 in (1.2,1.6,2.0,2.4):
    dd=0.12; add(np.sign(np.sin(2*np.pi*988*tt(dd)))*env(dd,0.002,0.03),t0,0.03,0.3)
# ---- 3-32 s: upbeat 120 BPM ----
BPM=120; B=60/BPM; T0=3.0
CH=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]; ROOT=[45,41,48,43]
def bar(t): return int((t-T0)/(4*B))
for b in range(15):
    t0=T0+b*4*B; d=4*B+0.3
    if t0>=DUR: break
    sig=sum(saw(note(n+12)*(1+dt),d) for n in CH[b%4] for dt in (-0.0025,0.0025))
    sig=lp(sig,1700)*env(d,0.25,0.4); add(sig,t0,0.03,-0.3); add(sig,t0+0.012,0.03,0.3)
k=0; t=T0
while t<31.0:
    c=CH[bar(t)%4]; n=c[k%3]+24 if (k//3)%2==0 else c[(k+1)%3]+12
    d=0.22; x=(np.sin(2*np.pi*note(n)*tt(d))+0.3*np.sin(4*np.pi*note(n)*tt(d)))*env(d,0.002,k=18)
    add(x,t,0.045,0.4 if k%2 else -0.4); k+=1; t+=B/4
t=T0
while t<31.0:
    r=ROOT[bar(t)%4]; d=B/2*0.9
    add(lp(saw(note(r),d)+0.5*np.sin(2*np.pi*note(r-12)*tt(d)),700)*env(d,0.005,0.05),t,0.2); t+=B/2
t=T0; beat=0
while t<31.0:
    dd=0.35; tk=tt(dd); f=45+90*np.exp(-tk*30); add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9),t,0.5)
    if beat%2==1:
        dd=0.2; add(bp(rng.standard_normal(int(dd*SR)),900,5000)*env(dd,0.001,k=22),t,0.3)
    dd=0.05; add(hp(rng.standard_normal(int(dd*SR)),7000)*env(dd,0.001,k=60),t+B/2,0.1,0.5)
    t+=B; beat+=1
# ---- effects ----
def whoosh(t0,d=0.6):
    x=rng.standard_normal(int(d*SR)); tk=tt(d); y=np.zeros_like(x)
    for a in range(8):
        seg=slice(int(a*len(x)/8),int((a+1)*len(x)/8)); fc=400+a*600; y[seg]=bp(x,fc*0.6,fc*1.4)[seg]
    add(y*np.sin(np.pi*tk/d)**2,t0,0.22)
def ding(t0,g=0.18,up=0):
    for f,dt in ((1318.5*2**(up/12),0),(1760*2**(up/12),0.09)):
        d=0.6; add((np.sin(2*np.pi*f*tt(d))+0.25*np.sin(4*np.pi*f*tt(d)))*env(d,0.002,k=7),t0+dt,g)
def pop(t0,f=880):
    d=0.12; add(np.sin(2*np.pi*f*tt(d)*(1+tt(d)*3))*env(d,0.001,k=30),t0,0.12)
def click(t0):
    d=0.04; add(hp(rng.standard_normal(int(d*SR)),2500)*env(d,0.0005,k=120),t0,0.3)
def impact(t0):
    d=1.8; tk=tt(d); f=40+120*np.exp(-tk*12); add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*2.5),t0,0.6)
    for n in (69,72,76,81): add(np.sin(2*np.pi*note(n+12)*tt(d))*env(d,0.003,k=2.5),t0,0.05)
for t0 in (2.6,7.6,15.6,22.6,26.6): whoosh(t0)
ding(4.0,0.22); pop(4.45,700); ding(5.9,0.14,2)
for i in range(8): ding(8.4+i*0.72,0.15,[0,2,4,5,7,9,11,12][i])
pop(14.4,900); click(16.4); click(16.7); click(17.6)
ding(24.6,0.22)
impact(27.1); pop(27.6,700); pop(28.1,880); pop(28.5,990)
mix=np.stack([L,R],1)
fade=np.ones(N); fi=int(0.25*SR); fade[:fi]=np.linspace(0,1,fi); fo=int(1.6*SR); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]; mix/=np.max(np.abs(mix))/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16)); print('ok',mix.shape[0]/SR)
