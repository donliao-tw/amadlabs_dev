"use strict";

// 逃跑使用全舞台座標，原位和擊球落點則由球場座標換算。
function createRunaway(host, number, home, duration, dismiss, model) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=352;
  canvas.style.cssText="position:absolute;left:0;top:0;pointer-events:none;transform-origin:0 0";
  canvas.setAttribute("aria-hidden","true");
  const stage=host.parentElement;
  stage.appendChild(canvas);
  const g=canvas.getContext("2d"), ink="#11263b", tau=Math.PI*2;
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>x*x*(3-2*x);
  const lerp=(a,b,u)=>a+(b-a)*u;
  function onStage(point){
    return {
      x:(host.offsetLeft+host.clientLeft+point.x*host.clientWidth)/stage.clientWidth,
      y:(host.offsetTop+host.clientTop+point.y*host.clientHeight)/stage.clientHeight
    };
  }
  function route(point){
    const padX=95/stage.clientWidth,padY=123/stage.clientHeight;
    return {x:lerp(padX,1-padX,point.x),y:lerp(padY,1-padY,point.y)};
  }
  const runAt=1150;
  const hops=Math.round((duration-runAt)/500);
  const points=[onStage(home())];
  const leftFirst=Math.random()<.5;
  // 先衝向隨機一側，途中跑到前場和上方，再從另一邊折返。
  for(let i=1;i<hops;i++){
    const prev=points[i-1];
    let x,y;
    for(let attempt=0;attempt<16;attempt++){
      x=Math.random();y=Math.random();
      if(i===1 || i===hops-1){
        const edge=Math.random()*.105;
        x=(i===1)===leftFirst ? edge : 1-edge;
      }
      if(i===2)y=.84+.16*Math.random();
      if(i===4)y=.16*Math.random();
      const distance=Math.hypot(x-prev.x,y-prev.y);
      if(distance>.36 && distance<.94)break;
    }
    points.push({x,y});
  }
  // 最後一步回到看得見羽球的範圍，避免在手機下方資訊板內命中。
  const target={x:leftFirst ? .23+Math.random()*.17 : .60+Math.random()*.17,
                y:.27+Math.random()*.39};
  let alive=true;
  function close(){
    if(!alive)return;
    alive=false;
    if(model)model.dispose();
    canvas.remove();
    dismiss();
  }
  function oval(x,y,w,h,fill,stroke=ink,line=4){
    g.beginPath();g.ellipse(x,y,w,h,0,0,tau);
    g.fillStyle=fill;g.fill();
    if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke()}
  }
  function path(coords,color,width,fill){
    g.beginPath();g.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
    if(fill){g.closePath();g.fillStyle=fill;g.fill()}
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  function star(x,y,r,angle){
    const pts=[];
    for(let i=0;i<10;i++){
      const a=angle+i*Math.PI/5, d=i%2?r*.45:r;
      pts.push(x+Math.cos(a)*d,y+Math.sin(a)*d);
    }
    path(pts,ink,3,"#ffe533");
  }
  function wheels(t,dir){
    g.save();g.scale(dir,1);
    const spin=t*.024;
    for(let i=0;i<4;i++){
      const f=(i*.25+t*.002)%1;
      g.globalAlpha=1-f;
      oval(-44-f*98,86-36*f+8*Math.sin(6*f+i),6+f*19,5+f*11,"white","#678099",2);
    }
    g.globalAlpha=1;
    for(let i=0;i<3;i++){
      const x=-70-12*Math.sin(t*.023+i), y=i*24-22;
      path([x-58,y+6,x,y],ink,7);path([x-58,y+6,x,y],"#fff",3);
    }
    g.translate(0,65);
    for(let j=0;j<3;j++){
      const a=spin+j*tau/3;
      g.beginPath();g.ellipse(0,0,63,36,-.12,a,a+1.7);
      g.strokeStyle=ink;g.lineWidth=9;g.stroke();g.strokeStyle="#fff";g.lineWidth=5;g.stroke();
    }
    const coil=[];
    for(let i=0;i<64;i++){
      const a=spin+i*.24,r=i/64;
      coil.push(Math.cos(a)*54*r,Math.sin(a)*32*r);
    }
    path(coil,ink,5);
    if(!model)for(const side of [-1,1]){
      const x=side*50*Math.cos(spin),y=side*30*Math.sin(spin);
      path([side*14,-40,x*.55-9,y*.5-12,x,y],ink,10);
      g.save();g.translate(x,y);g.rotate(.5*Math.sin(spin)*side);
      oval(5,0,23,12,"#ff4729");
      path([-13,6,19,6],"white",5);
      g.restore();
    }
    g.restore();
  }
  function paint(t,after,dir,appear){
    const legs=ease(clamp((t-450)/450));
    const dash=ease(clamp((t-runAt)/115));
    const dizzy=after>=0;
    g.setTransform(1,0,0,1,176,176);
    g.clearRect(-176,-176,352,352);
    g.lineJoin=g.lineCap="round";
    if(dizzy && after<260){
      const r=after/260;
      g.globalAlpha=1-r;
      const rays=[];
      for(let i=0;i<28;i++){
        const d=(i%2?55:126+22*Math.sin(i*8))*(.7+.5*r);
        rays.push(Math.cos(i*Math.PI/14)*d,Math.sin(i*Math.PI/14)*d);
      }
      path(rays,"#ff5022",9,"#fff16c");g.globalAlpha=1;
    }
    g.rotate(dizzy?Math.sin(after*.012)*.34:dir*.13*dash);
    if(!dizzy && legs>0){
      if(!model && dash<1){
        g.save();
        g.globalAlpha=1-dash;
        g.scale(dir,1);
        for(const side of [-1,1]){
          const x=side*22,y=32+48*legs;
          path([side*17,28,x,y],ink,10);
          g.save();g.translate(x,y);g.scale(legs,legs);
          oval(5,0,23,12,"#ff4729");
          path([-13,6,19,6],"white",5);
          g.restore();
        }
        g.restore();
      }
      if(dash>0){
        g.save();g.scale(1,dash);wheels(t-runAt,dir);g.restore();
      }
    }
    if(!model){
      g.textAlign="center";g.textBaseline="middle";
      g.font="900 106px Arial, sans-serif";
      const label=String(number);
      g.lineWidth=21;g.strokeStyle="white";g.strokeText(label,0,5);
      g.lineWidth=14;g.strokeStyle=ink;g.strokeText(label,0,5);g.strokeText(label,0,0);
      const grad=g.createLinearGradient(0,-36,0,37);
      grad.addColorStop(0,"#fff977");grad.addColorStop(1,dizzy?"#ff491f":"#ffac0e");
      g.fillStyle=grad;g.fillText(label,0,0);
      g.save();
      g.globalAlpha=appear;
      if(!dizzy){
        g.translate(0,-32);
        g.scale(.6+.4*appear,appear);
        g.translate(0,32);
      }
      for(const side of [-1,1]){
        const x=side*20,y=-53;
        oval(x,y,20,25,"white",ink,5);
        if(dizzy){
          const pts=[];
          for(let i=0;i<46;i++){
            const a=i*.32+after*.012;
            pts.push(x+i*.32*Math.cos(a),y+i*.38*Math.sin(a));
          }
          path(pts,ink,3.5);
        }else{
          oval(x+dir*8,y,8,13,ink,null);
          oval(x+dir*8+2,y-6,3,4,"white",null);
          path([side*8,-88,side*33,-80],ink,6);
        }
      }
      g.restore();
    }
    g.globalAlpha=appear;
    if(dizzy){
      g.beginPath();g.ellipse(0,-99,67,14,-.1,0,tau);
      g.strokeStyle="#ffa400";g.lineWidth=4;g.stroke();
      for(let j=0;j<3;j++){
        const a=after*.008+j*tau/3;
        star(Math.cos(a)*67,-99+14*Math.sin(a),15,a*2);
      }
    }else{
      g.globalAlpha=ease(clamp((t-870)/200));
      g.scale(dir,1);
      path([-47,-61,-65,-93,-73,-71,-66,-60],ink,3,"#48deff");
    }
    g.globalAlpha=1;
  }
  function render(t,after=-1){
    const origin=onStage(home()),end=onStage(target);

    const step=clamp((t-runAt)/(duration-runAt))*hops;
    const i=Math.min(hops-1,Math.floor(step)), a=i?route(points[i]):origin, b=i===hops-1?end:route(points[i+1]);
    const f=step-i,u=.6*f+.4*ease(f);
    const back=clamp((after-280)/1120), v=ease(back);
    const dir=b.x>a.x?1:-1;
    let x=lerp(a.x,b.x,u), y=lerp(a.y,b.y,u)-Math.min(.049,45/stage.clientHeight)*Math.sin(Math.PI*f);
    let scale=.58+.42*ease(clamp(t/640))-.065*Math.sin(Math.PI*clamp((t-960)/190));
    if(after>=0){
      x=lerp(end.x,origin.x,v)+.035*Math.sin(back*12)*Math.sin(back*Math.PI);
      y=lerp(end.y,origin.y,v)-.08*Math.sin(Math.PI*v)+.012*Math.sin(after*.017)*(1-v);
      scale=1+.23*Math.sin(Math.PI*clamp(after/240))-.43*v;
    }else y+=.007*Math.sin(t*.048)*Math.sin(f*Math.PI);
    const w=stage.clientWidth,h=stage.clientHeight,s=Math.min(host.clientWidth*.00107,host.clientHeight*.00155,1.04)*scale;
    // Keep the eyes of the first row inside the court during the reveal.
    if(after<0 && i===0)y+=Math.max(0,100*s/h-origin.y)*(1-u);
    if(after<0 && step>0 && step<hops)y=Math.max(y,100*s/h);
    canvas.style.transform="translate("+(x*w-176*s)+"px,"+(y*h-176*s)+"px) scale("+s+")";
    const appear=ease(clamp((t-50)/450))*clamp((1-back)*4);
    if(model)model.move(x*w,y*h,s,t,after,dir,appear,ease(clamp((t-450)/450)),ease(clamp((t-runAt)/115)));
    paint(t,after,dir,appear);
  }
  function land(){
    const start=performance.now();
    function drift(now){
      if(!alive)return;
      if(now-start>=1400 || !host.offsetParent){close();return}
      render(duration,Math.max(0,now-start));
      requestAnimationFrame(drift);
    }
    drift(start);
  }
  return {destination:()=>target,render,land};
}
