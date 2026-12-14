"use strict";
// 以 60 × 80 為單位的圓體數字。內圈由獨立路徑挖空，字面、倒角和側壁共用模型。
function makeDigits(){
  const paths=[
    "M0 40 Q28 40 28 0 Q28 -40 0 -40 Q-28 -40 -28 0 Q-28 40 0 40",
    "M-23 26 L-4 39 L12 39 L12 -23 L25 -23 L25 -38 L-24 -38 L-24 -23 L-7 -23 L-7 17 L-23 9",
    "M-28 16 Q-27 40 1 40 Q28 40 28 17 Q28 3 8 -11 L-6 -22 L28 -22 L28 -38 L-28 -38 L-28 -25 Q-27 -15 -6 1 Q10 12 10 18 Q10 25 1 25 Q-10 25 -10 14",
    "M-26 18 Q-24 40 0 40 Q26 40 26 20 Q26 6 15 2 Q29 -2 29 -17 Q29 -40 0 -40 Q-26 -40 -28 -17 L-10 -15 Q-9 -25 1 -25 Q11 -25 11 -16 Q11 -6 -6 -6 L-6 8 Q9 8 9 17 Q9 25 0 25 Q-8 25 -9 16",
    "M5 39 L22 39 L22 -7 L30 -7 L30 -22 L22 -22 L22 -38 L5 -38 L5 -22 L-30 -22 L-30 -7",
    "M-22 39 L24 39 L24 23 L-7 23 L-9 10 Q-4 14 6 14 Q28 14 28 -12 Q28 -40 0 -40 Q-24 -40 -28 -19 L-10 -16 Q-7 -25 0 -25 Q10 -25 10 -12 Q10 0 0 0 Q-7 0 -10 -6 L-27 -4",
    "M26 20 L9 17 Q7 25 0 25 Q-10 25 -11 6 Q-6 13 6 13 Q28 13 28 -12 Q28 -40 0 -40 Q-29 -40 -29 -2 Q-29 40 0 40 Q22 40 26 20",
    "M-27 39 L28 39 L28 24 Q4 -3 3 -38 L-17 -38 Q-15 -4 8 22 L-27 22",
    "M0 40 Q26 40 26 19 Q26 7 15 2 Q29 -3 29 -17 Q29 -40 0 -40 Q-29 -40 -29 -17 Q-29 -3 -15 2 Q-26 7 -26 19 Q-26 40 0 40"
  ];
  function trace(text){
    const s=new THREE.Shape(), tokens=text.match(/[MLQ]|-?\d+/g);
    for(let i=0;i<tokens.length;){
      const cmd=tokens[i++],x=+tokens[i++],y=+tokens[i++];
      if(cmd==="Q")s.quadraticCurveTo(x,y,+tokens[i++],+tokens[i++]);
      else if(cmd==="M")s.moveTo(x,y);
      else s.lineTo(x,y);
    }
    s.closePath();return s;
  }
  const shapes=paths.map(trace);
  function hole(n,y,w,h){
    const p=new THREE.Path();p.absellipse(0,y,w,h,0,Math.PI*2,false);shapes[n].holes.push(p);
  }
  hole(0,0,10.5,25);hole(6,-13,10,12);hole(8,18,9,9);hole(8,-16,11,10);
  shapes[4].holes.push(trace("M5 -7 L5 16 L-12 -7"));
  const geometries=shapes.map(shape=>new THREE.ExtrudeGeometry(shape,{depth:12,curveSegments:8,bevelThickness:2,bevelSize:1.3,bevelSegments:2}));
  geometries.push(geometries[6].clone().rotateZ(Math.PI));
  return function(number,face,edge){
    const group=new THREE.Group();
    const symbols=String(number);
    Array.from(symbols).forEach((n,i)=>{
      const m=new THREE.Mesh(geometries[+n],[face,edge]);
      m.position.x=(i-(symbols.length-1)/2)*66;
      group.add(m);
    });
    return group;
  };
}

