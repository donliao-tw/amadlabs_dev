"""Render a 1.5-second wind pass without a percussive ending."""
from pathlib import Path
import subprocess
import imageio_ffmpeg
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.interpolate import PchipInterpolator

rate = 44100
rng = np.random.default_rng(529)
t = np.arange(round(1.5 * rate)) / rate

def curve(values):
    return PchipInterpolator([0, .18, .52, .76, .95, 1.23, 1.5], values)(t)

def band(lo, hi):
    white = rng.standard_normal(t.size)
    y = sosfilt(butter(3, [lo, hi], fs=rate, btype="bandpass", output="sos"), white)
    return y / np.std(y)

# Overlap bands as the gust approaches, passes and recedes.
wind = (band(90, 340) * curve([0, .25, .55, .82, .68, .32, 0])
        + band(290, 970) * curve([0, .14, .52, .82, .39, .13, 0])
        + band(800, 2200) * curve([0, .04, .3, .6, .18, .03, 0])
        + band(2100, 6200) * curve([0, .02, .1, .31, .09, .01, 0]))
wind *= 1 + .055 * band(5, 15)
wind *= np.sin(np.pi * t / 1.5) ** .45
pcm = np.tanh(wind * .27) * .86
out = Path(__file__).resolve().parents[1] / "bingo" / "reveal.mp3"
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y",
                "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-",
                "-b:a", "192k", str(out)], input=(pcm*32767).astype("<i2").tobytes(), check=True)
