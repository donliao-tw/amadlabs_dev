"use strict";

/* 骨架投影成發光區域。距離以模型單位量測，氣流從四肢和軀幹向外飄散。
   每次抽號換一組亂數起點，同一段演出沿著時間連續取樣。 */
function createCoachAura(actors) {
  const joints = ["Hips","Spine2","Head","LeftForeArm","LeftHand","RightForeArm",
    "RightHand","LeftLeg","LeftFoot","RightLeg","RightFoot"];
  const points = joints.map(() => new THREE.Vector2());
  const position = new THREE.Vector3();
  const uniforms = {
    joints: {value:points}, clock: {value:0}, seed: {value:0},
    power: {value:0}, kind: {value:0}, tint: {value:new THREE.Color()},
    light: {value:new THREE.Color()}
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.8,5.6),new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform vec2 joints[11];
      uniform float clock,seed,power;
      uniform int kind;
      uniform vec3 tint,light;
      float hash(vec2 v){
        vec3 q=fract(v.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 v){
        vec2 a=floor(v), b=fract(v);
        b=b*b*(3.-2.*b);
        return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),
                   mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
      }
      float cloud(vec2 v){
        mat2 turn=mat2(1.65,-1.17,1.17,1.65);
        return .54*noise(v)+.27*noise(turn*v)+.13*noise(turn*turn*v)+.06*noise(8.*v);
      }
      float limb(vec2 q, vec2 a,vec2 b){
        vec2 ab=b-a;
        return length(q-a-ab*clamp(dot(q-a,ab)/max(.0001,dot(ab,ab)),0.,1.));
      }
      float body(vec2 q){
        float d=limb(q,joints[0],joints[1])-.22;
        d=min(d,length(q-joints[2]-vec2(0,.15))-.38);
        for(int i=3;i<11;i+=2){
          vec2 base=i<7?joints[1]:joints[0];
          float r=i<7?.085:.12;
          d=min(d,limb(q,base,joints[i])-r);
          d=min(d,limb(q,joints[i],joints[i+1])-r);
        }
        return d;
      }
      void main(){
        float t=clock;
        vec2 q=p;
        float d=body(q);
        if(d>1.48) discard;
        // 從下往上流動，越遠離身體，亂流的捲曲幅度越大。
        vec2 v=q*vec2(3.4,1.9)+seed;
        v.y-=t*2.9;
        if(kind==1) v.x+=1.45*sin(q.y*4.-t*5.);
        if(kind==2) v=floor(v*7.)/7.;
        if(kind==3) v+=vec2(sin(q.y*4.+t*3.),cos(4.*q.x+t*2.));
        if(kind==4) v.x+=noise(vec2(p.y*13.,floor(t*10.)))*1.15;
        if(kind==5) v.y+=1.4*sin(p.x*3.-t*4.);
        if(kind==6) v.x+=.72*cos(t*3.+q.y*3.);
        float warp=cloud(v*.69+vec2(0,t*.72))-.5;
        float detail=cloud(v+vec2(warp*3.,t*.3));
        float curl=(detail-.48)*.56+warp*.44;
        // 局部熱流向外擴張。第二層較快，邊緣剝離的光絲隨渦流消散。
        float side=sign(q.x);
        vec2 jet=vec2(abs(q.x)*3.8-q.y*1.8,q.y*.86-t*2.25)+seed+side*17.;
        if(kind==1) jet.x+=sin(q.y*4.-t*3.)*1.4;
        if(kind==2) jet.x=floor(jet.x*4.)*.25;
        if(kind==3) jet.x+=cos(t*3.+q.y*6.)*.65;
        if(kind==4) jet.x+=floor(warp*12.)*.41;
        if(kind==5) jet.x+=sin(4.*q.x+q.y*2.-t*4.);
        if(kind==6) jet.y+=cos(q.x*6.+t*2.)*.33;
        float plumeNoise=cloud(jet+vec2(warp*1.6,detail));
        float jetEdge=d*.54+.37-(plumeNoise+curl*.44);
        float haze=1.-smoothstep(-.38,.05,jetEdge);
        float arc=1.-smoothstep(.0,.033,abs(jetEdge+.06));
        float jetMask=smoothstep(.04,.28,d)*(1.-smoothstep(.68,1.35,d));
        haze*=jetMask;
        arc*=jetMask;
        vec2 shift=vec2(curl*.8+side*.08,.10+max(0.,curl)*2.35);
        float edge=body(q-shift)-.15*power;
        float plume=exp(-max(d,0.)*2.3);
        float flame=1.-smoothstep(-.02,.24,edge-curl*.8);
        float streak=abs(edge-curl*1.32);
        float strand=1.-smoothstep(.008,.065,streak);
        float halo=exp(-abs(edge)*6.);
        float energy=clamp(halo*.46+strand*.53+flame*.22+curl*.59+haze*.32+arc*.42,0.,1.);
        vec3 color=mix(tint*.55,tint,smoothstep(.0,.38,energy));
        color=mix(color,light,smoothstep(.42,.87,energy));
        color=mix(color,vec3(1.),smoothstep(.80,1.,energy)*.74);
        float alpha=clamp(plume*.55+flame*.55+strand*.86+halo*.26+haze*.92+arc*.74,0.,1.);
        alpha*=1.-smoothstep(.84,1.36,d);
        alpha*=1.-smoothstep(.86,1.,max(abs(p.x)/2.4,abs(p.y)/2.8));
        gl_FragColor=vec4(color,alpha*power);
        #include <colorspace_fragment>
      }`
  }));
  plane.visible=false;
  actors.add(plane);
  // 背光跟著身體走，也照亮模型本身的頭髮和衣袖。
  const rim = new THREE.PointLight(0xffffff, 0, 340, 2);
  actors.add(rim);

  // 較輕的碎光在氣流外緣脫離，各教練有不同的軌跡、形狀。
  const sparks = new THREE.BufferGeometry();
  const attrs = new Float32Array(90*3);
  for(let i=0;i<attrs.length;i++) attrs[i]=Math.random();
  sparks.setAttribute("position",new THREE.BufferAttribute(attrs,3));
  const dust = new THREE.Points(sparks,new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform vec2 joints[11];
      uniform float clock,seed,power;
      uniform int kind;
      varying float life,spin;
      void main() {
        float a=fract(position.x+seed+clock*(.56+.86*position.y));
        float side=fract(position.z*17.)>.5?1.:-1.;
        float theta=position.x*51.+seed;
        vec2 q=joints[int(position.y*10.99)];
        q.x+=side*(.1+a*(.4+abs(sin(theta)))+.14*sin(a*7.+theta));
        q.y+=a*(.5+1.4*position.x)+.17*cos(a*5.+theta);
        if(kind==5) q.y-=1.7*a*a;
        if(kind==6) q.y+=.31*sin(theta+a*5.);
        if(kind==1) q.x+=.35*sin(a*6.+theta);
        life=sin(3.14159*a)*power;
        spin=theta+clock*3.;
        gl_PointSize=(7.+17.*position.z)*life+1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,0.,1.);
      }`,
    fragmentShader:`
      varying float life,spin;
      uniform vec3 light,tint;
      uniform int kind;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        float a=kind==0?.34:spin;
        q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
        float r=length(q*vec2(3.,1.));
        if(kind==1) r=length(q*vec2(5.,1.));
        if(kind==2) r=abs(q.x)*2.3+abs(q.y);
        if(kind==3) r=min(length(q*vec2(5.,1.)),length(q*vec2(1.,5.)));
        if(kind==4) r=abs(q.x+.27*sign(q.y))*4.+abs(q.y);
        if(kind==5) r=length(q*vec2(1.4,1.));
        if(kind==6) r=length(q*vec2(1.6,1.))+.24*step(.4,q.y)*exp(-abs(q.x)*9.);
        vec3 c=mix(light,tint,smoothstep(.15,.8,r));
        gl_FragColor=vec4(mix(vec3(1.),c,smoothstep(.05,.44,r)),life*(1.-smoothstep(.32,1.,r)));
        #include <colorspace_fragment>
      }`
  }));
  dust.frustumCulled=false;
  plane.add(dust);

  return {
    start(index, palette) {
      uniforms.kind.value=index;
      rim.color.setHex(palette[1]);
      uniforms.tint.value.setHex(palette[0]);
      uniforms.light.value.setHex(palette[1]);
      uniforms.seed.value=Math.random()*100;
    },
    update(player,elapsed,opacity) {
      plane.visible=opacity>0;
      if(!plane.visible)return;
      const bones=player.model && player.model.bones;
      const scale=player.root.scale.x;
      if(bones) bones.Hips.getWorldPosition(position);
      else position.copy(player.root.position).y+=scale;
      plane.position.set(position.x,position.y,-200);
      plane.scale.setScalar(scale);
      rim.position.set(plane.position.x-65,plane.position.y+88,player.root.position.z-72);
      rim.intensity=opacity*(10500+2100*Math.sin(elapsed*.016));
      joints.forEach((name,i)=>{
        if(bones && bones[name]){
          bones[name].getWorldPosition(position);
          points[i].set((position.x-plane.position.x)/scale,(position.y-plane.position.y)/scale);
        }else points[i].set(0,i===2?.68:i>=7?-.9:0);
      });
      uniforms.power.value=opacity;
      uniforms.clock.value=elapsed/1000;
    },
    hide(){plane.visible=false;rim.intensity=0}
  };
}

