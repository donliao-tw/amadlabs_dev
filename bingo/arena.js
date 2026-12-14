"use strict";
// The HUD uses the same orthographic space as the coaches. Its DOM controls
// remain the source of truth for hit targets and keyboard navigation.
function arenaHUD(scene, texture, offset, coaches) {
  const root=new THREE.Group();
  scene.add(root);
  const unit=new THREE.PlaneGeometry(1,1);
  const glass=["#3199b8","#073759","#06335a","#5cffff"];
  const green=["#defe9e","#41bb3c","#2d8b1d","#c0ff72"];
  const coral=["#ffdfaa","#ff594e","#e02c58","#ff9f9b"];
  let key="";
  function surface(x,y,w,h,map,z){
    const m=new THREE.Mesh(unit,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    m.scale.set(w,h,1); m.position.set(x,y,z);m.renderOrder=-20+z/100;
    root.add(m);
  }
  function panel(r,palette=glass,opacity=.73,cut=16,z=-600){
    const {x,y,w,h}=r;
    const c=Math.min(cut,w*.23,h*.27), pad=19;
    const pts=[[c,0],[w-c,0],[w,c],[w,h-c],[w-c,h],[c,h],[0,h-c],[0,c]];
    const shape=new THREE.Shape(pts.map(([a,b])=>new THREE.Vector2(a-w/2,b-h/2)));
    const edge=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:5,bevelSegments:2,bevelSize:2,bevelThickness:2}),
      new THREE.MeshPhongMaterial({color:palette[3],transparent:true,opacity:.34,depthWrite:false,shininess:95}));
    edge.position.set(x,y-3,z-9);edge.renderOrder=-30;
    root.add(edge);
    const map=texture(w+2*pad,h+2*pad,g=>{
      g.translate(pad,pad);
      g.beginPath();pts.forEach(([a,b])=>g.lineTo(a,b));g.closePath();
      const grad=g.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,palette[0]);grad.addColorStop(.46,palette[1]);grad.addColorStop(1,palette[2]);
      g.globalAlpha=opacity;g.fillStyle=grad;g.fill();g.globalAlpha=1;
      g.shadowColor=palette[3];g.shadowBlur=12;g.strokeStyle=palette[3];g.lineWidth=3;g.stroke();g.stroke();
      g.shadowBlur=0;g.save();g.clip();
      const gloss=g.createLinearGradient(0,0,w*.32,h);
      gloss.addColorStop(0,"#ffffff50");gloss.addColorStop(.48,"#ffffff0a");gloss.addColorStop(.49,"#ffffff00");
      g.fillStyle=gloss;g.fillRect(0,0,w,h);
      g.strokeStyle="#ffffff90";g.lineWidth=1.5;g.translate(4,4);g.scale((w-8)/w,(h-8)/h);
      g.beginPath();pts.forEach(([a,b])=>g.lineTo(a,b));g.closePath();g.stroke();g.restore();
      if(h>88){
        g.strokeStyle="#8dffff75";g.lineWidth=2;
        for(const a of [11,17]){
          g.beginPath();g.moveTo(a,42);g.lineTo(a,a+c);g.lineTo(a+c,a);g.lineTo(56,a);g.stroke();
          g.beginPath();g.moveTo(w-a,h-42);g.lineTo(w-a,h-a-c);g.lineTo(w-a-c,h-a);g.lineTo(w-56,h-a);g.stroke();
        }
      }
      g.fillStyle="#edffff";g.fillRect(c+4,0,w*.19,2);g.fillRect(w*.64,h-2,w*.17,2);
      if(h>95){
        for(let i=0;i<3;i++){
          g.save();g.translate(w-c-24+i*7,h-8);g.transform(1,0,-.6,1,0,0);g.fillRect(0,0,4,6);g.restore();
        }
      }
    });
    surface(x,y,w+pad*2,h+pad*2,map,z);
  }
  function resize(w,h){
    const game=document.getElementById("game"), tall=w===1000;
    function rect(el){
      if(typeof el==="string")el=game.querySelector(el);
      const o=offset(el);
      return {x:o.x+el.clientWidth/2,y:h-o.y-el.clientHeight/2,w:el.clientWidth,h:el.clientHeight};
    }
    if(!game.querySelector(".history .label"))return;
    const check=[w,h,rect("#progress").w,rect(".stage-badge").x,rect(".main").w].join(",");
    if(check===key)return;
    key=check;
    for(const m of root.children){
      if(m.geometry!==unit)m.geometry.dispose();
      if(m.material.map)m.material.map.dispose();
      m.material.dispose();
    }
    root.clear();
    [".latest",".remain",".stages",".history","#progress","#musicBtn","[data-act=full]","[data-act=menu]"].forEach(s=>panel(rect(s)));
    if(!tall)panel(rect(".history .label"),glass,.82,13,-610);
    panel(rect(".stage-badge"),green,.97,23);
    panel(rect(".need"),["#339789","#005d52","#023f39","#5bffc8"],.9,13,-550);
    panel(rect("#drawBtn"),green,1,16,-540);
    panel(rect("#bingoBtn"),coral,1,16,-540);
    const ring=rect(".ball"),rad=ring.w*.49;
    const halo=texture(320,320,g=>{
      g.translate(160,160);
      for(const [r,color,blur,width] of [[146,"#52fcff",9,3],[129,"#ff3835",22,15],[129,"#ff7055",11,8],[129,"#fff5d9",4,5]]){
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.strokeStyle=color;g.lineWidth=width;g.shadowColor=color;g.shadowBlur=blur;g.stroke();
      }
    });
    surface(ring.x,ring.y,rad*2.47,rad*2.47,halo,-520);
    const circle=new THREE.Mesh(new THREE.TorusGeometry(rad,2,8,80),new THREE.MeshPhongMaterial({color:0xff9988,emissive:0xff4837}));
    circle.position.set(ring.x,ring.y,-517);root.add(circle);
    game.querySelectorAll(".coach").forEach((el,i)=>{
      const r=rect(el),color=coaches[i].light;
      const pool=texture(128,128,g=>{
        const grad=g.createRadialGradient(64,64,0,64,64,64);
        grad.addColorStop(0,color+"bd");grad.addColorStop(.48,color+"66");grad.addColorStop(1,color+"00");
        g.fillStyle=grad;g.fillRect(0,0,128,128);
      });
      surface(r.x,r.y-r.h/2+89,114,176,pool,-490);
      const glow=texture(240,122,g=>{
        g.translate(120,61);g.shadowBlur=22;g.shadowColor=color;
        g.beginPath();g.ellipse(0,0,85,34,0,0,2*Math.PI);g.fillStyle=coaches[i].color;g.fill();
        g.lineWidth=7;g.strokeStyle=color;g.stroke();g.stroke();
        g.strokeStyle="white";g.lineWidth=2;g.stroke();
      });
      surface(r.x,r.y-r.h/2+20,130,66,glow,-470);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(46,1.8,6,48),new THREE.MeshBasicMaterial({color}));
      ring.scale.y=.4;ring.position.set(r.x,r.y-r.h/2+20,-468);
      root.add(ring);
    });
  }
  return resize;
}

