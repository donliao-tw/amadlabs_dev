// Offline renderer for Wang's 36-frame cut-in. All effects share the original shot clock.
function renderFx(c, frame, id, f) {
  const {sin,cos,PI,exp,pow,abs,min,max}=Math, tau=2*PI;
  const w=768,h=448, t=f/24, X=403,Y=181;
  const rnd=n=>{let a=sin(n*124.79+85.8)*13738.21;return a-Math.floor(a)};
  const clamp=n=>min(1,max(0,n)), pulse=(n,s)=>exp(-(((f-n)/s)**2));
  const open=pulse(4,1.4), shout=pulse(11,3), eyes=pulse(29,3);
  const power=.18+.18*open+.50*clamp((f-7)/5)+.30*clamp((f-24)/5);
  const color=['','#ff6d08','#9a61ff','#50deff','#ff408b','#ff3321','#ffb50a','#ff5312'][id];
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
  // Tint the surrounding fire while keeping the face and shirt intact.
  const zones=c.getImageData(0,0,w,h), pixels=zones.data;
  const hues=[null,[1,.39,.06],[.53,.23,1],[.03,.74,1],[1,.10,.46],[1,1,1],[1,.68,.05],[1,.18,.03]];
  let rgb=hues[id];
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4) {
    const d=((x-X)/181)**2+((y-150)/216)**2;
    const a=clamp((d-.94)*2.4);
    const r=pixels[k],g=pixels[k+1],b=pixels[k+2];
    if(id===5){
      let v=(r*.3+g*.6+b*.1-122)*1.62+123;
      const eyeZone=y>110&&y<200&&abs(abs(x-X)-71)<43&&r>g*1.55&&g<140&&f>=3;
      if(!eyeZone) pixels[k]=pixels[k+1]=pixels[k+2]=v;
    }else if(a>0 && b<r) {
      for(let q=0;q<3;q++) pixels[k+q]=pixels[k+q]*(1-a)+a*(rgb[q]*(r-b)+b+g*g/650);
    }
  }
  c.putImageData(zones,0,0);
  c.globalCompositeOperation='lighter';
  // Eye light is keyed to the head lift and forward tilt.
  const eyeY=187-14*clamp((f-3)/4)-20*clamp((f-8)/12);
  const eyeX=f<7?400:404;
  for(let side of [-1,1]) {
    let x=eyeX+side*71, a=open+.95*eyes+.38*clamp((f-26)/3);
    if(a>0.01) {
      glow(x,eyeY,52,29,color,a*.62);glow(x,eyeY,185*a,2.4,'#fff6ce',a*.88);
      if(id===7 || id===3)glow(x,eyeY,4,51*a,'#fffdef',a);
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
  } else if(id===2) {
    // Forked lightning paths keep their roots between successive strikes.
    for(let side of [-1,1]) for(let j=0;j<3;j++){
      let p=[],seed=side*521+j*123+Math.floor(f/3)*39;
      c.globalAlpha=power*(.52+.46*sin(seed*.1+f*1.5)**2);
      for(let i=0;i<=29;i++) {
        let x=X+side*(205+j*74+35*sin(i*.31+t*6+j)+78*(rnd(i+seed)-.5)),y=i*17-20;
        p.push(x,y);
        if(i%6===2)line([x,y,x+side*32,y-9,x+side*21,y+14,x+side*96,y+46],'#cfacff',1.6,6);
      }
      line(p,'#862aff',11,24);line(p,'#c099ff',4,8);line(p,'#ffffff',1.8);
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
  } else if(id===4) {
    for(let j=0;j<4;j++){
      const r=234+31*j+11*sin(7*t+j);
      for(let i=0;i<2;i++){
        let a=t*(j%2?3:-4)+j*2+i*PI;
        c.save();c.translate(X,Y+40);c.rotate(-.42);c.scale(1.32,.96);
        for(let m=0;m<16;m++){
          let b=a+m*.093;c.globalAlpha=power*m/16;
          let p=[r*cos(b),r*sin(b),r*cos(b+.10),r*sin(b+.10)];
          line(p,'#ff227a',9,14);line(p,'#ffd4f9',2.1);
        }
        star(r*cos(a+1.49),r*sin(a+1.49),14,'#ff489a');c.restore();
      }
    }
  } else if(id===5) {
    c.globalCompositeOperation='source-over';
    for(let i=0;i<215;i++){
      let a=rnd(i+7)*tau,r=145+((rnd(i+80)+t*1.6)%1)*265;
      let b=.005+rnd(i+56)**4*.052;
      c.globalAlpha=power;
      fill([X+r*cos(a),Y+r*sin(a),X+520*cos(a-b),Y+520*sin(a-b),X+520*cos(a+b),Y+520*sin(a+b)],['#ffffff','#101020','#e11916'][i%3]);
    }
  } else if(id===6) {
    for(let i=0;i<75;i++){
      const z=rnd(i+33),p=(rnd(i+77)+t*(.85+z*.7))%1;
      const x=1180*rnd(i)-65-p*475,y=p*820-195;
      const a=clamp((abs(x-X)-112)/110);
      c.globalAlpha=a*power;
      let len=36+z*155;
      const g=c.createLinearGradient(x,y,x+len*.64,y-len);
      g.addColorStop(0,'#fff9ac');g.addColorStop(.22,'#ffbf21');g.addColorStop(1,'#ff6d0000');
      fill([x-3*z,y,x+len*.64,y-len,x+4*z,y],g);
      if(z>.6)star(x,y,13*z,'#ff9300');
    }
  } else {
    for(let start of [3,10,26]){
      const p=(f-start)/10;
      if(p<0||p>=1)continue;
      c.globalAlpha=(1-p)*.92;
      for(let j=0;j<3;j++){
        let r=80+410*(1-(1-p)**2)+j*17;
        c.beginPath();c.ellipse(X,Y,r*1.25,r,0,0,tau);
        c.lineWidth=j?1.5:9*(1-p);c.strokeStyle=j?'#ffdf8a':'#ff6738';c.shadowColor='#ff4010';c.shadowBlur=15;c.stroke();c.shadowBlur=0;
      }
      for(let i=0;i<125;i++){
        let a=rnd(i)*tau,r=148+pow(p,.8)*(130+rnd(i+83)*325);
        line([X+r*cos(a),Y+r*sin(a),X+(r+86)*cos(a),Y+(r+86)*sin(a)],'#ffdcb1',rnd(i+14)*3);
      }
    }
  }
  c.restore();
}
