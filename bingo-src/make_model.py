"""把教練的 GLB 模型（Meshy / Mixamo 骨架）轉成 bingo/coach-models.js。

雙擊開檔 (file://) 時瀏覽器讀不到旁邊的 .glb，而且專案沒有附 GLTFLoader，
所以在這裡先把網格、骨架、動畫拆成數字陣列，頁面上用 three.js 直接組回 SkinnedMesh。
只支援單一網格、單一材質、一組骨架；貼圖只留底色並縮小。

用法：python bingo-src/make_model.py   （讀 bingo-src/models/<姓>.glb）

跳殺的時間點和出球方向寫在 bingo/court3d.js 的 SMASH。7 位都用 Meshy 同一個跳殺動畫就不用改；
換動畫時要重量：逐格看右手拍頭的高度，最高那格是 hit；hit 前後拍頭的水平移動方向是 dir。
"""
import base64, io, json, pathlib, struct
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "bingo" / "coach-models.js"
TEXTURE = 1024
COMPONENT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def b64(array):
    return base64.b64encode(np.ascontiguousarray(array).tobytes()).decode()


def convert(path):
    data = path.read_bytes()
    length = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20:20 + length])
    blob = data[20 + length + 8:]

    def view(i):
        v = gltf["bufferViews"][i]
        start = v.get("byteOffset", 0)
        return blob[start:start + v["byteLength"]]

    def accessor(i):
        a = gltf["accessors"][i]
        assert "byteStride" not in gltf["bufferViews"][a["bufferView"]], "不支援交錯頂點資料"
        dtype, width = COMPONENT[a["componentType"]], WIDTH[a["type"]]
        arr = np.frombuffer(view(a["bufferView"]), dtype, a["count"] * width, a.get("byteOffset", 0))
        if a.get("normalized"):
            arr = arr.astype(np.float32) / np.iinfo(dtype).max
        return arr.reshape(a["count"], width) if width > 1 else arr

    assert len(gltf["meshes"]) == 1 and len(gltf["meshes"][0]["primitives"]) == 1, "只支援單一網格"
    prim = gltf["meshes"][0]["primitives"][0]
    attr = prim["attributes"]
    skin = gltf["skins"][0]
    joints = skin["joints"]
    assert len(joints) < 256

    weights = accessor(attr["WEIGHTS_0"]).astype(np.float32)
    weights /= np.maximum(weights.sum(axis=1, keepdims=True), 1e-6)
    normals = np.clip(np.round(accessor(attr["NORMAL"]) * 127), -127, 127).astype(np.int8)
    index = accessor(prim["indices"]).astype(np.uint32)
    index = index.astype(np.uint16) if len(accessor(attr["POSITION"])) < 65536 else index

    # 骨架：只收骨頭（不含網格節點），父子關係用骨頭序號
    parent = {c: p for p, n in enumerate(gltf["nodes"]) for c in n.get("children", [])}
    bone_of = {node: i for i, node in enumerate(joints)}
    bones = []
    for node in joints:
        n = gltf["nodes"][node]
        bones.append({
            "name": n["name"].replace("mixamorig:", ""),
            "parent": bone_of.get(parent.get(node), -1),
            "t": n.get("translation", [0, 0, 0]), "r": n.get("rotation", [0, 0, 0, 1]), "s": n.get("scale", [1, 1, 1]),
        })
    # 骨架根節點以上的變換（例如 Armature 的縮放）也要帶上
    root = joints[0]
    chain = []
    while root in parent:
        root = parent[root]
        n = gltf["nodes"][root]
        chain.append({"t": n.get("translation", [0, 0, 0]), "r": n.get("rotation", [0, 0, 0, 1]), "s": n.get("scale", [1, 1, 1])})

    clips = []
    # 各教練匯出的動作順序不同，依名稱挑出遊戲會用到的兩段。
    actions = {a["name"]: a for a in gltf["animations"]}
    for key in ("Walking", "_01a27053_4c6d_7470_bd18_fb7099012536"):
        a = actions[key]
        tracks = []
        for ch in a["channels"]:
            node = ch["target"].get("node")
            if node not in bone_of:
                continue
            s = a["samplers"][ch["sampler"]]
            tracks.append({
                "bone": bone_of[node], "path": ch["target"]["path"],
                "times": b64(accessor(s["input"]).astype(np.float32)),
                "values": b64(accessor(s["output"]).astype(np.float32)),
            })
        clips.append({"name": "Walking" if key == "Walking" else "Smash", "tracks": tracks})

    material = gltf["materials"][prim["material"]]
    texture = gltf["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
    image = Image.open(io.BytesIO(view(gltf["images"][texture["source"]]["bufferView"])))
    jpeg = io.BytesIO()
    image.convert("RGB").resize((TEXTURE, TEXTURE), Image.LANCZOS).save(jpeg, "JPEG", quality=85)

    return {
        "position": b64(accessor(attr["POSITION"]).astype(np.float32)),
        "normal": b64(np.pad(normals, ((0, 0), (0, 1)))),
        "uv": b64(accessor(attr["TEXCOORD_0"]).astype(np.float32)),
        "joints": b64(accessor(attr["JOINTS_0"]).astype(np.uint8)),
        "weights": b64(np.round(weights * 255).astype(np.uint8)),
        "index": b64(index), "index32": index.dtype == np.uint32,
        "inverseBind": b64(accessor(skin["inverseBindMatrices"]).astype(np.float32)),
        "bones": bones, "rootChain": chain, "clips": clips,
        "image": "data:image/jpeg;base64," + base64.b64encode(jpeg.getvalue()).decode(),
    }


def shared_moves(path, keys):
    """劉的模型多帶了幾段動作。7 位骨架名稱相同，只匯出一次，頁面上再套到每位教練身上。
    只留旋轉和 Hips 位移；附上來源骨架的站姿旋轉，頁面用「站姿差」換算到各教練骨架。"""
    data = path.read_bytes()
    length = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20:20 + length])
    blob = data[20 + length + 8:]

    def accessor(i):
        a = gltf["accessors"][i]
        v = gltf["bufferViews"][a["bufferView"]]
        width = WIDTH[a["type"]]
        arr = np.frombuffer(blob[v.get("byteOffset", 0):], COMPONENT[a["componentType"]], a["count"] * width, a.get("byteOffset", 0))
        return arr.reshape(a["count"], width) if width > 1 else arr

    joints = gltf["skins"][0]["joints"]
    name = {n: gltf["nodes"][n]["name"].replace("mixamorig:", "") for n in joints}
    rest = {name[n]: gltf["nodes"][n].get("rotation", [0, 0, 0, 1]) for n in joints}
    actions = {a["name"]: a for a in gltf["animations"]}
    moves = {"rest": rest, "hipsY": gltf["nodes"][joints[0]]["translation"][1], "clips": []}
    for key, label in keys:
        a = actions[key]
        tracks = []
        for ch in a["channels"]:
            node, kind = ch["target"].get("node"), ch["target"]["path"]
            if node not in name or kind == "scale" or (kind == "translation" and name[node] != "Hips"):
                continue
            s = a["samplers"][ch["sampler"]]
            tracks.append({"bone": name[node], "path": kind,
                           "times": b64(accessor(s["input"]).astype(np.float32)),
                           "values": b64(accessor(s["output"]).astype(np.float32))})
        moves["clips"].append({"name": label, "tracks": tracks})
    return moves


expected = set("王林陳蕭黃劉鄭")
missing = expected - {f.stem for f in (HERE / "models").glob("*.glb")}
if missing:
    raise SystemExit(f"Missing coach GLBs: {missing}")
models = {}
for path in sorted((HERE / "models").glob("*.glb")):
    if path.stem not in expected: continue
    models[path.stem] = convert(path)
    print(path.stem, [c["name"] for c in models[path.stem]["clips"]])
moves = shared_moves(HERE / "models" / "劉.glb", (("Wave_One_Hand", "Wave"), ("Hip_Hop_Dance", "Dance")))
print("待命動作", [c["name"] for c in moves["clips"]])
OUT.write_text("/* 由 bingo-src/make_model.py 產生，勿手改 */\nvar COACH_MODELS = "
               + json.dumps(models, ensure_ascii=False) + ";\nvar COACH_MOVES = "
               + json.dumps(moves, ensure_ascii=False) + ";\n", encoding="utf-8")
print(OUT, OUT.stat().st_size // 1024, "KB")
