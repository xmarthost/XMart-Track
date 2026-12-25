# XMart Track - Video 3 "Run your fleet from one screen": own synthesized corporate-upbeat track, 45.0 s.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=45.0; N=int(SR*DUR)
L=np.zeros(N); Rr=np.zeros(N)
rng=np.random.default_rng(7)
def add(sig,t0,gain=1.0,pan=0.0):
    i=int(t0*SR); j=min(N,i+len(sig))
    if i>=N or j<=0: return
    s=sig[:j-i]*gain
    L[i:j]+=s*np.sqrt((1-pan)/2)*1.414; Rr[i:j]+=s*np.sqrt((1+pan)/2)*1.414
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
BPM=120; B=60/BPM
# C - G - Am - F (bright corporate)
CH=[[60,64,67],[55,59,62],[57,60,64],[53,57,60]]
ROOT=[48,43,45,41]
bar=lambda t:int(t/(4*B))
def drums_on(t): return 4.0<=t<43.0 and not (23.6<=t<24.0)
# pad
for b in range(int(DUR/(4*B))+1):
    t0=b*4*B; d=4*B+0.3
    sig=np.zeros(int(d*SR))
    for n in CH[b%4]:
        for det in (-0.25,0.25): sig+=saw(note(n+12)*(1+det/100),d)
    sig=lp(sig,1500 if t0<4 else 2000)*env(d,0.3,0.4)
    add(sig,t0,0.03,-0.3); add(sig,t0+0.012,0.03,0.3)
# plucks (8ths, then 16ths from 4 s)
t=0.0;k=0
while t<44.0:
    c=CH[bar(t)%4]; n=c[k%3]+12+(12 if (k//3)%2 else 0)
    d=0.25; x=(np.sin(2*np.pi*note(n)*tt(d))+0.3*np.sin(4*np.pi*note(n)*tt(d)))*env(d,0.002,k=16)
    add(x,t,0.06 if t<4 else 0.045,0.4 if k%2 else -0.4)
    k+=1; t+= B/2 if t<4 else B/4
# bass
t=4.0
while t<43.0:
    r=ROOT[bar(t)%4]; d=B/2*0.9
    x=lp(saw(note(r),d)+0.5*np.sin(2*np.pi*note(r-12)*tt(d)),650)*env(d,0.005,0.05); add(x,t,0.2)
    t+=B/2
# drums
t=4.0;beat=0
while t<43.0:
    if drums_on(t):
        d=0.35; tk=tt(d); f=45+90*np.exp(-tk*30)
        add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9),t,0.5)
        if beat%2==1:
            d=0.2; add(bp(rng.standard_normal(int(d*SR)),900,5000)*env(d,0.001,k=22),t,0.3)
        d=0.05; add(hp(rng.standard_normal(int(d*SR)),7000)*env(d,0.001,k=60),t+B/2,0.1,0.5)
    t+=B; beat+=1
# effects
def whoosh(t0,d=0.6):
    x=rng.standard_normal(int(d*SR)); y=np.zeros_like(x)
    for a in range(8):
        seg=slice(int(a*len(x)/8),int((a+1)*len(x)/8)); fc=400+a*600; y[seg]=bp(x,fc*0.6,fc*1.4)[seg]
    add(y*np.sin(np.pi*tt(d)/d)**2,t0,0.22)
def ding(t0):
    for f,dt in [(1318.5,0),(1760,0.09)]:
        d=0.6; add((np.sin(2*np.pi*f*tt(d))+0.25*np.sin(4*np.pi*f*tt(d)))*env(d,0.002,k=7),t0+dt,0.15)
def click(t0):
    d=0.04; add(hp(rng.standard_normal(int(d*SR)),2500)*env(d,0.0005,k=120),t0,0.3)
    d=0.08; add(np.sin(2*np.pi*900*tt(d))*env(d,0.001,k=60),t0,0.1)
def pop(t0,f=880):
    d=0.12; add(np.sin(2*np.pi*f*tt(d)*(1+tt(d)*3))*env(d,0.001,k=30),t0,0.1)
def hit(t0):
    d=1.8; tk=tt(d); f=40+120*np.exp(-tk*12)
    add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*2.5),t0,0.6)
    for n in (72,76,79,84): add(np.sin(2*np.pi*note(n)*tt(d))*env(d,0.003,k=2.0),t0,0.05)
for t0 in (0.1,0.55): pop(t0,700)
pop(1.0,900); pop(2.5,1000)
for t0 in (3.5,13.9,23.9,31.9,35.3,37.9): whoosh(t0-0.2)
for t0 in (7.5,13.95,16.6,18.25,23.9,26.8,27.8,31.95,34.85): click(t0)
for t0 in (18.2,18.35): pop(t0,1100)
ding(29.2); ding(34.0); ding(36.4)
hit(38.3)
mix=np.stack([L,Rr],1)
fade=np.ones(N); fi=int(0.3*SR); fade[:fi]=np.linspace(0,1,fi); fo=int(1.8*SR); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]; mix/=np.max(np.abs(mix))/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16))
print('ok',mix.shape[0]/SR)
