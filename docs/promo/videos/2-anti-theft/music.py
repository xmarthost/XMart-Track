# XMart Track promo 2 (anti-theft) — generated soundtrack, exactly 30 s, 48 kHz stereo -> music.wav
# 0-8 s: tense night (heartbeat bass, low drone, alert dings); 8-18.6 s: driving pulse;
# 18.6 s: "power down" at engine stop; 19.5-30 s: relief, upbeat major ending.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR=48000; DUR=30.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)
def add(sig,t0,gain=1.0,pan=0.0):
    i=int(t0*SR); j=min(N,i+len(sig))
    if i>=N or j<=0: return
    s=sig[:j-i]*gain
    L[i:j]+=s*np.sqrt((1-pan)/2)*1.414; R[i:j]+=s*np.sqrt((1+pan)/2)*1.414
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

# ---- tense part 0-8 s: heartbeat (lub-dub) + dark drone ----
def thump(t0,g):
    d=0.35; tk=tt(d); f=38+70*np.exp(-tk*25)
    add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*10),t0,g)
hb=1/0.9
t=0.0
while t<8.3:
    g=0.75 if t<3 else 0.6*(1-max(0,t-5)/4)
    thump(t,g); thump(t+0.22,g*0.6)
    t+=hb
d=8.8; drone=lp(saw(note(33),d)+saw(note(33)*1.006,d)+0.6*saw(note(40),d),260)*env(d,1.0,1.5)
add(drone,0,0.10,-0.2); add(drone,0.01,0.10,0.2)
# eerie high tone in the hook
d=3.0; add(np.sin(2*np.pi*note(88)*tt(d))*env(d,1.2,0.8)*(1+0.3*np.sin(2*np.pi*5*tt(d))),0,0.025)

# ---- driving pulse 8-18.6 s (Dm, minor tension) ----
B=60/120
t=8.0; k=0
while t<18.6:
    n=[50,50,53,50,48,48,52,48][k%8]
    dd=B/2*0.9; x=lp(saw(note(n-12),dd)+0.5*np.sin(2*np.pi*note(n-24)*tt(dd)),650)*env(dd,0.004,0.05)
    add(x,t,0.20)
    if k%2==0:
        dk=0.3; tk=tt(dk); f=45+90*np.exp(-tk*30); add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9),t,0.45)
    dh=0.05; add(hp(rng.standard_normal(int(dh*SR)),7000)*env(dh,0.001,k=60),t+B/4,0.08,0.4)
    t+=B/2; k+=1
# tension pad
for t0,ch in ((8.0,[62,65,69]),(12.0,[60,64,67]),(16.0,[62,65,70])):
    d=4.3 if t0<16 else 2.7; sig=np.zeros(int(d*SR))
    for n in ch: sig+=saw(note(n),d)+saw(note(n)*1.004,d)
    add(lp(sig,1400)*env(d,0.3,0.4),t0,0.022,-0.3); add(lp(sig,1400)*env(d,0.3,0.4),t0+0.01,0.022,0.3)

# ---- relief / upbeat 19.5-30 s (C - G - Am - F) ----
CH=[[60,64,67],[55,59,62],[57,60,64],[53,57,60]]; ROOT=[48,43,45,41]
start=19.5; bar=4*B/2   # half-bar chords at 120 bpm -> 1 s each
t=start; i=0
while t<29.0:
    c=CH[i%4]; d=bar+0.2; sig=np.zeros(int(d*SR))
    for n in c:
        for det in (-0.1,0.1): sig+=saw(note(n+12)*(1+det/100*3),d)
    add(lp(sig,2200)*env(d,0.05,0.3),t,0.022,-0.3); add(lp(sig,2200)*env(d,0.05,0.3),t+0.012,0.022,0.3)
    for q in range(4):  # bass
        dd=B/2*0.9; r=ROOT[i%4]; add(lp(saw(note(r),dd),700)*env(dd,0.004,0.05),t+q*B/2,0.2)
    for q in range(8):  # arp plucks
        n=c[q%3]+24; dd=0.2; x=np.sin(2*np.pi*note(n)*tt(dd))*env(dd,0.002,k=18); add(x,t+q*B/4,0.06,0.4 if q%2 else -0.4)
    t+=bar; i+=1
