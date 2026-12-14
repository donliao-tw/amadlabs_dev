"use strict";

// Build each short score on the audio clock so drum hits and the swing
// keep their timing even when the browser drops animation frames.
function createGameSound(music,button,isPlaying){
  let ctx,noise,bus,timer,enabled=true;
  try { enabled=localStorage.getItem("bingo.music")!=="off"; } catch {}
  const accent=new Audio("reveal.mp3");
  accent.preload="auto";
  accent.volume=.54;
  let revealBuffer;
  const bytes=location.protocol==="file:" ? null :
    fetch(accent.src).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
  function status(){
    const active=enabled && (!!bus || !music.paused);
    button.setAttribute("aria-pressed",String(active));
    button.title=active?"關閉音樂與音效":"開啟音樂與音效";
  }
  function stop(){
    clearTimeout(timer);
    accent.pause();
    if(bus){
      const end=ctx.currentTime+.025;
      bus.gain.setTargetAtTime(0,ctx.currentTime,.004);
      for(const source of bus.sources)source.stop(end);
      bus=null;
    }
  }
  function sync(){
    if(!enabled || !isPlaying() || document.hidden){
      stop();music.pause();
    }else if(!bus && music.paused){
      music.play().catch(status);
    }
    status();
  }
  function toggle(){
    enabled=!(enabled && (bus || !music.paused));
    try { localStorage.setItem("bingo.music",enabled?"on":"off"); } catch {}
    sync();
  }
  function begin(){
    if(!enabled || document.hidden || !isPlaying())return false;
    try {
      if(!ctx){
        ctx=new (window.AudioContext||window.webkitAudioContext)();
        if(bytes)bytes.then(data=>{
          if(data)ctx.decodeAudioData(data,buffer=>{revealBuffer=buffer},()=>{});
        });
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const wave=noise.getChannelData(0);
        for(let i=0;i<wave.length;i++)wave[i]=Math.random()*2-1;
      }
      if(ctx.state!=="running")ctx.resume().catch(()=>{stop();sync()});
      stop();
      music.pause();
      bus=ctx.createGain();
      bus.sources=[];
      bus.score=ctx.createGain();
      bus.score.connect(bus);
      bus.gain.value=.24;
      bus.connect(ctx.destination);
      status();
      return true;
    } catch { stop();sync();return false; }
  }
  function play(at,len,type,hz,to,level,attack=.005,dest=bus){
    const src=type==="noise"?ctx.createBufferSource():ctx.createOscillator();
    let output=src;
    if(type==="noise"){
      src.buffer=noise;
      output=ctx.createBiquadFilter();
      output.type="bandpass";
      output.Q.value=.9;
      src.connect(output);
    }else src.type=type;
    output.frequency.setValueAtTime(hz,at);
    output.frequency.exponentialRampToValueAtTime(to,at+len);
    const env=ctx.createGain();
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+attack);
    env.gain.exponentialRampToValueAtTime(.0001,at+len);
    output.connect(env).connect(dest);
    src.start(at);src.stop(at+len+.01);
    bus.sources.push(src);
  }
  function note(t,n,len,level,type="triangle",dest=bus){
    const hz=440*2**((n-69)/12);
    play(t,len,type,hz,hz,level,.005,dest);
  }
  function finish(ms){timer=setTimeout(()=>{stop();sync()},ms)}
  function chase(strikeMs){
    if(!begin())return;
    const t=ctx.currentTime+.01,d=strikeMs/1000;
    // Bright two-note selection sound, then a syncopated minor-key chase.
    play(t,.13,"sine",490,1050,.52);
    note(t+.075,86,.22,.27);
    const beat=d/Math.max(2,Math.round(d*3));
    const bass=[47,43,40,42], riff=[0,7,12,15,14,12,7,10];
    for(let i=0;i<Math.round(d/beat)*2;i++){
      const u=t+i*beat/2,root=bass[Math.floor(i/6)%4];
      if(i%2===0){
        play(u,.23,"sine",156,41,.52,.005,bus.score);
        note(u,root-12,.32,.32,"triangle",bus.score);
      }
      if(i%4===2)play(u,.15,"noise",1650,580,.46,.005,bus.score);
      play(u,.079,"noise",8200,4600,.15,.005,bus.score);
      note(u,root+12+riff[i%8],.23,.2,"triangle",bus.score);
      if(i%4===1 || i%4===3)note(u,root+7,.14,.12,"square",bus.score);
    }
    if(d>1.5){
      // Shoes scamper, then a rising charge before the smash.
      for(let j=0;j<7;j++)play(t+1.15+j*.081,.078,"sine",j%2?560:410,135,.27);
      play(t+d-.57,.56,"triangle",180,1250,.22,.45);
      play(t+d-.36,.35,"noise",450,4600,.36,.29);
    }
    play(t+d-.065,.19,"noise",590,9400,.77,.063);
    play(t+d,.09,"triangle",1280,123,.55);
    play(t+d,.125,"noise",5400,800,.83);
    finish(strikeMs+1800);
  }
  // Start at the actual video reveal, even if the video took time to load.
  function reveal(){
    if(!bus || !enabled || document.hidden)return;
    const t=ctx.currentTime, gain=bus.score.gain;
    gain.setValueAtTime(1,t);
    gain.linearRampToValueAtTime(.13,t+.015);
    gain.setValueAtTime(.13,t+.5);
    gain.linearRampToValueAtTime(1,t+.95);
    if(!revealBuffer){
      accent.currentTime=0;
      accent.play().catch(()=>{});
      return;
    }
    const src=ctx.createBufferSource(), level=ctx.createGain();
    src.buffer=revealBuffer;
    level.gain.value=2.25;
    src.connect(level).connect(bus);
    bus.sources.push(src);
    src.start(t);
  }
  document.addEventListener("coach-reveal",reveal);
  function impact(){
    if(!bus)return;
    const t=ctx.currentTime;
    play(t,.32,"sine",205,42,.68);
    play(t,.23,"noise",2800,240,.52);
    [74,78,81,86].forEach((n,i)=>note(t+.06+i*.07,n,.5,.27));
    for(let j=0;j<5;j++)play(t+.4+j*.14,.16,"sine",830-j*70,480+j*80,.135);
    finish(1400);
  }
  function bingo(){
    if(!begin())return;
    const t=ctx.currentTime+.01;
    [62,66,69,74,78,81].forEach((n,i)=>{
      note(t+i*.085,n,.55,.36);
      note(t+i*.085,n+12,.35,.1,"sine");
    });
    [62,69,78,86].forEach(n=>note(t+.65,n,.85,.24));
    play(t+.65,.65,"noise",7500,2800,.24);
    finish(1550);
  }
  music.volume=.24;
  music.addEventListener("playing",status);
  music.addEventListener("pause",status);
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("pagehide",()=>{stop();music.pause()});
  window.addEventListener("pageshow",sync);
  return {sync,toggle,chase,impact,bingo};
}
