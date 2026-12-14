"""Render the comic reveal stinger. No external recordings required."""
import numpy as np
from scipy.signal import butter, sosfilt
from pathlib import Path
import subprocess, imageio_ffmpeg
sr=44100
rng=np.random.default_rng(789)
t=np.arange(int(1.15*sr))/sr
tau=2*np.pi
def env(*pairs):
    return np.interp(t,*zip(*pairs),left=0,right=0)
def air(lo,hi):
    y=sosfilt(butter(2,[lo,hi],fs=sr,btype='bandpass',output='sos'),rng.normal(size=len(t)))
    return y/y.std()
def osc(hz):
    return np.sin(tau*np.cumsum(hz)/sr)
def sweep(a,b,q):
    x=rng.normal(size=len(t))
    r=np.exp(-np.pi*(a+(b-a)*speed)/q/sr)
    coeff=2*r*np.cos(tau*(a+(b-a)*speed)/sr)
    y=np.zeros_like(x)
    for i in range(2,len(x)):
        y[i]=coeff[i]*y[i-1]-r[i]**2*y[i-2]+x[i]
    return y/np.std(y[4000:17000])
speed=env((0,0),(.07,.03),(.14,.14),(.25,.38),(.33,.85),(.395,1),(.48,.81),(1.15,.7))
# Mechanical catch followed by rough, accelerating contact.
dry=np.zeros_like(t)
for start,amp in [(0,.9),(.041,.58)]:
    u=np.maximum(0,t-start)
    dry+=amp*env((start,0),(start+.001,1),(start+.065,0))*(
        air(600,7900)*np.exp(-u*100)+.65*osc(350+260*np.exp(-u*60))*np.exp(-u*38)+
        .25*osc(1380+90*np.exp(-u*70))*np.exp(-u*48))
grit=np.clip(.88+.17*air(35,155)+.22*osc(65+speed*245),.15,1.48)
rasp=env((.027,0),(.072,.36),(.116,.24),(.178,.55),(.295,.76),(.36,1),(.392,.72),(.416,0))
scrape=.14*air(980,8500)+.19*air(200,1550)
for a,b,q,g in [(370,1260,6,.19),(740,2580,13,.29),(1210,4100,21,.27),(1850,5380,28,.24),(2970,7920,11,.16)]:
    scrape+=g*sweep(a,b,q)
dry+=rasp*grit*scrape
# A thin rising metallic edge, with irregular pitch and a sharp release.
for hz,amp in [(870,.16),(1320,.12),(2090,.095)]:
    dry+=amp*osc(hz*(1+1.17*speed+.026*air(15,105)))*rasp*grit
dry+=air(65,580)*env((.08,0),(.23,.08),(.338,.44),(.43,.17),(.58,0))
dry+=air(900,7500)*env((.17,0),(.31,.08),(.373,.28),(.46,.07),(.57,0))
u=np.maximum(t-.382,0)
snap=env((.382,0),(.384,1),(.59,0))
dry+=snap*(air(1700,9900)*np.exp(-66*u)+.88*osc(51+176*np.exp(-u*41))*np.exp(-12*u))
for hz,amp,fall in [(491,.22,25),(1755,.19,19),(2377,.16,12),(3023,.13,15),(4340,.09,23),(6371,.08,31)]:
    dry+=amp*osc(hz*(1+.05*np.exp(-u*62)))*np.exp(-fall*u)*env((.381,0),(.384,1),(.74,1),(.82,0))
y=np.tanh(dry*1.48)
wet=np.zeros_like(y)
for delay in rng.uniform(.024,.27,52):
    n=int(sr*delay)
    wet[n:]+=y[:-n]*rng.choice([-1,1])*.066*np.exp(-12*delay)
out=y+wet
out*=.94/np.max(abs(out))
dest=Path(__file__).resolve().parents[1]/"bingo"/"reveal.mp3"
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','s16le','-ar',str(sr),'-ac','1','-i','-','-b:a','192k',str(dest)],input=(out*32767).astype('<i2').tobytes(),check=True)
print(dest.stat().st_size,np.std(out))
