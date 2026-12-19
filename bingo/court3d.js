/* 3D 球館：5×5 號碼牌浮在遠端半場上空；七位教練站在下方按鈕上待命，
   抽號時跳進球場，把羽球殺到號碼上。createCourt 失敗時回傳 null，主程式改用平面號碼表。

   兩層畫布共用同一個版面座標：
   court  球場、號碼、羽球（透視鏡頭），延伸到整座場館
   actors 教練、逃跑數字與資訊板（平行投影，單位＝版面像素） */
"use strict";
function createCourt(host, actorHost, coaches) {
  if (!window.THREE) return null;
  var renderer, actorRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    actorRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) { return null; }
  var W = 1600, H = 900, AW = 1600, AH = 900;      // 版面像素
  var ratio = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
  renderer.setPixelRatio(ratio);
  renderer.setSize(W, H);
  host.appendChild(renderer.domElement);
  actorRenderer.setPixelRatio(ratio);
  actorRenderer.setSize(AW, AH);
  actorHost.appendChild(actorRenderer.domElement);

  var projected = false;
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(37, W / H, 0.1, 100);
  camera.position.set(0, 7, 18);
  camera.lookAt(0, 2.65, -2);
  camera.updateMatrixWorld();
  function lights(target) {
    target.add(new THREE.HemisphereLight(0xffffff, 0x9fb0c4, 2.2));
    var sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(4, 10, 6);
    target.add(sun);
  }
  lights(scene);
  function mat(color) { return new THREE.MeshLambertMaterial({ color: color }); }
  function box(w, h, d, color, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y, z);
    (parent || scene).add(m);
    return m;
  }
  function canvasTexture(w, h, paint) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    paint(c.getContext("2d"));
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /* 球館：藍色地墊、灰色牆板與柱子、大窗、吸頂燈，彩旗留給餐會氣氛 */
  scene.background = new THREE.Color(0xdfe3e7);
  var NET_Z = .05, COURT_W = 12.2, COURT_L = 19.4;
  const surround=box(30, 0.2, 30, 0xffffff, 0, -0.12, -2);
  surround.material.map=canvasTexture(512,512,g=>{
    const glow=g.createRadialGradient(256,260,70,256,260,300);
    glow.addColorStop(0,"#2588e5");glow.addColorStop(.52,"#1469ba");glow.addColorStop(.72,"#0a4c99");glow.addColorStop(1,"#123c74");
    g.fillStyle=glow;g.fillRect(0,0,512,512);
  });                          // 藍色 PU 地面
  box(COURT_W + 1.6, 0.02, COURT_L + 1.6, 0x1d77c8, 0, -0.01, NET_Z); // 球場外圍緩衝區

  // 球場：綠底白線，比例照標準羽球場 (6.1 m × 13.4 m)
  var court = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W, COURT_L), new THREE.MeshLambertMaterial({
    map: canvasTexture(610, 1340, function (g) {
      const floor=g.createLinearGradient(0,0,0,1340);
      floor.addColorStop(0,"#0f674f");floor.addColorStop(.32,"#159058");floor.addColorStop(.71,"#158954");floor.addColorStop(1,"#086653");
      g.fillStyle = floor; g.fillRect(0, 0, 610, 1340);
      for(const x of [78,305,532]){
        const glint=g.createRadialGradient(x,840,0,x,840,255);
        glint.addColorStop(0,"#cfffff30");glint.addColorStop(1,"#e1ffff00");
        g.fillStyle=glint;g.fillRect(0,0,610,1340);
      }
      g.strokeStyle = "#ffffff"; g.lineWidth = 8;
      function line(x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      g.strokeRect(4, 4, 602, 1332);                                   // 雙打邊線、底線
      line(46, 0, 46, 1340); line(564, 0, 564, 1340);                   // 單打邊線
      [670 - 198, 670 + 198].forEach(function (y) { line(0, y, 610, y); }); // 前發球線
      [76, 1340 - 76].forEach(function (y) { line(0, y, 610, y); });     // 雙打後發球線
      line(305, 0, 305, 472); line(305, 868, 305, 1340);                // 中線
    })
  }));
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, 0.005, NET_Z);
  scene.add(court);

  // 牆：灰色牆板、深灰柱子、腰帶、上方大窗
  var WALL = 0xc8cddb, PILLAR = 0x788ba5, FRAME = 0x8696ad;
  var windowTex = canvasTexture(256, 256, function (g) {
    var sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#bae6ff"); sky.addColorStop(.76,"#f5fffe"); sky.addColorStop(1, "#c6dcd7");
    g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#77869b";
    [0, 84, 168, 248].forEach(function (x) { g.fillRect(x, 0, 8, 256); });
    [0, 124, 248].forEach(function (y) { g.fillRect(0, y, 256, 8); });
  });
  function windowPane(w, h) {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: windowTex }));
  }
  var BACK = -11, SIDE = 12;
  box(30, 13, 0.3, WALL, 0, 6.3, BACK);
  box(30, 1.2, 0.12, 0x2f5f9e, 0, 0.6, BACK + 0.2);                    // 藍色踢腳
  box(30, 0.5, 0.12, FRAME, 0, 2.2, BACK + 0.2);                      // 牆板接縫
  box(30, 0.08, 0.1, PILLAR, 0, 4.6, BACK + 0.2);
  for (var bx = -13.5; bx <= 13.5; bx += 4.5) box(0.6, 13, 0.35, PILLAR, bx, 6.3, BACK + 0.2);
  for (var wx = -11.25; wx <= 11.25; wx += 4.5) {
    if (Math.abs(wx) < 3) continue;                                    // 中間留白，號碼牌背後不要太花
    var pane = windowPane(3, 2.8); pane.position.set(wx, 7.4, BACK + 0.17); scene.add(pane);
  }
  [-1, 1].forEach(function (s) {
    var x = s * SIDE;
    box(0.3, 13, 30, WALL, x, 6.3, -2);
    box(0.12, 0.5, 30, FRAME, x - s * 0.2, 2.2, -2);
    box(0.12, 1.2, 30, 0x2f5f9e, x - s * 0.2, 0.6, -2);
    for (var pz = -10; pz <= 6; pz += 4) box(0.35, 13, 0.6, PILLAR, x - s * 0.2, 6.3, pz);
    for (var wz = -8; wz <= 4; wz += 4) {
      var side = windowPane(3, 3.4);
      side.rotation.y = -s * Math.PI / 2;
      side.position.set(x - s * 0.17, 6.6, wz);
      scene.add(side);
    }
  });
  arenaLights(scene,box,canvasTexture);

  // 球網：藍色網柱＋配重底座、黑色網目、白色網帶
  var NET_H = 1.45, NET_W = COURT_W + 0.6;
  [-1, 1].forEach(function (s) {
    var x = s * (NET_W / 2);
    box(0.16, NET_H + 0.05, 0.16, 0x1f4fa0, x, (NET_H + 0.05) / 2, NET_Z);
    box(0.6, 0.22, 0.75, 0x1f4fa0, x + s * 0.12, 0.11, NET_Z);
  });
  var netTex = canvasTexture(1024, 128, function (g) {
    g.strokeStyle = "rgba(25, 30, 36, 0.75)"; g.lineWidth = 1.5;
    for (var x = 0; x <= 1024; x += 8) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, 128); g.stroke(); }
    for (var y = 18; y <= 128; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 1024, 18);
  });
  var net = new THREE.Mesh(new THREE.PlaneGeometry(NET_W - 0.16, 0.8),
    new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  net.position.set(0, NET_H - 0.4, NET_Z);
  scene.add(net);

  var LOOK = { off: "#ffffff", on: "#a7ffe2", last: "#fff363" };
  function rounded(g, x, y, w, h, radius, color) {
    g.beginPath(); g.roundRect(x, y, w, h, radius); g.fillStyle = color; g.fill();
  }
  function numberTexture(look) {
    return canvasTexture(256, 160, function (g) {
      const hot=look===LOOK.last,used=look===LOOK.on;
      const edge=hot?"#ffcb55":used?"#69ffbe":"#70ffff";
      const glass=g.createLinearGradient(0,0,0,160);
      glass.addColorStop(0,hot?"#ff9c3c":used?"#1f907f":"#359bdf");
      glass.addColorStop(.55,hot?"#e9461b":used?"#075a59":"#095599");
      glass.addColorStop(1,hot?"#aa3027":used?"#0a7974":"#1276b9");
      g.shadowColor=edge;g.shadowBlur=12;
      g.globalAlpha=.73;rounded(g,10,9,236,142,27,glass);g.globalAlpha=1;
      g.lineWidth=5;g.strokeStyle=edge;g.stroke();
      g.lineWidth=2;g.strokeStyle="#caffff";g.stroke();
      g.fillStyle="white";g.fillRect(39,8,41,4);g.fillRect(163,149,44,4);
      g.shadowBlur=0;g.strokeStyle="#144a50";
      if (look === LOOK.on) {
        g.lineCap="round";
        g.beginPath(); g.moveTo(208, 32); g.lineTo(218, 42); g.lineTo(239, 17);
        g.lineWidth=16;g.stroke();g.strokeStyle="#85ffca";g.lineWidth=8;g.stroke();
      }
    });
  }
  const digits=makeDigits();
  const edgeMaterial=new THREE.MeshBasicMaterial({color:0x0c466d,transparent:true,depthTest:false,depthWrite:false});
  const faces={};
  const textures={};
  for(const k of Object.keys(LOOK)){
    faces[k]=new THREE.MeshBasicMaterial({color:LOOK[k],transparent:true,depthTest:false,depthWrite:false});
    textures[k]=numberTexture(LOOK[k]);
  }
  var tiles = [];
  var TILT = -0.14;
  var tileGeo = new THREE.PlaneGeometry(2.22,1.37);
  const outline = new THREE.Shape();
  outline.moveTo(-.84,-.6);outline.lineTo(.84,-.6);outline.quadraticCurveTo(1.01,-.6,1.01,-.42);
  outline.lineTo(1.01,.42);outline.quadraticCurveTo(1.01,.6,.84,.6);
  outline.lineTo(-.84,.6);outline.quadraticCurveTo(-1.01,.6,-1.01,.42);
  outline.lineTo(-1.01,-.42);outline.quadraticCurveTo(-1.01,-.6,-.84,-.6);
  const slab=new THREE.ExtrudeGeometry(outline,{depth:.09,bevelSize:.035,bevelThickness:.036,bevelSegments:3});
  const acrylic=new THREE.MeshPhongMaterial({color:0x12b8ff,emissive:0x00557b,transparent:true,opacity:.36,depthWrite:false,depthTest:false});
  for (var n = 1; n <= 25; n++) {
    var top = new THREE.MeshBasicMaterial({ map: textures.off, transparent:true, depthWrite:false,depthTest:false });
    var tile = new THREE.Mesh(tileGeo,top);
    var home = new THREE.Vector3();
    var body=new THREE.Mesh(slab,acrylic);
    body.position.z=-.145;
    tile.add(body);
    const glyph=digits(n,faces.off,edgeMaterial);
    glyph.position.z=.04;glyph.scale.setScalar(.009);
    glyph.children.forEach(m=>m.renderOrder=2);
    tile.add(glyph);
    tile.renderOrder=1;
    tile.rotation.x=TILT;
    tile.userData = { glyph: glyph, top: top, state: "off", home: home };
    scene.add(tile);
    tiles.push(tile);
  }

  /* 羽球：原點是黑色球頭，羽毛往 +y 張開成一圈 */
  var shuttle = new THREE.Group();
  var corkMat = mat(0x1c1c1c);
  var corkTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 20), corkMat);
  corkTop.position.y = 0.06;
  shuttle.add(corkTop);
  var corkCap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), corkMat);
  corkCap.rotation.x = Math.PI;                // 球頭底部圓弧
  shuttle.add(corkCap);
  // 單片羽毛：根部窄、尾端寬且圓
  var vane = new THREE.Shape();
  vane.moveTo(-0.018, 0);
  vane.lineTo(-0.07, 0.36);
  vane.quadraticCurveTo(-0.075, 0.5, 0, 0.52);
  vane.quadraticCurveTo(0.075, 0.5, 0.07, 0.36);
  vane.lineTo(0.018, 0);
  var vaneGeo = new THREE.ShapeGeometry(vane, 6);
  var featherMat = new THREE.MeshLambertMaterial({ color: 0xfbfaf4, side: THREE.DoubleSide, transparent: true, opacity: 0.94 });
  var shaftMat = new THREE.MeshLambertMaterial({ color: 0xcfc8b8 });
  var BASE_Y = 0.12, BASE_R = 0.12, LEN = 0.52, FLARE = 0.42;   // FLARE：羽毛往外張的角度
  for (var fq = 0; fq < 16; fq++) {
    var slot16 = new THREE.Group();
    slot16.rotation.y = fq / 16 * Math.PI * 2;
    var feather = new THREE.Group();
    feather.position.set(0, BASE_Y, BASE_R);
    feather.rotation.set(FLARE, 0, 0.12);      // 往外張，再稍微斜一點讓羽毛互相疊
    feather.add(new THREE.Mesh(vaneGeo, featherMat));
    var shaft = new THREE.Mesh(new THREE.BoxGeometry(0.012, LEN, 0.012), shaftMat);
    shaft.position.y = LEN / 2;
    feather.add(shaft);
    slot16.add(feather);
    shuttle.add(slot16);
  }
  [0.24, 0.33].forEach(function (y) {          // 綁線
    var r = BASE_R + (y - BASE_Y) * Math.tan(FLARE);
    var thread = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 32), mat(0x2c2a24));
    thread.rotation.x = Math.PI / 2;
    thread.position.y = y;
    shuttle.add(thread);
  });
  shuttle.visible = false;
  shuttle.scale.setScalar(0.7);
  scene.add(shuttle);

  // 各教練的主色、輔色、氣流股數、旋轉速度、圈數與波動幅度。
  // 場上以球員高度為單位，球尾沿羽球的局部 +Y 軸延伸。
  var flows = {
    王: [0xff4011, 0xffb32c, 3, 1.2, 0.96, 0.07],
    林: [0x009d61, 0x71ffba, 4, 1.6, 1.25, 0.02],
    陳: [0x1574df, 0x8cffff, 3, -0.9, 0.72, 0.04],
    蕭: [0x7d31ed, 0xf0a3ff, 4, -1.3, 1.15, 0.06],
    黃: [0xf58200, 0xffef45, 3, 1.7, 0.86, 0.14],
    劉: [0x0066b7, 0x1feced, 3, -1.1, 1.48, 0.08],
    鄭: [0xe72575, 0xffabda, 4, 0.9, 1.03, 0.045]
  };
  var flow, steps = 56;
  // 羽球拖尾的柔光邊緣包住亮芯。
  var wisp = canvasTexture(128, 8, function (g) {
    var gradient = g.createLinearGradient(0, 0, 128, 0);
    [0, 0.1, 0.3, 0.7, 0.95, 1, 0.75, 0.4, 0.18, 0.05, 0].forEach(function (a, i) {
      gradient.addColorStop(i / 10, "rgba(255,255,255," + a + ")");
    });
    g.fillStyle = gradient;
    g.fillRect(0, 0, 128, 8);
  });
  var flowUV = [];
  for (var k = 0; k <= steps; k++) flowUV.push(0, k / steps, 1, k / steps);
  function ribbonGroup(parent) {
    var group = new THREE.Group();
    for (var i = 0; i < 4; i++) {
      var geo = new THREE.BufferGeometry(), indices = [];
      var coords = new THREE.BufferAttribute(new Float32Array((steps + 1) * 6), 3);
      coords.setUsage(THREE.DynamicDrawUsage);
      for (var j = 0; j < steps; j++) {
        var v = j * 2;
        indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
      geo.setIndex(indices);
      geo.setAttribute("position", coords);
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(flowUV, 2));
      var ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: wisp,
        transparent: true, depthWrite: false, side: THREE.DoubleSide
      }));
      ribbon.frustumCulled = false;
      group.add(ribbon);
    }
    group.visible = false;
    parent.add(group);
    return group;
  }
  var trail = ribbonGroup(scene);
  var strands = trail.children.slice();
  var wake = createShuttleWake(trail);
  var trailAxis = new THREE.Vector3(0, 1, 0);
  var trailStart = new THREE.Vector3(), trailEnd = new THREE.Vector3();
  function paintFlow(group, time, opacity) {
    group.visible = !quick && opacity > 0;
    if (!group.visible) return;
    var phase = time * 0.005 * flow[3];
    wake(flow,time,opacity);
    strands.forEach(function (mesh, i) {
      var pos = mesh.geometry.attributes.position;
      mesh.visible = i < flow[2];
      if (!mesh.visible) return;
      mesh.material.color.setHex(i === 2 ? 0xffffff : flow[i % 2]);
      mesh.material.opacity = opacity * (i === 0 ? 0.84 : 0.92);
      for (var j = 0; j <= steps; j++) {
        var u = j / steps, a = phase + i * 6.283 / flow[2] + u * flow[4] * 4;
        var ripple = flow[5] * Math.sin(u * 27 - phase * 2 + i);
        var radius = (0.16 + 0.5 * Math.sin(Math.PI*u) + ripple) * (1 - u*0.68);
        var width = (i === 0 ? 0.64 : 0.34) * (1 - u);
        var x = radius * Math.cos(a), y = u, z = radius * Math.sin(a);
        var dx = width * Math.cos(a), dz = width * Math.sin(a), dy = 0;
        pos.setXYZ(j * 2, x - dx, y - dy, z - dz);
        pos.setXYZ(j * 2 + 1, x + dx, y + dy, z + dz);
      }
      pos.needsUpdate = true;
    });
  }
  function drawTrail(head, direction, length, t, opacity) {
    trail.position.copy(head);
    trail.quaternion.setFromUnitVectors(trailAxis, direction);
    trail.scale.set(1, length, 1);
    paintFlow(trail, t, opacity);
  }

  /* 教練層 */
  var actors = new THREE.Scene();
  lights(actors);
  // 只替教練層補光，從鏡頭方向略偏下照亮眉骨和下巴陰影。
  var faceFill = new THREE.DirectionalLight(0xfff3e7, 1.28);
  faceFill.position.set(-1, -1.3, 8);
  actors.add(faceFill);
  var flat = new THREE.OrthographicCamera(0, AW, AH, 0, -2000, 2000);   // 原點左下，單位像素
  function actorBox(w, h, d, color, x, y, z, parent) { return box(w, h, d, color, x, y, z, parent); }
  function nameTag(coach) {
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      depthTest: false,
      map: canvasTexture(256, 112, function (g) {
        rounded(g, 4, 4, 248, 104, 42, coach.color);
        g.fillStyle = "#fff";
        g.font = "bold 66px 'Microsoft JhengHei', sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(coach.name + "教練", 128, 60);
      })
    }));
    sprite.scale.set(1.12, 0.49, 1);
    return sprite;
  }
  /* 積木小人（佔位）。正面朝 -z */
  function figure(coach) {
    var body = new THREE.Group();
    body.userData.legs = [-0.17, 0.17].map(function (x) {
      var leg = new THREE.Group();           // 以髖部為軸心
      leg.position.set(x, 0.6, 0);
      actorBox(0.2, 0.6, 0.22, 0x2c2a24, 0, -0.3, 0, leg);
      actorBox(0.24, 0.12, 0.36, 0xffffff, 0, -0.54, -0.06, leg);
      body.add(leg);
      return leg;
    });
    actorBox(0.72, 0.75, 0.4, coach.color, 0, 0.98, 0, body);
    actorBox(0.16, 0.6, 0.18, 0xe9b98f, -0.47, 1.0, 0, body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), mat(0xe9b98f));
    head.position.y = 1.7; body.add(head);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(0x2c2a24));
    hair.position.y = 1.72; hair.rotation.x = 0.55; body.add(hair);
    [-0.11, 0.11].forEach(function (x) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat(0x1a1814));
      eye.position.set(x, 1.68, -0.33); body.add(eye);
    });
    return body;
  }
  /* 立繪教練：身體一張、持拍手一張（以肩膀為軸），球拍用程式畫在手上 */
  var BODY_H = 2.2;
  function artPlane(src, w, h) {
    var img = new Image(), tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    img.onload = function () { tex.needsUpdate = true; };
    img.src = src;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  }
  function racket() {
    var g = new THREE.Group();                 // 沿 +x 方向：握把 → 拍框
    actorBox(0.34, 0.07, 0.05, 0x2c2a24, 0.1, 0, 0, g);
    actorBox(0.3, 0.035, 0.03, 0x9aa0a7, 0.4, 0, 0, g);
    var face = new THREE.Mesh(new THREE.CircleGeometry(0.25, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 28), mat(0xd8492b));
    [face, rim].forEach(function (m) { m.position.x = 0.78; m.scale.x = 1.3; g.add(m); });
    g.userData.head = rim;
    return g;
  }
  function artFigure(art, yaw) {
    var k = BODY_H / art.h, w = art.w * k;
    var body = artPlane(art.body, w, BODY_H);
    body.position.y = BODY_H / 2;
    yaw.add(body);
    var px = (art.pivot[0] - art.w / 2) * k, py = (art.h - art.pivot[1]) * k;
    var arm = new THREE.Group();
    arm.position.set(px, py, -0.02);           // 放在身體後面，肩膀接縫才不會露出來
    var armPic = artPlane(art.arm, w, BODY_H);
    armPic.position.set(-px, BODY_H / 2 - py, 0);
    arm.add(armPic);
    var hx = (art.hand[0] - art.pivot[0]) * k, hy = (art.pivot[1] - art.hand[1]) * k;
    var r = racket();
    r.position.set(hx * 0.93, hy * 0.93, -0.02);
    r.rotation.z = Math.atan2(hy, hx) + 0.5;   // 拍頭往外撇一點
    arm.add(r);
    arm.userData.head = r.userData.head;
    yaw.add(arm);
    return arm;
  }
  // 跳殺動畫的時間點，單位秒：
  //   rest 準備姿勢、from 開始拉拍、hit 拍頭揮到最高點（擊球）、end 收拍落地
  //   dir  出球方向（模型座標，度，0 = 正面）：揮拍擊球時拍頭的移動方向，和原動畫起跳的位移方向一致
  // 換動畫要重量，量法見 bingo-src/make_model.py 的說明
  //   cock 拍子沉到背後、還沒往上揮的那格（定格用）
  var SMASH = { rest: 0.05, from: 0.3, cock: 1.3, hit: 1.55, end: 2.0, dir: 80 };
  /* 在原動畫上再加的弓身：w = 1 背往後拱、拍子再往後沉；w < 0 揮下去時往前甩
     （軸是 Mixamo 骨頭的區域座標，對著這段跳殺逐格試出來的） */
  var ARCH_AXIS = new THREE.Vector3(-1, 0, 0.45).normalize(), ARM_AXIS = new THREE.Vector3(0, 1, 0), archQ = new THREE.Quaternion();
  // 動畫時間不變時 mixer 不會重寫骨頭，所以每次設定動畫前要先把上一次加的弓身扣回去，否則會一直累加。
  // 疊加的骨頭旋轉記在 model.arch（[骨頭, 軸, 角度]），同軸加負角度即可還原
  function bendBones(model, list) {
    list.forEach(function (b) { model.bones[b[0]].quaternion.multiply(archQ.setFromAxisAngle(b[1], b[2])); });
    model.arch = (model.arch || []).concat(list);
  }
  function unarch(model) {
    if (model.arch) model.arch.slice().reverse().forEach(function (b) {
      model.bones[b[0]].quaternion.multiply(archQ.setFromAxisAngle(b[1], -b[2]));
    });
    model.arch = null;
  }
  function arch(model, w) {                    // 呼叫前已 unarch 並設好動畫時間
    if (!w) return;
    bendBones(model, [["Spine", ARCH_AXIS, 0.17 * w], ["Spine1", ARCH_AXIS, 0.17 * w], ["Spine2", ARCH_AXIS, 0.17 * w],
      ["RightArm", ARM_AXIS, 0.38 * Math.max(0, w)]]);
  }
  /* 各教練待命走路的調整：speed 播放速度，open 雙手往外張開的角度（弧度），walk 每段走路毫秒數 */
  var IDLE = { "王": { speed: 0.6, open: 0.45, walk: 7000 } };
  var WALK_MS = 5000, IDLE_FADE = 300;         // 每段走路 5 秒；換動作時交叉淡入 0.3 秒
  var Z_AXIS = new THREE.Vector3(0, 0, 1), Y_AXIS = new THREE.Vector3(0, 1, 0);
  // 揮手是劉的動作，其他教練頭比較大，手會揮進頭裡：揮手時右上臂再往外、往前帶一點，手掌停在臉的斜前方
  var WAVE_CLEAR = [["RightArm", Z_AXIS, 0.45], ["RightArm", Y_AXIS, -0.55]];
  var WHIP = -0.35;                            // 擊球瞬間的前甩量
  /* 朝向修正（模型座標裡的水平角度，0 = +z）：
     rest  待命時臉的方向 → 轉成看鏡頭
     smash 出球方向 → 轉成朝向號碼牌（跳殺是側身動作，身體正面和出球方向差很多） */
  var va = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function headTurn(model, head) {             // 頭骨相對於模型根節點的旋轉
    model.root.updateMatrixWorld(true);
    model.root.getWorldQuaternion(qa).invert();
    return head.getWorldQuaternion(qb).premultiply(qa).clone();
  }
  function facing(model, m) {
    // 模型剛組好時是綁骨架的站姿，臉朝 +z：由此得出頭骨自己的「正前方」
    var nose = new THREE.Vector3(0, 0, 1).applyQuaternion(headTurn(model, m.bones.Head).invert());
    function face(walking, time) {
      useClip(model, walking);
      unarch(model); model.mixer.setTime(time);
      va.copy(nose).applyQuaternion(headTurn(model, m.bones.Head));
      return Math.atan2(va.x, va.z);
    }
    model.rest = face(false, SMASH.rest);
    model.walkRest = model.walkAction ? face(true, 0) : model.rest;
    model.moveRest = model.moves.map(function (action) {
      useClip(model, false);
      model.smashAction.enabled = false;
      action.enabled = true; action.weight = 1; action.time = 0;
      unarch(model); model.mixer.update(0);
      va.copy(nose).applyQuaternion(headTurn(model, m.bones.Head));
      return Math.atan2(va.x, va.z);
    });
    model.smash = SMASH.dir * Math.PI / 180;
  }
  function useClip(model, walking) {           // 待命走路 / 跳殺，只讓其中一段生效（揮手、街舞由 wait 自己開）
    walking = walking && !!model.walkAction;
    if (model.walkAction) { model.walkAction.enabled = walking; model.walkAction.weight = 1; }
    model.smashAction.enabled = !walking;
    model.moves.forEach(function (action) { action.enabled = false; });
  }
  /* 劉的揮手、街舞（COACH_MOVES）套到這位教練的骨架：旋轉用站姿差換算，Hips 位移依髖部高度縮放 */
  function moveClips(data) {
    var M = window.COACH_MOVES;
    if (!M) return [];
    function decode(text) {
      var bin = atob(text), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Float32Array(bytes.buffer);
    }
    var rest = {}, hipsY = M.hipsY, q = new THREE.Quaternion(), d = new THREE.Quaternion();
    data.bones.forEach(function (b) { rest[b.name] = b.r; if (b.name === "Hips") hipsY = b.t[1]; });
    return M.clips.map(function (clip) {
      var tracks = clip.tracks.filter(function (t) { return rest[t.bone]; }).map(function (t) {
        var values = decode(t.values);
        if (t.path === "rotation") {
          d.fromArray(M.rest[t.bone]).invert().premultiply(q.fromArray(rest[t.bone]));   // 目標站姿 × 來源站姿⁻¹
          for (var k = 0; k < values.length; k += 4) q.fromArray(values, k).premultiply(d).toArray(values, k);
          return new THREE.QuaternionKeyframeTrack(t.bone + ".quaternion", decode(t.times), values);
        }
        for (var n = 0; n < values.length; n++) values[n] *= hipsY / M.hipsY;
        return new THREE.VectorKeyframeTrack(t.bone + ".position", decode(t.times), values);
      });
      var out = new THREE.AnimationClip(clip.name, -1, tracks);
      inPlace(out);
      return out;
    });
  }
  function inPlace(clip) {                     // 鎖住水平位移，原地動作
    clip.tracks.forEach(function (track) {
      if (track.name !== "Hips.position") return;
      for (var k = 0; k < track.values.length; k += 3) { track.values[k] = track.values[0]; track.values[k + 2] = track.values[2]; }
    });
  }
  var shadowMap = canvasTexture(160,48,function(g){
    g.scale(1, .3);
    var fade=g.createRadialGradient(80,80,0,80,80,80);
    fade.addColorStop(0,"#122e2bd9");fade.addColorStop(.42,"#163a3970");fade.addColorStop(1,"#18372f00");
    g.fillStyle=fade;g.fillRect(0,0,160,160);
  });
  const syncHUD=arenaHUD(actors,canvasTexture,offsetIn,coaches);
  var ZOOM = 1.20;
  var players = coaches.map(function (coach,index) {
    var root = new THREE.Group(), yaw = new THREE.Group();
    root.add(yaw);
    var data = window.COACH_MODELS && window.buildCoachModel && COACH_MODELS[coach.name];
    var art = window.COACH_ART && COACH_ART[coach.name], legs = [], arm, top = 2.45, model = null;
    if (data) {                                // 3D 模型：轉身、跳殺用模型自帶的動畫
      var m = buildCoachModel(data);
      var smash = m.clips.find(c => c.name === "Smash");
      var walk = m.clips.filter(function (c) { return /walk/i.test(c.name); })[0];
      inPlace(smash);
      if (walk) inPlace(walk);
      var racket = attachRacket(m, 0.9), racketHead = racket.userData.head;
      m.root.scale.setScalar(BODY_H / m.height);
      root.rotation.x = 0.2;
      yaw.add(m.root);
      var mixer = new THREE.AnimationMixer(m.root);
      model = { bones: m.bones, mixer: mixer, root: m.root, racket: racket, smashAction: mixer.clipAction(smash).play() };
      if (walk) model.walkAction = mixer.clipAction(walk).play();
      model.moves = moveClips(data).map(function (clip) { return mixer.clipAction(clip).play(); });
      facing(model, m);
      arm = new THREE.Group();
      arm.userData.head = racketHead;
      top = BODY_H + 0.35;
    } else if (art) {
      arm = artFigure(art, yaw);
      top = BODY_H + 0.3;
    } else {                                   // 沒有立繪：積木小人
      root.rotation.x = 0.2;                   // 稍微俯視
      var body = figure(coach);
      legs = body.userData.legs;
      yaw.add(body);
      arm = new THREE.Group();                 // 持拍手：以肩膀為軸心
      arm.position.set(0.47, 1.3, 0);
      actorBox(0.16, 0.55, 0.18, 0xe9b98f, 0, -0.22, 0, arm);
      actorBox(0.07, 0.5, 0.07, 0x2c2a24, 0, -0.68, 0, arm);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 28), mat(0xefb23c));
      rim.scale.y = 1.25; rim.position.y = -1.18; arm.add(rim);
      arm.userData.head = rim;
      yaw.add(arm);
    }
    var tag = nameTag(coach);
    tag.position.set(0, -0.45, 0);             // 放腳下，不擋住頭上的擊球點
    tag.visible = false;                       // 待命時下方按鈕已有名字
    root.add(tag);
    actors.add(root);
    return { root: root, yaw: yaw, arm: arm, legs: legs, tag: tag,
      button: document.querySelector(".coach[data-i='"+index+"']"), focus:0,
      standby:createStandby(actors, flows[coach.name], index, shadowMap), flat: !!art && !model, model: model };
  });

  /* 版面座標：待命位置＝各教練按鈕；場上位置＝透視鏡頭投影 */
  var SPOT = new THREE.Vector3(0, 0, 1.1);
  function offsetIn(el) {                    // 相對於 #stage 的位置，不受整體縮放影響
    var x = 0, y = 0;
    for (; el && el.id !== "stage"; el = el.offsetParent) { x += el.offsetLeft + el.clientLeft; y += el.offsetTop + el.clientTop; }
    return { x: x, y: y };
  }
  function slot(i, focus) {
    var el = players[i].button, o = offsetIn(el), a = offsetIn(actorHost);
    return { x: o.x - a.x + el.clientWidth / 2, y: o.y - a.y + el.clientHeight - 43, s: (AW===1000 ? 61 : 51) * (1 + (ZOOM - 1) * focus) };
  }
  function spot() {
    var p = SPOT.clone().project(camera), o = offsetIn(host), a = offsetIn(actorHost);
    var depth = -SPOT.clone().applyMatrix4(camera.matrixWorldInverse).z;
    var focal = H / 2 / Math.tan(camera.fov * Math.PI / 360);
    return { x: o.x - a.x + (p.x + 1) / 2 * W, y: o.y - a.y + (1 - p.y) / 2 * H, s: Math.min(focal / depth * 1.34, 100) * ZOOM };
  }
  /* lift：離地高度（世界單位） */
  function place(player, at, lift) {
    player.root.position.set(at.x, AH - at.y + lift * at.s, shot && players[shot.coach] === player ? 100 : 0);   // 出場的人蓋在其他人前面
    player.root.scale.setScalar(at.s);
    player.ground = AH - at.y;
  }
  function leap(player, from, to, f, height) {
    var e = f * f * (3 - 2 * f);
    place(player, {
      x: from.x + (to.x - from.x) * e,
      y: from.y + (to.y - from.y) * e - Math.sin(f * Math.PI) * height,
      s: from.s + (to.s - from.s) * e
    }, 0);
    player.ground -= Math.sin(f * Math.PI) * height;
    player.legs.forEach(function (leg, n) { leg.rotation.x = Math.sin(f * Math.PI) * (n ? -0.9 : 0.9); });
  }
  /* arm：0.25 自然下垂、3.8 舉到頭後蓄力、0.7 殺球收拍 */
  function pose(player, yaw, arm, armOut, clipTime, bendW) {
    if (player.model) {                        // 模型正面朝 +z：yaw = π 時面向觀眾
      player.model.racket.visible = true;
      useClip(player.model, false);
      unarch(player.model); player.model.mixer.setTime(clipTime === undefined ? SMASH.rest : clipTime);
      arch(player.model, bendW || 0);
      // 開始拉拍後 0.25 秒內，從「面向觀眾」的修正漸變到「拍頭朝號碼」的修正
      var md = player.model, w = clipTime === undefined ? 0 : Math.min(1, Math.max(0, (clipTime - SMASH.from) / 0.25));
      var diff = Math.atan2(Math.sin(md.smash - md.rest), Math.cos(md.smash - md.rest));
      player.yaw.rotation.y = yaw + Math.PI - (md.rest + diff * w);
      return;
    }
    if (player.flat) {                         // 立繪永遠面向觀眾，手臂在畫面平面內往外上舉
      player.arm.rotation.set(0, 0, -(arm - 0.25) * 0.75);
      return;
    }
    player.yaw.rotation.y = yaw;
    player.arm.rotation.set(arm, 0, armOut);
  }
  function wait(player, i, t) {
    var over = !player.button.disabled && player.button.matches(":hover,:focus-visible");
    var dt = Math.max(0, Math.min(70,t-(player.lastTime || t-16)));
    player.lastTime=t;
    player.focus += ((over ? 1 : 0)-player.focus)*(quick ? 1 : 1-Math.exp(-dt/60));
    var md = player.model;
    if (md && md.walkAction) {                 // 待命：原地走路、不拿球拍、看鏡頭
      place(player, slot(i,player.focus), 0);
      md.racket.visible = false;
      var idle = IDLE[coaches[i].name] || {};
      // 走路 WALK_MS 後隨機揮手或跳街舞一次，再走回去；剛回到待命時從走路開始，各教練錯開
      var st = player.idle;
      var walkMs = idle.walk || WALK_MS;
      if (!st || t - player.idleSeen > 300) st = player.idle = { act: -1, start: t - (quick ? 0 : Math.random() * walkMs * 0.8), prev: null };
      player.idleSeen = t;
      var len = st.act < 0 ? walkMs : md.moves[st.act].getClip().duration * 1000;
      if (!quick && md.moves.length && t - st.start >= len) {
        st.prev = { act: st.act, time: st.act < 0 ? null : md.moves[st.act].getClip().duration - 0.001 };
        st.act = st.act < 0 ? Math.floor(Math.random() * md.moves.length) : -1;
        st.start = t;
      }
      var k = st.prev ? Math.min(1, (t - st.start) / IDLE_FADE) : 1;
      var walkW = (st.act < 0 ? k : 0) + (st.prev && st.prev.act < 0 ? 1 - k : 0);
      useClip(md, true);
      unarch(md);
      md.walkAction.enabled = walkW > 0;
      md.walkAction.weight = walkW;
      // update(0) 不會自己循環，時間要先折回片段長度內
      md.walkAction.time = quick ? 0 : (t / 1000 * (idle.speed || 1) + i * 0.37) % md.walkAction.getClip().duration;
      var yaw = md.walkRest, waveW = 0;
      [[st.act, k, (t - st.start) / 1000], st.prev && k < 1 ? [st.prev.act, 1 - k, st.prev.time] : null].forEach(function (m) {
        if (!m || m[0] < 0) return;
        var action = md.moves[m[0]], diff = md.moveRest[m[0]] - md.walkRest;
        action.enabled = true; action.weight = m[1]; action.time = Math.min(m[2], action.getClip().duration - 0.001);
        yaw += m[1] * Math.atan2(Math.sin(diff), Math.cos(diff));
        if (action.getClip().name === "Wave") waveW += m[1];
      });
      md.mixer.update(0);
      if (waveW) bendBones(md, WAVE_CLEAR.map(function (b) { return [b[0], b[1], b[2] * waveW]; }));
      if (idle.open && walkW) bendBones(md, [["LeftArm", Z_AXIS, -idle.open * walkW], ["RightArm", Z_AXIS, idle.open * walkW]]);
      player.yaw.rotation.y = 2 * Math.PI - yaw;
      player.tag.visible = false;
      return;
    }
    place(player, slot(i,player.focus), quick ? 0 : Math.max(0, Math.sin(t / 420 + i * 0.9)) * 0.05);
    pose(player, Math.PI, 0.25, 0.45);
    player.legs.forEach(function (leg) { leg.rotation.x = 0; });
    player.tag.visible = false;
  }

  var quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // 各段長度 (ms)：跳進場、拋球蓄力、擊球定格、殺球飛行、停留、跳回去
  var IN = quick ? 150 : 750, LOAD = quick ? 250 : 1250, STRIP = quick ? 300 : 1500, FLY = 150, HOLD = 450, OUT = quick ? 150 : 700;
  var STRIP_END = IN + LOAD + STRIP;
  var STRIKE = STRIP_END + (quick ? 0 : 500);
  var IMPACT = STRIKE + FLY;
  var SWING = quick ? 60 : 110;
  var HITSTOP = quick ? 0 : 70;               // 擊中後教練停頓的時間，打擊感               // 定格結束後，從拍子在背後揮到擊球點只花這麼久
  var FAST = 4;                               // 擊球後的動作用 4 倍速播
  function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

  /* 擊球特效（教練層，像素）：閃光、衝擊環、放射速度線；畫面震動 */
  var glowTex = canvasTexture(128, 128, function (g) {
    var r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "#ffffff"); r.addColorStop(0.25, "#fff6c8"); r.addColorStop(0.55, "#ffc23d88"); r.addColorStop(1, "#ff8a1f00");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  var fx = new THREE.Group();
  fx.visible = false;
  fx.renderOrder = 20;
  var fxFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthTest: false, depthWrite: false }));
  fx.add(fxFlash);
  var fxRings = [0, 1].map(function (n) {
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48),
      new THREE.MeshBasicMaterial({ color: n ? 0xff8a1f : 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
    fx.add(ring);
    return ring;
  });
  var fxLines = [];
  for (var li = 0; li < 14; li++) {
    var line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0),
      new THREE.MeshBasicMaterial({ color: li % 3 ? 0xffe27a : 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
    line.rotation.z = li / 14 * Math.PI * 2 + (li % 2) * 0.17;
    line.userData.len = 0.7 + (li * 37 % 10) / 16;
    fx.add(line);
    fxLines.push(line);
  }
  actors.add(fx);
  var FX_MS = 380, SHAKE_MS = 300;
  function showImpact(k, at, size) {           // k：0→1 擊球後的進度
    fx.visible = k >= 0 && k < 1;
    if (!fx.visible) return;
    fx.position.set(at.x, at.y, 960);
    var out = 1 - Math.pow(1 - k, 3);
    fxFlash.scale.setScalar(size * (1.1 + out * 0.9) * (k < 0.12 ? k / 0.12 : 1));
    fxFlash.material.opacity = 1 - k;
    fxRings.forEach(function (ring, n) {
      var kr = Math.max(0, k - n * 0.12) / (1 - n * 0.12);
      ring.scale.setScalar(size * (0.25 + kr * (1.6 + n * 0.5)));
      ring.material.opacity = (1 - kr) * (n ? 0.8 : 1);
    });
    fxLines.forEach(function (line) {
      var r0 = size * (0.35 + out * 1.25), len = size * line.userData.len * (1 - k) * 0.9;
      line.position.set(Math.cos(line.rotation.z) * r0, Math.sin(line.rotation.z) * r0, 0);
      line.scale.set(Math.max(1, len), Math.max(1.5, size * 0.05 * (1 - k)), 1);
      line.material.opacity = 1 - k * k;
    });
  }
  function shake(ms) {                         // 0 ≤ ms < SHAKE_MS：衰減的隨機位移
    var amp = quick || ms < 0 || ms >= SHAKE_MS ? 0 : 11 * Math.pow(1 - ms / SHAKE_MS, 2);
    var tf = amp ? "translate(" + ((Math.random() * 2 - 1) * amp).toFixed(1) + "px," + ((Math.random() * 2 - 1) * amp * 0.7).toFixed(1) + "px)" : "";
    host.style.transform = tf;
    actorHost.style.transform = tf;
  }

  var aura = createCoachAura(actors);
  var center = new THREE.Vector3();
  // 髖部在舞台中央再往上半個身高，拍頭和羽球共用這個位移。
  function smashLift(player) {
    if (quick) return 0;
    var s = player.root.scale.x;
    if (player.model) player.model.bones.Hips.getWorldPosition(center);
    else center.copy(player.root.position).y += BODY_H * s / 2;
    // 放大後仍保留拍頭上方的空間。
    var centerY = Math.max(3.35*s, Math.min(H*.71, AH/2-39));
    return (AH - centerY - center.y) / s + BODY_H / 2;
  }
  function takeoff(a) {
    var f = Math.max(0, (a - 0.66) / 0.34);
    return f * (2 - f);
  }
  function descent(ms) {
    return Math.max(0, 1 - Math.pow(ms / 330, 2));
  }
  var handShuttle = shuttle.clone();
  handShuttle.visible = false;
  actors.add(handShuttle);
  function showHandShuttle(at, drop, spin) {
    handShuttle.visible = true;
    handShuttle.position.set(at.x + Math.sin(drop * 0.05) * 3, at.y + drop, 30);   // 在教練後面＝在拍面前方，不會穿過球拍
    handShuttle.rotation.set(0.35, spin, 0);   // 微微前傾，看得到羽毛
    handShuttle.scale.setScalar(spot().s * 0.75);
  }
  /* 教練層的像素位置 → 球場裡、教練所在那個深度的 3D 點，羽球才會剛好在拍頭上 */
  var ndc = new THREE.Vector2(), courtRay = new THREE.Raycaster(), spotPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SPOT.z);
  function actorToCourt(px, py) {
    var o = offsetIn(host), a = offsetIn(actorHost);
    ndc.set((px + a.x - o.x) / W * 2 - 1, 1 - (AH - py + a.y - o.y) / H * 2);
    courtRay.setFromCamera(ndc, camera);
    return courtRay.ray.intersectPlane(spotPlane, new THREE.Vector3());
  }
  var headPos = new THREE.Vector3();
  var shot = null, impact = null, returning = [], landedAt = -1e9, landedOn = null;
  var UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), tailLength = 0;

  // 螢幕旋轉時重算起點與拍頭投影，不改動抽到的號碼和時間。
  function aimShot(s) {
    // 先把教練擺到擊球那一格，量出拍頭在畫面上的位置，當作擊球點
    var p = players[s.coach];
    place(p, spot(), p.model ? 0 : 0.95);
    pose(p, 0, 2.8, 0.35, SMASH.hit, WHIP);
    var lift = smashLift(p);
    place(p, spot(), (p.model ? 0 : 0.95) + lift);
    p.root.updateMatrixWorld(true);
    p.arm.userData.head.getWorldPosition(headPos);
    var headPx = { x: headPos.x, y: headPos.y };
    var hit = actorToCourt(headPx.x, headPx.y) || SPOT.clone().add(new THREE.Vector3(0.45, 3.5, 0));
    if (s.runner) {
      var dest = s.runner.destination();
      ndc.set(dest.x*2-1,1-dest.y*2);
      courtRay.setFromCamera(ndc,camera);
      courtRay.ray.at((-3-camera.position.z)/courtRay.ray.direction.z,s.to);
    }
    s.from = slot(s.coach, 1);
    s.lift = lift;
    s.hit = hit;
    s.headPx = headPx;
  }

  function finish() {
    if (!shot) return;
    var s = shot;
    shot = null;
    clearTimeout(s.backup);
    aura.hide();
    handShuttle.visible = false;
    shuttle.visible = false;
    trailEnd.copy(s.to);
    dir.subVectors(s.hit,s.to).normalize();
    tailLength = s.hit.distanceTo(s.to) * 0.94;
    players[s.coach].landingLift = s.lift;
    returning[s.coach] = performance.now() + HOLD;
    landedAt = performance.now();
    landedOn = tiles[s.number - 1];
    if(s.runner) s.runner.land();
    s.done();
  }

  function animate(t) {
    requestAnimationFrame(animate);
    if (!host.offsetParent) return;          // 球場沒顯示時不繪製

    players.forEach(function (p, i) {
      if (shot && shot.coach === i) return;
      if (returning[i] === undefined) { wait(p, i, t); return; }
      var f = (t - returning[i]) / OUT;
      if (f >= 1) { delete returning[i]; wait(p, i, t); return; }
      p.tag.visible = false;
      if (f < 0) place(p, spot(), p.landingLift * descent(Math.max(0, FLY - HITSTOP) + HOLD + f * OUT));
      else { p.focus = 0; leap(p, spot(), slot(i,0), f, 130); }
      pose(p, Math.PI * Math.min(1, Math.max(0, f) * 1.6), 0.25, 0.45, f < 0 ? SMASH.end : undefined);   // 邊跳邊轉回面向觀眾
    });

    if (shot) {
      var p = players[shot.coach], e = Math.max(0, t - shot.start);
      if (e >= STRIP_END && shot.closeStrip) {
        shot.closeStrip();
        shot.closeStrip = null;
      }
      if(shot.runner) shot.runner.render(e);
      p.tag.visible = e >= IN + LOAD * .74 && e < STRIKE;
      if (e < IN) {
        leap(p, shot.from, spot(), e / IN, 190);
        pose(p, Math.PI * Math.max(0, 1 - e / IN * 1.6), 0.3, 0.5);       // 邊跳邊轉身面向號碼
      } else if (e < IN + LOAD) {
        var a = (e - IN) / LOAD;
        var jump = a < 0.3 ? 0 : Math.sin((a - 0.3) / 0.7 * Math.PI / 2) * 0.95;
        place(p, spot(), (p.model ? 0 : jump) + shot.lift * takeoff(a));
        // 起跳後拉拍到背後，同時弓身越拱越深
        pose(p, 0, a < 0.75 ? a / 0.75 * 3.8 : 3.8 - (a - 0.75) / 0.25 * 1.0, 0.35, SMASH.from + smooth(a) * (SMASH.cock - SMASH.from), smooth((a - 0.45) / 0.55));
        p.legs.forEach(function (leg, n) { leg.rotation.x = jump * (n ? -0.5 : 0.7); });
        // 球從上方掉下來，停在拍子前方的擊球點
        if (!quick) aura.update(p, e, 0.3 + a * 0.7);
        shuttle.visible = false;
        showHandShuttle(shot.headPx, (1 - smooth(a)) * 240, a * 2);
      } else if (e < STRIKE - SWING) {   // 定格：球在前、拍子還在背後蓄力
        place(p, spot(), (p.model ? 0 : 0.95) + shot.lift);
        pose(p, 0, 3.8, 0.35, SMASH.cock, 1);
        showHandShuttle(shot.headPx, 0, 2);
        if (!quick) aura.update(p, e, 1);
      } else if (e < STRIKE) {           // 揮拍：越揮越快，弓身甩向前
        var sw = Math.pow((e - STRIKE + SWING) / SWING, 2);
        place(p, spot(), (p.model ? 0 : 0.95) + shot.lift);
        pose(p, 0, 3.8 - sw * 1.0, 0.35, SMASH.cock + sw * (SMASH.hit - SMASH.cock), 1 + sw * (WHIP - 1));
        showHandShuttle(shot.headPx, 0, 2);
        if (!quick) aura.update(p, e, 1);
      } else if (e < IMPACT) {
        aura.hide();
        handShuttle.visible = false;
        shuttle.visible = true;
        var after = e - STRIKE, f = after / FLY, stop = Math.max(0, after - HITSTOP);   // 擊球瞬間教練頓一下再落下
        place(p, spot(), (p.model ? 0 : 0.95 * Math.max(0, 1 - f * 2.2)) + shot.lift * descent(stop));
        pose(p, 0, Math.max(0.7, 2.8 - f * 14), 0.35, Math.min(SMASH.end, SMASH.hit + stop / 1000 * FAST), WHIP * (1 - f));
        p.legs.forEach(function (leg) { leg.rotation.x = 0; });
        shuttle.position.lerpVectors(shot.hit, shot.to, 1 - Math.pow(1 - f, 1.16));   // 直線，出手最快
        dir.subVectors(shot.hit, shot.to).normalize();
        shuttle.quaternion.setFromUnitVectors(UP, dir);                            // 球頭朝前
        trailStart.copy(shuttle.position).addScaledVector(dir, 0.42);
        drawTrail(trailStart, dir, Math.max(0.01, shot.hit.distanceTo(shuttle.position) - 0.42), t, 1);
      } else finish();
    }
    if (shot && !shot.impact && e >= STRIKE) shot.impact = impact = { at: shot.start + STRIKE, px: shot.headPx, size: spot().s * 1.1 };
    if (impact) {                              // 擊球特效和震動在球打出去後還會持續一下
      var since0 = t - impact.at;
      showImpact(since0 / FX_MS, impact.px, impact.size);
      shake(since0);
      if (since0 >= Math.max(FX_MS, SHAKE_MS)) { impact = null; showImpact(-1); shake(-1); }
    }
    if (!shot && tailLength) {
      var fade = Math.max(0, (t - landedAt) / 240);
      if (fade < 1) drawTrail(trailEnd, dir, tailLength * (1 - fade), t, 1 - fade);
      else { trail.visible = false; tailLength = 0; }
    }
    var since = (t - landedAt) / 420;
    tiles.forEach(function (tile) {
      var u = tile.userData, isLast = u.state === "last";
      var hit = tile === landedOn && since >= 0 && since < 1 ? Math.sin(since * Math.PI) : 0;
      tile.position.z = u.home.z + (isLast ? 0.20 : 0) + hit * 0.38;
      tile.scale.setScalar((u.size || 1)*((isLast ? 1.035 : 1) + hit * 0.105));
    });
    players.forEach(function(p,i) {
      p.standby(p,t,quick,(shot && shot.coach===i) || returning[i]!==undefined);
    });
    renderer.render(scene, camera);
    actorRenderer.render(actors, flat);
  }
  requestAnimationFrame(animate);

  return {
    resize: function () {
      if (!host.clientWidth || !actorHost.clientHeight) return;
      W=host.clientWidth; H=host.clientHeight; AW=actorHost.clientWidth; AH=actorHost.clientHeight;
      syncHUD(AW,AH);
      if (projected && renderer.domElement.clientWidth===W && renderer.domElement.clientHeight===H &&
          actorRenderer.domElement.clientWidth===AW && actorRenderer.domElement.clientHeight===AH) return;
      projected=true;
      renderer.setSize(W,H);
      actorRenderer.setSize(AW,AH);
      camera.aspect=W/H;
      const portrait=AW===1000;
      camera.fov=2*Math.atan(H/(W*(portrait ? 1.68 : 1.43)))*180/Math.PI;
      // 將球網固定在第五排下方，避免直向手機的球網與號碼重疊。
      const netLine=portrait ? .652 : .607;
      const tilt=Math.atan2(7-NET_H,18-NET_Z)-Math.atan((netLine-.5)*2*Math.tan(camera.fov*Math.PI/360));
      camera.rotation.x=-tilt;
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      tiles.forEach((tile,i)=>{
        const col=i%5-2,row=Math.floor(i/5);
        ndc.set(col*(portrait ? .352 : .175),1-2*((portrait ? .208 : .258)+row*(portrait ? .091 : .074)));
        courtRay.setFromCamera(ndc,camera);
        const home=tile.userData.home;
        courtRay.ray.at((-4-camera.position.z)/courtRay.ray.direction.z,home);
        tile.position.copy(home);
        const depth=-home.clone().applyMatrix4(camera.matrixWorldInverse).z;
        tile.userData.size=Math.min(W*(portrait ? .145 : .066)/2.22,H*(portrait ? .084 : .071)/1.37)*2*Math.tan(camera.fov*Math.PI/360)*depth/H;
      });
      flat.right=AW; flat.top=AH; flat.updateProjectionMatrix();
      if (shot) aimShot(shot);
    },
    /* drawn：已揭曉的號碼（依順序） */
    sync: function (drawn) {
      var last = drawn[drawn.length - 1];
      tiles.forEach(function (tile, i) {
        var n = i + 1, state = n === last ? "last" : drawn.indexOf(n) >= 0 ? "on" : "off";
        if (tile.userData.state === state) return;
        tile.userData.state = state;
        tile.userData.top.map = textures[state];
        tile.userData.glyph.children.forEach(m=>m.material[0]=faces[state]);
      });
    },
    play: function (coachIndex, number, done, onStart) {
      var tile = tiles[number - 1];
      var to = tile.userData.home.clone().add(new THREE.Vector3(0, 0, 0.55));
      delete returning[coachIndex];
      landedOn = null;
      flow = flows[coaches[coachIndex].name] || flows["王"];
      trail.visible = false; tailLength = 0;
      aura.start(coachIndex, flow);
      shot = { coach: coachIndex, number: number, done: done, to: to, start: performance.now() };
      if(!quick){
        tile.visible=false;
        shot.runner=createRunaway(host,number,function(){
          var pt=tile.userData.home.clone().project(camera);
          return {x:(pt.x+1)/2,y:(1-pt.y)/2};
        },IMPACT,function(){tile.visible=true;},numberActor(actors,number,digits,()=>AH));
      }
      if(onStart)onStart(STRIKE);
      aimShot(shot);
      // 橫幅收起後繼續聚氣半秒，數字一路跑到命中。
      if (!quick) shot.closeStrip = playCutIn(coachIndex, IN + LOAD, STRIP);
      shot.backup = setTimeout(finish, IMPACT + 1500);   // 分頁在背景時動畫會暫停，仍要能結束
    }
  };
}