// 數字、眼球、鞋子和腿是獨立的立體零件。速度線、汗滴和星星由漫畫層繪製。
function numberActor(scene,number,digits,actorHeight){
  const root=new THREE.Group();
  scene.add(root);
  const sphere=new THREE.SphereGeometry(1,20,14);
  const bone=new THREE.CylinderGeometry(1,1,1,10);
  const plastic=(color,emissive=0)=>new THREE.MeshPhongMaterial({color,emissive,shininess:48,specular:0x555555});
  const white=plastic(0xffffff), ink=new THREE.MeshBasicMaterial({color:0x08203b});
  const red=plastic(0xf52e12), yellow=plastic(0xffbc02,0x6b2900);
  const body=digits(number,yellow,ink);
  root.add(body);
  function ball(parent,mat,x,y,z,w,h,d){
    const m=new THREE.Mesh(sphere,mat);
    m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  }
  const points=Array.from({length:60},(_,i)=>{
    const a=i*.25;return new THREE.Vector3(i*.22*Math.cos(a),i*.25*Math.sin(a),0);
  });
  const spiral=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),58,1.65,5,false);
  const pairs=[-1,1].map(side=>{
    const eye=new THREE.Group(),foot=new THREE.Group();
    root.add(eye,foot);
    ball(eye,ink,0,0,0,22,28,18);
    ball(eye,white,0,0,3,19,25,18);
    const pupil=ball(eye,ink,0,0,19,9,14,5);
    ball(pupil,white,.2,.35,.95,.28,.23,.28);
    const swirl=new THREE.Mesh(spiral,ink);
    swirl.position.z=23;eye.add(swirl);
    const brow=ball(eye,ink,0,31,5,15,3,4);
    brow.rotation.z=-side*.26;
    ball(foot,ink,0,-1,0,26,14,15);
    ball(foot,white,0,-4,2,24,9,14);
    ball(foot,red,0,2,3,24,10,14);
    const shin=new THREE.Mesh(bone,ink);root.add(shin);
    return {eye,pupil,swirl,foot,shin,side};
  });
  const axis=new THREE.Vector3(0,1,0),delta=new THREE.Vector3();
  return {
    move(x,y,s,t,after,dir,appear,legs,dash){
      const dizzy=after>=0, spin=(t-1150)*.024;
      // Keep the entire runner behind the coaches, rackets and aura (-200).
      root.position.set(x,actorHeight()-y,-340);
      root.scale.setScalar(s);
      root.rotation.z=dizzy?-.34*Math.sin(after*.012):-dir*.13*dash;
      body.rotation.y=dizzy ? .45*Math.sin(after*.009):dir*.26*dash;
      body.rotation.x=.12;
      for(const {eye,pupil,swirl,foot,shin,side} of pairs){
        eye.visible=appear>.01;
        eye.scale.set(.65+.35*appear,appear,appear);
        eye.position.set(side*20,32+23*appear,14);
        pupil.visible=!dizzy;pupil.position.x=dir*7;
        swirl.visible=dizzy;swirl.rotation.z=after*.011;
        foot.visible=shin.visible=!dizzy && legs>.01;
        if(!foot.visible)continue;
        const fx=side*(22*(1-dash)+50*Math.cos(spin)*dash)*dir;
        const fy=-(32+48*legs)*(1-dash)-(65+side*30*Math.sin(spin))*dash;
        foot.position.set(fx,fy,side*10-6);
        foot.scale.setScalar(legs);foot.rotation.z=-dir*side*Math.sin(spin)*dash*.52;
        shin.position.set(side*dir*14,-25,-7);
        delta.subVectors(foot.position,shin.position);
        shin.position.addScaledVector(delta,.5);
        shin.scale.set(5,delta.length(),5);
        shin.quaternion.setFromUnitVectors(axis,delta.normalize());
      }
    },
    dispose(){
      scene.remove(root);
      for(const resource of [spiral,sphere,bone,white,ink,red,yellow])resource.dispose();
    }
  };
}
