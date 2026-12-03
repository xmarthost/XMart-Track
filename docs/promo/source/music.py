import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=86.0; N=int(SR*DUR)
L=np.zeros(N); Rr=np.zeros(N)
rng=np.random.default_rng(3)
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
def saw(f,d):
    t=tt(d); return 2*((t*f)%1)-1
def note(n): return 440*2**((n-69)/12)
BPM=120; B=60/BPM
# chord progression Am F C G (one bar each)
CH=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
ROOT=[45,41,48,43]
def bar(t): return int(t/(4*B))
def chord_at(t): return CH[bar(t)%4]
# --- section volumes ---
def drums_on(t): return (3.0<=t<29.9) or (36.0<=t<69.9) or (70.4<=t<84.3)
def full(t): return 3.0<=t<84.6
# pad (whole song)
for b in range(int(DUR/(4*B))+1):
    t0=b*4*B; d=4*B+0.3
    if t0>=DUR: break
    sig=np.zeros(int(d*SR))
    for n in CH[b%4]:
        for det in (-0.08,0.08):
            sig+=saw(note(n+12)*(1+det/100*3),d)
    sig=lp(sig,1800 if full(t0) else 1200)*env(d,0.25,0.4)
    g=0.035 if not (29.9<=t0<36) else 0.05
    add(sig,t0,g,-0.3); add(sig,t0+0.012,g,0.3)
# arpeggio plucks (16ths)
s16=B/4
k=0; t=0.0
while t<85.0:
    c=chord_at(t); n=c[k%3]+24 if (k//3)%2==0 else c[(k+1)%3]+12
    d=0.22; x=np.sin(2*np.pi*note(n)*tt(d))+0.3*np.sin(4*np.pi*note(n)*tt(d))
    x*=env(d,0.002,k=18)
    g=0.07 if (t<3 or 81.1<=t) else (0.05 if not 29.9<=t<36 else 0.03)
    add(x,t,g,0.4 if k%2 else -0.4)
    k+=1; t+=s16
# bass eighths
t=3.0
while t<84.3:
    if not (29.9<=t<36.0 or 69.9<=t<70.4):
        r=ROOT[bar(t)%4]; d=B/2*0.9
        x=lp(saw(note(r),d)+0.5*np.sin(2*np.pi*note(r-12)*tt(d)),700)*env(d,0.005,0.05)
        add(x,t,0.22)
    t+=B/2
# drums
t=3.0; beat=0
while t<84.3:
    if drums_on(t):
        d=0.35; tk=tt(d); f=45+90*np.exp(-tk*30)
        kick=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9); add(kick,t,0.55)
        if beat%2==1:
            d=0.2; cl=bp(rng.standard_normal(int(d*SR)),900,5000)*env(d,0.001,k=22); add(cl,t,0.35)
        d=0.05; hh=hp(rng.standard_normal(int(d*SR)),7000)*env(d,0.001,k=60); add(hh,t+B/2,0.12,0.5)
    t+=B; beat+=1
# --- sound effects ---
def whoosh(t0,d=0.7,up=True):
    x=rng.standard_normal(int(d*SR)); tk=tt(d)
    y=np.zeros_like(x); 
    for a in range(8):
        seg=slice(int(a*len(x)/8),int((a+1)*len(x)/8))
        fc=(400+a*600) if up else (5000-a*550)
        y[seg]=bp(x,fc*0.6,fc*1.4)[seg]
    add(y*np.sin(np.pi*tk/d)**2,t0,0.25)
def ding(t0):
    for i,(f,dt) in enumerate([(1318.5,0),(1760,0.09)]):
        d=0.6; x=(np.sin(2*np.pi*f*tt(d))+0.25*np.sin(2*np.pi*2*f*tt(d)))*env(d,0.002,k=7); add(x,t0+dt,0.18)
def click(t0):
    d=0.04; x=hp(rng.standard_normal(int(d*SR)),2500)*env(d,0.0005,k=120); add(x,t0,0.35)
    d=0.08; add(np.sin(2*np.pi*900*tt(d))*env(d,0.001,k=60),t0,0.12)
def power_down(t0):
    d=1.6; tk=tt(d); f=420*np.exp(-tk*1.6)+50
    x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*1.8); add(x,t0,0.25)
    rum=lp(rng.standard_normal(int(d*SR)),180)*np.exp(-tk*2.2)*(1+0.6*np.sin(2*np.pi*14*tk*np.exp(-tk))); add(rum,t0,0.9)
    d=0.5; add(np.sin(2*np.pi*70*tt(d))*env(d,0.002,k=8),t0+1.5,0.4)  # thunk when it stops
def power_up(t0):
    d=1.0; tk=tt(d); f=120+700*(tk/d)**1.5
    x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.sin(np.pi*tk/d); add(x,t0,0.18)
    rum=lp(rng.standard_normal(int(1.6*SR)),220)*np.minimum(1,tt(1.6)/0.3)*np.exp(-tt(1.6)*1.2); add(rum,t0+0.6,0.7)
def pop(t0,f=880):
    d=0.12; x=np.sin(2*np.pi*f*tt(d)*(1+tt(d)*3))*env(d,0.001,k=30); add(x,t0,0.12)
def impact(t0):
    d=1.8; tk=tt(d); f=40+120*np.exp(-tk*12)
    add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*2.5),t0,0.7)
    sh=hp(rng.standard_normal(int(d*SR)),6000)*np.exp(-tk*3); add(sh,t0,0.12,-0.3); add(sh[::-1][:len(sh)]*0+sh,t0+0.01,0.12,0.3)
    for n in (69,72,76,81):
        x=np.sin(2*np.pi*note(n+12)*tt(d))*env(d,0.003,k=2.5); add(x,t0,0.05)
whoosh(2.55); whoosh(10.4,0.5); whoosh(69.9); whoosh(79.3)
for t0 in (26.4,34.7,39.8,48.7,52.8,58.0,64.0): whoosh(t0,0.35)
for t0 in (22.6,23.6,24.4,47.33,59.0,61.3,65.0,67.2): ding(t0)
for t0 in (6.6,9.9,26.3,27.6,29.1,34.6,35.6,39.7,41.0,43.2,44.9,48.6,52.7): click(t0)
power_down(29.9); power_up(35.9)
impact(70.7)
for i in range(16): pop(71.6+i*0.06,600+i*40)
pop(72.9,700); pop(73.7,800)
for i in range(6): pop(76.7+i*0.18,700+i*90)
pop(80.8,600); impact(81.1)
# final chord ring + fades
mix=np.stack([L,Rr],1)
fade=np.ones(N); fi=int(0.4*SR); fade[:fi]=np.linspace(0,1,fi); fo=int(1.6*SR); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]
mix/= np.max(np.abs(mix))/0.89
wavfile.write('music3.wav',SR,(mix*32767).astype(np.int16))
print('ok',mix.shape)
