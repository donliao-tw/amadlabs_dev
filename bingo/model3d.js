/* 把 coach-models.js 的資料組回 three.js 的 SkinnedMesh（不需要 GLTFLoader，file:// 也能用）。
   buildCoachModel(data) → { root, bones: {骨頭名: Bone}, clips: [AnimationClip], height } */
"use strict";
function buildCoachModel(data) {
  function decode(text, Type) {
    var bin = atob(text), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Type(bytes.buffer);
  }
  var position = decode(data.position, Float32Array);
  var packed = decode(data.normal, Int8Array), normal = new Float32Array(position.length);
  for (var v = 0; v < normal.length / 3; v++) {
    for (var c = 0; c < 3; c++) normal[v * 3 + c] = packed[v * 4 + c] / 127;
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(decode(data.uv, Float32Array), 2));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(decode(data.joints, Uint8Array), 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(decode(data.weights, Uint8Array), 4, true));
  geo.setIndex(new THREE.BufferAttribute(decode(data.index, data.index32 ? Uint32Array : Uint16Array), 1));

  var img = new Image(), tex = new THREE.Texture(img);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  img.onload = function () { tex.needsUpdate = true; };
  img.src = data.image;
  var mesh = new THREE.SkinnedMesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;                 // 骨架動起來後原本的包圍盒不準

  function apply(obj, t) {
    obj.position.fromArray(t.t);
    obj.quaternion.fromArray(t.r);
    obj.scale.fromArray(t.s);
  }
  var root = new THREE.Group(), holder = root;
  data.rootChain.slice().reverse().forEach(function (t) {   // 骨架上層的節點（例如 Armature 縮放）
    var g = new THREE.Group();
    apply(g, t);
    holder.add(g);
    holder = g;
  });
  var bones = {}, list = data.bones.map(function (b) {
    var bone = new THREE.Bone();
    bone.name = b.name;
    apply(bone, b);
    bones[b.name] = bone;
    return bone;
  });
  data.bones.forEach(function (b, i) { (b.parent < 0 ? holder : list[b.parent]).add(list[i]); });
  var inverse = decode(data.inverseBind, Float32Array);
  var skeleton = new THREE.Skeleton(list, list.map(function (_, i) {
    return new THREE.Matrix4().fromArray(inverse, i * 16);
  }));
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(skeleton, new THREE.Matrix4());

  var clips = data.clips.map(function (clip) {
    return new THREE.AnimationClip(clip.name, -1, clip.tracks.map(function (t) {
      var name = data.bones[t.bone].name + "." + t.path;
      var Track = t.path === "rotation" ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
      return new Track(name.replace(".rotation", ".quaternion").replace(".translation", ".position"),
        decode(t.times, Float32Array), decode(t.values, Float32Array));
    }));
  });
  geo.computeBoundingBox();
  return { root: root, bones: bones, clips: clips, height: geo.boundingBox.max.y };
}

/* 球拍：掛在右手骨頭上（Mixamo 手骨 +y 指向手指）。size 是模型單位（教練身高約 1.9） */
function attachRacket(model, size) {
  var hand = model.bones.RightHand;
  var g = new THREE.Group();
  function part(geo, color, y) {
    var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: color }));
    m.position.y = y;
    g.add(m);
    return m;
  }
  part(new THREE.CylinderGeometry(0.025, 0.028, 0.2, 10), 0x2c2a24, 0.02);      // 握把
  part(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8), 0xb8bec5, 0.24);       // 拍桿
  var rim = part(new THREE.TorusGeometry(0.11, 0.012, 8, 32), 0xd8492b, 0.48);  // 拍框（在 xy 平面）
  rim.scale.y = 1.3;
  var face = part(new THREE.CircleGeometry(0.11, 32), 0xffffff, 0.48);
  face.scale.y = 1.3;
  face.material.transparent = true;
  face.material.opacity = 0.35;
  face.material.side = THREE.DoubleSide;
  model.root.updateMatrixWorld(true);
  var s = new THREE.Vector3();
  hand.getWorldScale(s);
  g.scale.setScalar(size / 0.66 / s.x);       // 抵銷骨架上層的縮放
  hand.add(g);
  g.userData.head = rim;
  return g;
}
