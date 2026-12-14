"""Original arcade super-move cue. Synthesize all layers without samples."""
from pathlib import Path
import subprocess
import imageio_ffmpeg
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

rate = 44100
t = np.arange(round(1.5 * rate)) / rate
rng = np.random.default_rng(184)
tau = 2*np.pi

def phase(freq):
    return tau*np.cumsum(freq)/rate

def band(lo, hi):
    filtered = sosfilt(butter(3,[lo,hi],fs=rate,btype="bandpass",output="sos"),
                       rng.standard_normal(t.size))
    return filtered/filtered.std()

def hit(at, decay, attack=.002):
    u = np.maximum(t-at,0)
    return np.minimum(u/attack,1)*np.exp(-u/decay)

# Hard cabinet-style low thud and a short descending FM growl.
crack = band(1400,6500)
rumble = band(140,700)
dry = np.zeros_like(t)
for at, gain in [(0,.9),(.085,.42),(.485,1.2)]:
    u = np.maximum(t-at,0)
    p = phase(55+193*np.exp(-u*34))
    dry += gain*(hit(at,.147)*np.sin(p+1.7*np.exp(-u*15)*np.sin(2*p))
                 +.61*crack*hit(at,.032)+.48*rumble*hit(at,.105))
    z = phase(106+494*np.exp(-u*18))
    dry += gain*.52*hit(at,.107)*np.sin(z+3.6*np.sin(z*1.49))

# Accelerating retriggers and a pitch staircase pull into the flash.
for i,at in enumerate([.062,.148,.221,.283,.336,.38,.418,.451]):
    u = np.maximum(0,t-at)
    p = phase(185*2**(i/3.1)*np.exp(-np.minimum(u,.1)*6))
    dry += .48*hit(at,.033)*np.sin(p+1.6*np.sin(2*p))
rise = np.clip((t-.055)/.42,0,1)
p = phase(110*2**(np.floor(42*rise)/12))
dry += .29*rise*(t<.475)*np.tanh(2.6*np.sin(p+.66*np.sin(p*3)))

# A wide, crackling descending energy blast. Leave space for the racket.
u = np.maximum(t-.49,0)
pulse = .78+.22*np.sin(phase(30-17*np.minimum(u,1)))
for ratio in [1,1.017,1.5]:
    p = phase(ratio*(106+622*np.exp(-u*5.8)))
    dry += .34*hit(.49,.275)*pulse*np.sin(p+2.4*np.sin(p*2)*np.exp(-u*3))
dry += (.43*rumble+.22*crack)*hit(.49,.222)*pulse
dry += .18*band(680,2100)*hit(.46,.32,.056)
# Limited bandwidth and quantization for a retro sampled finish.
short = resample_poly(np.tanh(dry*1.18),1,3)
out = resample_poly(np.round(short*127)/127,3,1)
for delay,level in [(.093,.21),(.186,.09)]:
    n = round(delay*rate)
    out[n:] += level*out[:-n]
out *= np.clip((1.5-t)/.25,0,1)
pcm = out*.91/np.max(np.abs(out))
dest = Path(__file__).resolve().parents[1]/"bingo"/"reveal.mp3"
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),"-loglevel","error","-y",
                "-f","s16le","-ar",str(rate),"-ac","1","-i","-",
                "-b:a","192k",str(dest)],input=(pcm*32767).astype("<i2").tobytes(),check=True)
print("RMS",np.std(pcm))
