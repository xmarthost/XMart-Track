import numpy as np
from scipy.io import wavfile
from scipy.signal import butter,sosfilt
SR=48000
sr,m3=wavfile.read('music3.wav'); m3=m3.astype(np.float64)/32767
rng=np.random.default_rng(5)
def tt(d): return np.arange(int(d*SR))/SR
def lp(x,f): return sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=SR,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def note(n): return 440*2**((n-69)/12)
def seg(D): return np.zeros((int(D*SR),2))
def put(S,x,t0,g=1.0,pan=0.0):
    i=int(t0*SR); x=x[:max(0,len(S)-i)]
    S[i:i+len(x),0]+=x*g*(1-pan)/1.0; S[i:i+len(x),1]+=x*g*(1+pan)/1.0
def env(d,a,r):
    n=int(d*SR); e=np.ones(n); na=int(a*SR); nr=int(r*SR)
    e[:na]=np.linspace(0,1,na); e[n-nr:]=np.linspace(1,0,nr); return e
def pad(S,notes,t0,d,g):
    for n in notes:
        for det in (-0.12,0.12):
            x=np.sin(2*np.pi*note(n)*(1+det/100)*tt(d))+0.3*np.sin(4*np.pi*note(n)*tt(d))
            put(S,lp(x,1500)*env(d,1.2,1.5),t0,g,det*4)
# ---------- satellite segment (8 s) ----------
S=seg(8.0)
put(S,lp(np.sign(np.sin(2*np.pi*55*tt(8)))*0.5+np.sin(2*np.pi*27.5*tt(8)),200)*env(8,1.0,1.0),0,0.22)
pad(S,[57,60,64,69],0,4.2,0.05); pad(S,[53,57,60,65],4.0,4.0,0.05)
for i,t0 in enumerate([0.8,1.6,2.4,3.2,4.0]):
    d=1.2; x=np.sin(2*np.pi*1760*tt(d))*np.exp(-tt(d)*5)
    for k,(dl,g) in enumerate([(0,1),(0.18,0.45),(0.36,0.2)]): put(S,x,t0+dl,0.16*g,(-0.5,0.5,0)[k])
for t0 in np.arange(1.0,3.4,0.085):   # data blips while satellites lock
    d=0.04; f=rng.choice([2400,3000,3600]); put(S,np.sin(2*np.pi*f*tt(d))*env(d,0.002,0.02),t0,0.05,rng.uniform(-0.6,0.6))
d=0.5; put(S,np.sin(2*np.pi*1320*tt(d))*np.exp(-tt(d)*6)+np.sin(2*np.pi*1980*tt(d))*np.exp(-tt(d)*6),3.3,0.15)  # lock chime
d=2.6; n=rng.standard_normal(int(d*SR)); sw=np.zeros_like(n)
for k in range(13):   # zoom sweep
    a=int(k*len(n)/13); b=int((k+1)*len(n)/13); f=300*2**(k*0.42); sw[a:b]=bp(n,f,min(f*2.2,20000))[a:b]
put(S,sw*env(d,1.8,0.6),3.7,0.35)
d=1.4; f=60*np.exp(-tt(d)*3)+30; put(S,np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt(d)*3),6.1,0.5)  # boom on city
d=1.2; n=hp(rng.standard_normal(int(d*SR)),2500)*np.hanning(int(d*SR)); put(S,n,7.0,0.22)  # reveal whoosh
d=1.5; put(S,(np.sin(2*np.pi*1568*tt(d))+np.sin(2*np.pi*2093*tt(d)))*np.exp(-tt(d)*3),7.6,0.06)
# ---------- voice segment (6 s) ----------
Vv=seg(6.0)
pad(Vv,[57,60,64],0,6.0,0.04)
for r0 in (0.25,1.0):
    for k in range(2):
        d=0.35; x=(np.sin(2*np.pi*440*tt(d))+np.sin(2*np.pi*480*tt(d)))*env(d,0.01,0.03); put(Vv,x,r0+k*0.45*0.0+k*0.4,0.12)
d=0.25; put(Vv,np.sin(2*np.pi*988*tt(d))*env(d,0.005,0.15),1.55,0.15); put(Vv,np.sin(2*np.pi*1318*tt(d))*env(d,0.005,0.15),1.68,0.15)
d=4.2; amb=lp(np.cumsum(rng.standard_normal(int(d*SR)))/300,400)+0.25*np.sin(2*np.pi*32*tt(d))*(1+0.2*np.sin(2*np.pi*0.7*tt(d)))
amb=amb/np.max(np.abs(amb)); put(Vv,amb*env(d,0.3,0.6),1.6,0.18)
def speech(d,f0,seed):
    r=np.random.default_rng(seed); n=int(d*SR); t=np.arange(n)/SR
    pitch=f0*(1+0.12*np.sin(2*np.pi*1.7*t+seed)+0.06*np.sin(2*np.pi*4.3*t))
    ph=np.cumsum(pitch)/SR; src=(ph%1.0)*2-1; src=src-np.convolve(src,np.ones(30)/30,'same')
    V=[(730,1090),(270,2290),(530,1840),(570,840),(440,1020),(300,870),(660,1720)]
    out=np.zeros(n); i=0
    while i<n:
        L=int(r.uniform(0.09,0.2)*SR); f1,f2=V[r.integers(len(V))]
        seg=src[i:i+L]; y=bp(seg,f1*0.8,f1*1.25)+0.6*bp(seg,f2*0.85,f2*1.15)
        w=np.hanning(len(y)); out[i:i+len(y)]+=y*w*(0 if r.random()<0.12 else 1); i+=L
    syl=0.55+0.45*np.abs(np.sin(2*np.pi*2.6*t+seed))
    return lp(out*syl,2600)
talk=np.zeros(int(d*SR))
for k in range(4):   # passenger / driver take turns every 1.1 s (matches the screen)
    a0=int(k*1.1*SR); L=int(1.05*SR); f0=205 if k%2==0 else 115
    talk[a0:a0+L]+=speech(1.05,f0,k+3)[:len(talk[a0:a0+L])]
talk/=np.max(np.abs(talk))+1e-9
put(Vv,talk*env(d,0.1,0.4),1.55,0.32)
# ---------- assemble ----------
def cut(a,b): return m3[int(a*SR):int(b*SR)]
parts=[S*0.6,cut(0,3.0),cut(3.0,69.9),Vv,cut(69.9,86.0)]
X=parts[0]; fx=int(0.06*SR)
for p in parts[1:]:
    r=np.linspace(0,1,fx)[:,None]; X[-fx:]*=1-r; p=p.copy(); p[:fx]*=r; X=np.concatenate([X,p])
X/=np.max(np.abs(X))/0.89
wavfile.write('music4.wav',SR,(X*32767).astype(np.int16)); print(len(X)/SR)
