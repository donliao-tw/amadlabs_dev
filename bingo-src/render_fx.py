"""Build the seven silent coach clips using each original MP4.
Run with Python, Playwright Chromium and imageio-ffmpeg installed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, subprocess, imageio_ffmpeg, sys
here=Path(__file__).resolve().parent
game=here.parent/'bingo'
out=game/'effects'
out.mkdir(exist_ok=True)
ff=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y']
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page()
    page.set_content('<video muted playsinline></video><canvas width=768 height=448></canvas>')
    page.add_script_tag(path=str(here/'coach-fx.js'))
    for i in map(int,sys.argv[1:] or range(1,8)):
        page.evaluate("""src=>{
          window.movie=document.querySelector('video');
          window.ctx=document.querySelector('canvas').getContext('2d',{willReadFrequently:true});
          movie.src='data:video/mp4;base64,'+src;
        }""",base64.b64encode((game/f'clips/{i}.mp4').read_bytes()).decode())
        page.wait_for_function('movie.readyState>=2')
        print('render',i,flush=True)
        process=subprocess.Popen(ff+['-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-movflags','+faststart',str(out/f'{i}.mp4')],stdin=subprocess.PIPE)
        for f in range(36):
            data=page.evaluate("""async ([id,f])=>{
              await new Promise(resolve=>{movie.onseeked=resolve;movie.currentTime=(f+.25)/24});
              renderFx(ctx,movie,id,f);
              return ctx.canvas.toDataURL('image/jpeg',.99).split(',')[1]
            }""",[i,f])
            process.stdin.write(base64.b64decode(data))
        process.stdin.close()
        if process.wait(): raise RuntimeError('encoding failed')
    browser.close()
if all((out/f'{i}.mp4').exists() for i in range(1,8)):
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        listing=Path(tmp)/'items.txt'
        listing.write_text(''.join(f"file '{(out/f'{i}.mp4').as_posix()}'\n" for i in range(1,8)),encoding='utf8')
        subprocess.run(ff+['-f','concat','-safe','0','-i',str(listing),'-c','copy','-movflags','+faststart',str(out/'all.mp4')],check=True)