function arenaLights(scene,box,texture){
  const bloom=texture(128,128,g=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,"#ffffe3");grad.addColorStop(.2,"#ffdc9290");grad.addColorStop(1,"#ffce7a00");
    g.fillStyle=grad;g.fillRect(0,0,128,128);
  });
  const light=new THREE.MeshBasicMaterial({color:0xfff9da});
  const shine=new THREE.SpriteMaterial({map:bloom,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false});
  box(30,.3,30,0x344865,0,10.7,-2);
  for(let z=-10;z<=10;z+=4)box(24,.23,.2,0x223550,0,10.35,z);
  for(let x=-12;x<=12;x+=3){
    box(.19,.33,26,0x42536a,x,10.24,0);
    for(let z=-8;z<=8;z+=6){
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(.44,.1,3),light);
      lamp.position.set(x,10,z);scene.add(lamp);
    }
  }
  for(const side of [-1,1]){
    for(const z of [-7,-1]){
      const x=side*9.15;
      box(1.38,.85,.45,0x172b42,x,9.45,z);
      for(let i=-1;i<=1;i++)for(const y of [9.25,9.65]){
        const lamp=new THREE.Mesh(new THREE.SphereGeometry(.135,10,8),light);
        lamp.position.set(x+i*.44,y,z+.24);scene.add(lamp);
      }
      const glow=new THREE.Sprite(shine);glow.scale.set(5,4,1);glow.position.set(x,9.45,z+.47);scene.add(glow);
    }
    for(let i=0;i<4;i++){
      const flag=texture(120,230,g=>{
        g.fillStyle=["#bf528f","#2d9ed5","#42bda4","#9266be"][i];
        g.beginPath();g.moveTo(0,0);g.lineTo(120,0);g.lineTo(120,193);g.lineTo(60,230);g.lineTo(0,193);g.fill();
        g.translate(60,120);g.rotate(.55);g.fillStyle="#ffffef";
        for(let j=-2;j<=2;j++){g.beginPath();g.ellipse(j*10,-20,6,28,-j*.19,0,6.29);g.fill()}
        g.fillRect(-15,10,30,6);g.beginPath();g.arc(0,19,14,0,Math.PI);g.fill();
      });
      const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.28,2.6),new THREE.MeshBasicMaterial({map:flag,alphaTest:.3}));
      banner.position.set(side*10.9,8.42,-9+i*3.8);banner.rotation.y=-side*.5;scene.add(banner);
    }
  }
}
