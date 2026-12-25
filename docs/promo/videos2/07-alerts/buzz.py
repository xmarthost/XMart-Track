"""Phone-vibration buzzes for video 7 (opening beats + one per alert); mixed over music.wav."""
import numpy as np
from scipy.io import wavfile
SR=48000; DUR=55
x=np.zeros(int(SR*DUR))
def buzz(t0,d=0.32,g=0.5):
    t=np.arange(int(d*SR))/SR
    s=(np.sign(np.sin(2*np.pi*165*t))*0.6+np.sin(2*np.pi*82*t))*(0.6+0.4*np.sin(2*np.pi*28*t))
    s*=np.minimum(1,t/0.01)*np.clip((d-t)/0.05,0,1)
    i=int(t0*SR); x[i:i+len(s)]+=s[:len(x)-i]*g
for b in [0.5,1.0,1.5,2.0,2.5,2.75,3.0,3.25,3.5,3.625,3.75,3.875]: buzz(b, 0.3 if b<2.4 else 0.14)
for i in range(8): buzz(7.5+i*32.5/8+1.25, 0.45, 0.4)
x/=np.abs(x).max()/0.5
wavfile.write('buzz.wav',SR,(np.stack([x,x],1)*32767).astype(np.int16))