// 待機效果使用簡單的半透明流線，跟著腳底縮放，不需要逐幀重繪貼圖。
function createStandby(actors, coach, index, shadowMap) {
  const shadow = new THREE.Sprite(new THREE.SpriteMaterial({
    map:shadowMap, transparent:true, depthWrite:false
  }));
  shadow.renderOrder=-3;
  actors.add(shadow);
  const breeze = new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.8),new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{time:{value:0},intensity:{value:0},tint:{value:new THREE.Color(coach.color)},light:{value:new THREE.Color(coach.light)}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float time,intensity;
      uniform vec3 tint,light;
      void main(){
        float u=p.y+1.17;
        float edge=smoothstep(.0,.35,u)*(1.-smoothstep(1.6,2.42,u));
        float haze=exp(-dot(p*vec2(2.,1.),p*vec2(2.,1.)));
        float glow=0.;
        for(int i=0;i<3;i++){
          float phase=float(i)*2.094-time*2.3+u*3.55;
          float radius=.58+.11*sin(u*4.+time+float(i))+.055*sin(u*7.-time*1.5);
          float d=abs(p.x-radius*sin(phase));
          float line=exp(-d*34.)+.21*exp(-d*7.);
          glow+=line*pow(.52+.48*sin(phase+time*3.1),2.);
        }
        vec3 col=mix(tint,light,clamp(glow*.85+.24,0.,1.));
        gl_FragColor=vec4(col,edge*intensity*(.26*haze+.73*glow));
        #include <colorspace_fragment>
      }`
  }));
  breeze.renderOrder=-2;
  actors.add(breeze);
  return function (root,ground,hover,t,still,active){
    const s=root.scale.x;
    const distance=Math.max(0,root.position.y-ground);
    const scale=s*(1+.34*Math.min(1,distance/150));
    shadow.position.set(root.position.x,ground-1,-260);
    shadow.scale.set(1.65*scale,.40*scale,1);
    shadow.material.opacity=.75/(1+distance/130);
    breeze.visible=!active && !still;
    if(!breeze.visible)return;
    breeze.position.set(root.position.x,root.position.y+1.06*s,-180);
    breeze.scale.setScalar(s);
    breeze.material.uniforms.time.value=t*.001+index*1.64;
    breeze.material.uniforms.intensity.value=.64+.35*hover;
  };
}

// 羽球局部座標中，y=0 是羽毛末端，y=1 是拖尾盡頭。
function createShuttleWake(trail) {
  const palette={
    tint:{value:new THREE.Color()},light:{value:new THREE.Color()},
    phase:{value:0}, strength:{value:1}, spread:{value:1}
  };
  const wake=new THREE.Group();
  trail.add(wake);
  const core=new THREE.CylinderGeometry(.012,.32,1,24,1,true);
  core.translate(0,.5,0);
  const light=new THREE.Mesh(core,new THREE.ShaderMaterial({
    uniforms:palette,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform vec3 tint,light;
      uniform float phase,strength;
      void main(){
        float twist=.5+.5*sin(18.84956*v.x+v.y*14.-phase*2.);
        vec3 col=mix(tint,light,twist);
        col=mix(col,vec3(1.),.82*(1.-v.y));
        gl_FragColor=vec4(col,strength*(1.-v.y*v.y));
        #include <colorspace_fragment>
      }`
  }));
  light.renderOrder=2;
  wake.add(light);
  const g=new THREE.BufferGeometry(), seeds=new Float32Array(105*3);
  for(let i=0;i<seeds.length;i++)seeds[i]=Math.random();
  g.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const sparks=new THREE.Points(g,new THREE.ShaderMaterial({
    uniforms:palette,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float phase,strength,spread;
      varying float intensity,kind;
      void main(){
        float u=.06+.94*fract(position.y+.068*phase);
        float a=6.283*position.x+u*5.+phase*.45;
        float r=(.16+(.25+position.z)*sqrt(u)*.72)*spread;
        vec3 pos=vec3(cos(a)*r,u,sin(a)*r);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        intensity=strength*pow(1.-u,.65)*smoothstep(.04,.22,u);
        kind=position.z;
        gl_PointSize=(4.+18.*pow(kind,4.))*intensity*17./max(6.,gl_Position.w);
      }`,
    fragmentShader:`
      uniform vec3 tint,light;
      varying float intensity,kind;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float r=length(p);
        float star=max(0.,1.-min(p.x,p.y)*9.)*(1.-r);
        float a=(1.-smoothstep(.04,1.,r))*.72+star;
        vec3 base=mix(tint,light,kind);
        gl_FragColor=vec4(mix(base,vec3(1.),max(0.,1.-r*3.)),a*intensity);
        #include <colorspace_fragment>
      }`
  }));
  sparks.frustumCulled=false;
  sparks.renderOrder=3;
  wake.add(sparks);
  return function(flow,t,opacity){
    palette.tint.value.setHex(flow[0]);
    palette.light.value.setHex(flow[1]);
    palette.phase.value=t*.012*flow[3];
    palette.strength.value=opacity;
    palette.spread.value=1+(1-opacity)*.85;
  };
}