t=20.5; beat=0
while t<29.0:
    dk=0.35; tk=tt(dk); f=45+90*np.exp(-tk*30); add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*9),t,0.5)
    if beat%2==1:
        dc=0.2; add(bp(rng.standard_normal(int(dc*SR)),900,5000)*env(dc,0.001,k=22),t,0.3)
    dh=0.05; add(hp(rng.standard_normal(int(dh*SR)),7000)*env(dh,0.001,k=60),t+B/2,0.1,0.5)
    t+=B; beat+=1

# ---- effects ----
def ding(t0,g=0.2):
    for f,dt in ((1318.5,0),(1760,0.09)):
        d=0.6; add((np.sin(2*np.pi*f*tt(d))+0.25*np.sin(4*np.pi*f*tt(d)))*env(d,0.002,k=7),t0+dt,g)
def alarm(t0):
    for q in range(3):
        d=0.14; add(np.sin(2*np.pi*(1500 if q%2==0 else 1150)*tt(d))*env(d,0.003,0.03),t0+q*0.16,0.12)
def click(t0):
    d=0.04; add(hp(rng.standard_normal(int(d*SR)),2500)*env(d,0.0005,k=120),t0,0.35)
    d=0.08; add(np.sin(2*np.pi*900*tt(d))*env(d,0.001,k=60),t0,0.12)
def whoosh(t0,d=0.6):
    x=rng.standard_normal(int(d*SR)); y=np.zeros_like(x)
    for a in range(8):
        sl=slice(int(a*len(x)/8),int((a+1)*len(x)/8)); fc=400+a*600; y[sl]=bp(x,fc*0.6,fc*1.4)[sl]
    add(y*np.sin(np.pi*tt(d)/d)**2,t0,0.22)
def door(t0):
    d=0.25; add(lp(rng.standard_normal(int(d*SR)),900)*env(d,0.002,k=18),t0,0.5)
def engine_start(t0):
    d=1.2; tk=tt(d); f=30+25*np.minimum(1,tk/0.5)
    x=np.sign(np.sin(2*np.pi*np.cumsum(f)/SR)); add(lp(x,300)*np.minimum(1,tk/0.15)*np.exp(-tk*1.2),t0,0.12)
def power_down(t0):
    d=1.6; tk=tt(d); f=420*np.exp(-tk*1.6)+50
    add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*1.8),t0,0.28)
    rum=lp(rng.standard_normal(int(d*SR)),180)*np.exp(-tk*2.2); add(rum,t0,0.9)
    d=0.5; add(np.sin(2*np.pi*70*tt(d))*env(d,0.002,k=8),t0+1.55,0.45)
def success(t0):
    for q,n in enumerate((72,76,79,84)):
        d=0.5; add(np.sin(2*np.pi*note(n)*tt(d))*env(d,0.002,k=6),t0+q*0.07,0.09)
def pop(t0,f=880):
    d=0.12; add(np.sin(2*np.pi*f*tt(d)*(1+tt(d)*3))*env(d,0.001,k=30),t0,0.13)
def impact(t0):
    d=1.8; tk=tt(d); f=40+120*np.exp(-tk*12)
    add(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tk*2.5),t0,0.6)
    for n in (72,76,79,84): add(np.sin(2*np.pi*note(n)*tt(d))*env(d,0.003,k=2.5),t0,0.05)

door(1.6); engine_start(2.45)
alarm(3.0)
ding(3.5); ding(4.8); ding(6.0)
whoosh(7.8); ding(10.65,0.18); alarm(10.7)
click(16.0); click(17.15); pop(16.3,700); pop(17.5,600)
power_down(18.6); success(18.65)
whoosh(21.8)
for q in range(4): pop(22.35+q*0.42,700+q*110)
whoosh(25.8); impact(26.2); pop(27.2,900)

mix=np.stack([L,R],1)
fade=np.ones(N); fi=int(0.25*SR); fade[:fi]=np.linspace(0,1,fi); fo=int(1.5*SR); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]; mix/=np.max(np.abs(mix))/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16))
print('ok',mix.shape[0]/SR,'s')
