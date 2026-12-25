# Upbeat corporate background for the 40 s dealer promo (own synthesis, no samples).
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=40.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(7)
def add(sig,t0,g=1.0,pan=0.0):
    i=int(t0*SR); j=min(N,i+len(sig))
    if i>=N: return
    s=sig[:j-i]*g; L[i:j]+=s*np.sqrt((1-pan)/2)*1.414; R[i:j]+=s*np.sqrt((1+pan)/2)*1.414
def filt(x,f,kind): return sosfilt(butter(2,f,kind,fs=SR,output='sos'),x)
def tt(d): return np.arange(int(d*SR))/SR
def env(d,a=0.005,r=None,k=None):
    t=tt(d); e=np.minimum(1,t/a)
    if k: e=e*np.exp(-t*k)
    if r: e=e*np.clip((d-t)/r,0,1)
    return e
def saw(f,d): t=tt(d); return 2*((t*f)%1)-1
def note(n): return 440*2**((n-69)/12)
BPM=120; B=60/BPM
CH=[[60,64,67],[57,60,64],[53,57,60],[55,59,62]]   # C Am F G
ROOT=[48,45,41,43]
bar=lambda t:int(t/(4*B))
# pad
for b in range(int(DUR/(4*B))+1):
    t0=b*4*B; d=4*B+0.3; sig=np.zeros(int(d*SR))
    for n in CH[b%4]:
        for det in (-0.25,0.25): sig+=saw(note(n+12)*(1+det/100),d)
    sig=filt(sig,1600,'low')*env(d,0.3,0.4); add(sig,t0,0.03,-0.3); add(sig,t0+0.01,0.03,0.3)
# plucks (8ths)
t=0.0;k=0
while t<DUR-0.5:
    c=CH[bar(t)%4]; n=c[k%3]+24; d=0.25
    x=(np.sin(2*np.pi*note(n)*tt(d))+0.3*np.sin(4*np.pi*note(n)*tt(d)))*env(d,0.002,k=14)
    add(x,t,0.06,0.4 if k%2 else -0.4); k+=1; t+=B/2
# bass + drums from 2 s to 38.5 s
t=2.0;beat=0
while t<38.5:
    r=ROOT[bar(t)%4]
    for h in (0,B/2):
        d=B/2*0.9; x=filt(saw(note(r),d)+0.5*np.sin(2*np.pi*note(r-12)*tt(d)),650,'low')*env(d,0.005,0.05); add(x,t+h,0.2)
    d=0.35; tk=tt(d); f=45+90*np.exp(-tk*30); add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9),t,0.5)
    if beat%2==1:
        d=0.2; add(filt(rng.standard_normal(int(d*SR)),[900,5000],'band')*env(d,0.001,k=22),t,0.3)
    d=0.05; add(filt(rng.standard_normal(int(d*SR)),7000,'high')*env(d,0.001,k=60),t+B/2,0.1,0.5)
    t+=B; beat+=1
# effects
def click(t0):
    d=0.04; add(filt(rng.standard_normal(int(d*SR)),2500,'high')*env(d,0.0005,k=120),t0,0.35)
    d=0.08; add(np.sin(2*np.pi*900*tt(d))*env(d,0.001,k=60),t0,0.12)
def ding(t0):
    for f,dt in ((1318.5,0),(1760,0.09)):
        d=0.6; add((np.sin(2*np.pi*f*tt(d))+0.25*np.sin(4*np.pi*f*tt(d)))*env(d,0.002,k=7),t0+dt,0.15)
def tick(t0): d=0.03; add(np.sin(2*np.pi*2400*tt(d))*env(d,0.001,k=150),t0,0.05)
def whoosh(t0,d=0.6):
    x=rng.standard_normal(int(d*SR)); y=np.zeros_like(x)
    for a in range(8):
        s=slice(int(a*len(x)/8),int((a+1)*len(x)/8)); fc=400+a*600; y[s]=filt(x,[fc*0.6,fc*1.4],'band')[s]
    add(y*np.sin(np.pi*tt(d)/d)**2,t0,0.22)
for t0 in (3.75,11.75,19.75,27.75,33.75): whoosh(t0)
for t0 in (8.45,10.35,12.85,16.05,20.85,23.65,29.5,30.65): click(t0)
for t0 in (8.75,10.45,24.0,34.9): ding(t0)
for i in range(5): ding(16.6+i*0.55) if i==4 else tick(16.6+i*0.55)
for t0 in np.arange(4.9,5.9,0.08).tolist()+np.arange(6.2,7.0,0.08).tolist()+np.arange(7.2,7.8,0.08).tolist()+np.arange(13.5,15.2,0.08).tolist(): tick(t0)
mix=np.stack([L,R],1); fade=np.ones(N); fi=int(0.5*SR); fo=int(2.0*SR)
fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo); mix*=fade[:,None]
mix/=np.max(np.abs(mix))/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16)); print('ok',mix.shape[0]/SR)
