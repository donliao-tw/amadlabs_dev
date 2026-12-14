// Offline renderer for seven 36-frame cut-ins. All effects share the original shot clock.
function renderFx(c, frame, id, f) {
  const {sin,cos,PI,exp,pow,abs,min,max}=Math, tau=2*PI;
  const w=768,h=448, t=f/24, X=403,Y=181;
  const rnd=n=>{let a=sin(n*124.79+85.8)*13738.21;return a-Math.floor(a)};
  const clamp=n=>min(1,max(0,n)), pulse=(n,s)=>exp(-(((f-n)/s)**2));
  const open=pulse(4,1.4), shout=pulse(11,3), eyes=pulse(29,3);
  const power=.18+.18*open+.50*clamp((f-7)/5)+.30*clamp((f-24)/5);
  const color=['','#ff6d08','#36e87a','#50deff','#b559ff','#ffb600','#00acff','#ff5599'][id];
  function line(p,col,width=1,blur=0) {
    c.beginPath();
    for(let j=0;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);
    c.strokeStyle=col;c.lineWidth=width;c.shadowBlur=blur;c.shadowColor=col;c.stroke();c.shadowBlur=0;
  }
  function fill(p,col){
    c.beginPath();for(let j=0;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);
    c.closePath();c.fillStyle=col;c.fill();
  }
  function glow(x,y,rx,ry,col,a=1) {
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,col);g.addColorStop(1,col+'00');
    c.fillStyle=g;c.globalAlpha*=clamp(a);c.fillRect(-1,-1,2,2);c.restore();
  }
  function star(x,y,size,col) {
    glow(x,y,size*2,size*2,col,.65);
    fill([x-size,y,x-1,y-1,x,y-size*.7,x+1,y-1,x+size,y,x+1,y+1,x,y+size*.7,x-1,y+1],'#ffffed');
  }
  c.save();
  c.drawImage(frame,0,0);
  c.globalCompositeOperation='lighter';
  if(id===1){
  // Eye light is keyed to the head lift and forward tilt.
  const eyeY=187-14*clamp((f-3)/4)-20*clamp((f-8)/12);
  const eyeX=f<7?400:404;
  for(let side of [-1,1]) {
    let x=eyeX+side*71, a=open+.95*eyes+.38*clamp((f-26)/3);
    if(a>0.01) {
      glow(x,eyeY,52,29,color,a*.62);glow(x,eyeY,185*a,2.4,'#fff6ce',a*.88);

    }
  }
  }
  for(let side of [-1,1])glow(X+side*286,245,260,330,color,.14+shout*.24);
  if(id===1) {
    // Sparks accelerate upward in a hot plume.
    for(let i=1;i<=226;i++) {
      const side=i%2?1:-1,z=rnd(i+94), phase=(rnd(i+87)+t*(.45+z*.92))%1;
      let x=X+side*(156+rnd(i+32)*262+38*sin(phase*6+i)+phase*30);
      let y=480-phase*554;
      c.globalAlpha=power*min(1,phase*12)*(.52+.48*sin(i+f*.48)**2);
      let size=1+z*z*4;
      glow(x,y,size*5,size*6,'#ff5205',.48);
      line([x,y,x+side*(1-z)*9,y+size*3.3],i%3?'#ffb72a':'#fffee7',.5+size*.6);
    }
  } else if(id===5) {
    // Forked lightning paths keep their roots between successive strikes.
    for(let side of [-1,1]) for(let j=0;j<3;j++){
      let p=[],seed=side*521+j*123+Math.floor(f/3)*39;
      c.globalAlpha=power*(.52+.46*sin(seed*.1+f*1.5)**2);
      for(let i=0;i<=29;i++) {
        let x=X+side*(205+j*74+35*sin(i*.31+t*6+j)+78*(rnd(i+seed)-.5)),y=i*17-20;
        p.push(x,y);
        if(i%6===2)line([x,y,x+side*32,y-9,x+side*21,y+14,x+side*96,y+46],'#fff08f',1.6,6);
      }
      line(p,'#ff8d09',11,24);line(p,'#ffe436',4,8);line(p,'#ffffff',1.8);
    }
  } else if(id===3) {
    // Ice shards fly outwards with distinct rotation speeds.
    for(let i=1;i<=68;i++){
      let a=rnd(i)*tau,d=(rnd(2*i)+t*.9)%1,r=170+d*d*365;
      let x=X+cos(a)*r*1.16,y=Y+sin(a)*r;
      if(abs(x-X)<156&&y<350)continue;
      c.save();c.translate(x,y);c.rotate(a+t*(rnd(i+9)-.5)*4);
      let l=(12+rnd(i+101)*62)*(.6+d);
      c.globalAlpha=power*clamp(d*7);
      fill([-l,0,-l*.1,-l*.19,l,0,0,l*.14],'#167ea4');
      fill([-l,0,-l*.1,-l*.19,l,0,0,-l*.045],'#b6faff');
      line([-l,0,0,l*.14,l,0],'#a8f6ff',1.1);
      if(i%3===0)star(l,0,8+8*sin(f*.5+i),'#45efff');
      c.restore();
    }

  } else if(id===2) {
    // A curved slipstream rolls past the shoulders as Lin winks.
    for(let j=0;j<8;j++){
      let r=209+23*j+15*sin(5*t+j);
      c.save();c.translate(X,234);c.rotate(-.32);c.scale(1.34,.88);
      let a=t*(3+j*.1)+j*2.1;
      for(let m=0;m<24;m++){
        let b=a+m*.09;
        c.globalAlpha=power*m/30;
        let p=[r*cos(b),r*sin(b),r*cos(b+.10),r*sin(b+.10)];
        line(p,'#0ae56b',7,9);line(p,'#eaffd0',1.6);
      }
      c.restore();
    }
  } else if(id===4) {
    for(let i=1;i<=46;i++){
      let a=rnd(i)*tau,r=188+((rnd(i+42)+t*.63)%1)*326;
      let x=X+cos(a)*r*1.2,y=Y+sin(a)*r;
      if(abs(x-X)<170 && y<346)continue;
      c.globalAlpha=power;
      line([x,y,x-cos(a)*54,y-sin(a)*54],'#9526ef',3,7);
      star(x,y,7+17*sin(i+t*6)**2,'#e788ff');
    }
  } else if(id===6) {
    // Droplets follow parabolic arcs from the crest.
    for(let i=1;i<=135;i++){
      let p=(rnd(i)+t*.9)%1,side=i%2?1:-1;
      let x=X+side*(156+rnd(i+12)*145+p*127),y=469-p*(970+rnd(i+92)*904)+1300*p*p;
      c.save();c.translate(x,y);c.rotate(side*(p-.56)*1.8);
      c.globalAlpha=power*(1-p);
      let r=1+5*rnd(i+31);
      glow(0,0,r*2,r*4,'#26bfff');
      c.beginPath();c.ellipse(0,0,r*.78,r*1.65,0,0,tau);c.fillStyle='#b4faff';c.fill();
      c.restore();
    }
  } else if(id===7) {
    c.globalCompositeOperation='source-over';
    for(let i=1;i<=64;i++){
      let z=rnd(i+6),p=(rnd(i)+t*(.46+z*.49))%1;
      let x=1000*rnd(i+3)-240+260*p+55*sin(p*5+i),y=p*544-42;
      c.save();c.translate(x,y);c.rotate(i+p*6);c.scale(.44+z,.24+.83*abs(cos(i+t*4)));
      c.globalAlpha=power*clamp((abs(x-X)-118)/90);
      c.fillStyle=i%3?'#ffe7f3':'#ff8bc4';
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-15,-3,-12,-17,-4,-21);
      c.lineTo(0,-16);c.lineTo(3,-21);c.bezierCurveTo(13,-15,12,-4,0,0);c.fill();
      c.restore();
    }
  }
  c.restore();
}
