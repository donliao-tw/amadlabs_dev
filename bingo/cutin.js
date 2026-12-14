"use strict";

// 每次出場用不同的乾刷邊緣，畫面中央保留完整臉部。
function comicStrip(index, video) {
  const strip = document.createElement("div");
  strip.className = "strip";
  const coach = COACHES[index];
  strip.style.setProperty("--tone",coach.color);
  strip.style.setProperty("--hot",coach.light);
  const mask = document.createElement("canvas");
  const lines = document.createElement("canvas");
  mask.width = lines.width = 1600;
  mask.height = lines.height = 448;
  const brush = mask.getContext("2d"), ink = lines.getContext("2d");
  const random = Math.random;
  function slash(ctx, x, y, length, rise, thickness, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x+length, y+rise);
    ctx.lineTo(x+length*.21, y+rise*.21+thickness);
    ctx.fill();
  }
  brush.fillRect(0,44,1600,360);
  for(const bottom of [0,1]) {
    for(const ctx of [brush,ink]) {
      ctx.save();
      if(bottom) {ctx.translate(1600,448);ctx.rotate(Math.PI)}
    }
    for(let i=0;i<350;i++) {
      const x = random()*2040-440, y = 9+random()*45;
      const width = 100+random()*520, rise = random()*22-12;
      slash(brush,x,y,width,rise,random()*16+2,"black");
      if(i%4===0) slash(ink,x,y+2,width,rise,random()*6+1,i%2?"#080e1ae0":"#fffbeaee");
    }
    for(const ctx of [brush,ink]) ctx.restore();
  }
  for(const side of [-1,1]) {
    for(let n=0;n<135;n++) {
      const rise = (random()-.5)*630;
      const extent = 245+random()*540;
      slash(ink,800+side*910,224+rise,-side*extent,-rise*extent/910,
        random()**3*15+.8,["#080d21c0","#fffefaeb",coach.light+"cf"][n%3]);
    }
  }
  // 飛白與筆鋒只挖掉兩端，避免橫幅在寬螢幕上呈現直角。
  brush.globalCompositeOperation = "destination-out";
  for (let end=0; end<2; end++) {
    brush.save();
    if (end) {brush.translate(1600,448);brush.rotate(Math.PI)}
    for(let y=-10;y<470;y+=2) {
      const length=42+random()*94+24*Math.sin(y*.12);
      slash(brush,-24,y,length,-5,3+random()*6,"black");
    }
    for(let n=0;n<60;n++) slash(brush,0,random()*448,65+random()*180,-8,1.6,"black");
    brush.restore();
  }
  strip.style.setProperty("--brush","url("+mask.toDataURL()+")");
  strip.append(video, lines);
  return strip;
}

function playCutIn(index, delay, duration) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = "effects/" + (index + 1) + ".mp4";
  const strip = comicStrip(index, video);
  video.addEventListener("playing", () => {
    if (!strip.isConnected) return;
    strip.classList.add("playing");
    strip.dispatchEvent(new Event("coach-reveal", {bubbles:true}));
  }, {once:true});
  document.getElementById("cutin").replaceChildren(strip);
  setTimeout(() => {
    if (video.isConnected) video.play().catch(() => strip.remove());
  }, delay);
  const timer = setTimeout(close, delay + duration);
  function close() {
    clearTimeout(timer);
    video.pause();
    strip.remove();
  }
  return close;
}
