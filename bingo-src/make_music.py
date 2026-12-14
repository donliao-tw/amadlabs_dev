"""Render an original 32-bar sports arcade loop with numpy and bundled ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np
import imageio_ffmpeg

rate = 44100
beat = 60 / 136
size = round(128 * beat * rate)
mix = np.zeros((size, 2))
rng = np.random.default_rng(45)
tau = 2*np.pi

def put(start, signal, pan=0):
    idx = (round(start*beat*rate)+np.arange(len(signal))) % size
    mix[idx] += signal[:, None]*np.sqrt([1-pan, 1+pan])

def tone(start, pitch, length, gain, part, pan=0):
    t = np.arange(round((length*beat+.09)*rate))/rate
    w = tau*440*2**((pitch-69)/12)
    x = w*t
    env = np.minimum(1,t/.006)*np.clip((t[-1]-t)/.09,0,1)**2
    if part == 'bass':
        voice = np.sin(x)+.32*np.sin(2*x)+.14*np.sin(3*x)
        env *= np.exp(-t*3)
    elif part == 'bell':
        voice = np.sin(x+.9*np.sin(x*2.005)*np.exp(-t*15))+.25*np.sin(2*x)
        env *= np.exp(-t*7)
    elif part == 'lead':
        x += .11*np.sin(tau*5*t)
        voice = .58*np.sin(x)+.33*np.sin(x*1.004)+.28*np.sin(2*x)+.12*np.sin(3*x)
        env *= .64+.36*np.exp(-9*t)
        put(start+.75,voice*env*gain*.17,-.62)
    else:
        voice = np.sin(x)+.38*np.sin(x*2.007)+.23*np.sin(x*.997)
        env *= np.exp(-t*4)
    put(start,voice*gain*env,pan)

def drum(start,kind,vol=1):
    t=np.arange(round(.32*rate))/rate
    noise=rng.normal(size=len(t))
    bright=np.diff(noise,prepend=0)
    if kind=='kick':
        a=.64*np.sin(tau*(51*t+2.25*(1-np.exp(-48*t))))*np.exp(-t*14)
    elif kind=='snare':
        a=.19*noise*np.exp(-t*20)+.19*np.sin(188*tau*t)*np.exp(-t*30)
        for offset in [510,1030]:
            a[offset:]+=.08*bright[offset:]*np.exp(-t[:-offset]*33)
    else:
        a=.063*bright*np.exp(-t*(19 if kind=='open' else 69))
    put(start,a*vol*np.minimum(1,t/.0015)*np.minimum(1,(t[-1]-t)*110),.24 if kind=='hat' else 0)

chords = [(38,[62,66,69,76]),(45,[61,64,69,71]),(47,[62,66,69,73]),(43,[59,62,67,69]),
          (40,[59,64,67,74]),(42,[61,66,69,73]),(43,[62,66,67,71]),(45,[61,64,69,74])]
hooks = [
 [(0,74,.54),(.75,78,.2),(1,81,.54),(2,83,.34),(2.5,81,.34),(3.25,78,.5)],
 [(.25,76,.4),(1,73,.28),(1.5,76,.7),(2.75,78,.18),(3,76,.65)],
 [(0,71,.5),(.75,74,.2),(1,78,.72),(2,81,.35),(2.5,78,.35),(3,74,.6)],
 [(.5,71,.32),(1,74,.25),(1.5,76,.42),(2,74,1.2)],
 [(0,76,.32),(.5,79,.32),(1,83,.8),(2.5,79,.28),(3,76,.58)],
 [(0,78,.55),(1,81,.38),(1.5,85,.85),(2.75,81,.18),(3,78,.6)],
 [(0,79,.35),(.5,78,.35),(1,74,.7),(2,71,.38),(2.5,74,.32),(3,79,.62)],
 [(0,81,1.25),(1.75,76,.18),(2,78,.42),(2.5,76,.38),(3.5,73,.32)]]
for bar in range(32):
    base=bar*4
    k=bar%8
    root,notes=chords[k]
    bridge=16<=bar<20
    for i in ([0,2.5] if bridge else [0,1.5,2,3.5] if k%2 else [0,1,2,3]):
        drum(base+i,'kick')
    for i in [1,3]: drum(base+i,'snare',.78)
    for i in range(8): drum(base+i/2,'open' if i==7 and not bridge else 'hat',.76 if i%2 else .36)
    if k==7:
        for i in [2.75,3.25,3.5,3.75]:drum(base+i,'snare',.47)
    for i,semitone in [(0,0),(.75,12),(1.5,7),(2,0),(2.75,12),(3.5,7)]:
        tone(base+i,root+semitone,.39,.29,'bass')
    for i in [.5,1.5,2.5,3.5]:
        for j,n in enumerate(notes):tone(base+i,n,.21,.065,'chord',(-1)**j*.4)
    if bar>=8:
        for j in range(8):
            tone(base+j*.5,notes[[0,2,1,3,2,1,3,1][j]]+12,.21,.09 if bridge else .042,'bell',(-1)**j*.5)
    if not bridge:
        for i,n,d in hooks[k]:
            tone(base+i,n,d,.19,'lead',.1)
            if bar>=24:tone(base+i,n-12,d,.093,'bell',-.4)
for delay,gain in [(.14,.08),(.23,.06),(.38,.04)]:
    mix+=np.roll(mix[:,::-1],int(rate*delay),axis=0)*gain
pcm=(np.tanh(mix*1.23)*28500).astype('<i2')
out=Path(__file__).resolve().parents[1]/'bingo'/'rally.mp3'
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','2','-i','-','-b:a','160k',str(out)],input=pcm.tobytes(),check=True)
print(out, size/rate, np.sqrt(np.mean((pcm/32768)**2)))
