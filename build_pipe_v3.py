"""PIPE V3: verified in-memory Blender geometry, standalone approval only."""
import base64, gzip, hashlib, json, re, struct
from pathlib import Path

def build_pipe_v3(root, out, old_html):
    parts = root / "assets" / "pipe-2152838-v3-review"
    packed = b"".join((parts / f"part-{i}.bin").read_bytes() for i in range(5))
    assert len(packed) == 2840216 and hashlib.sha256(packed).hexdigest() == "9d18684d4ebffdf00288d3ecbcb6bb82b4e8d565370bdaffcf4bebb49475d8a7"
    raw = gzip.decompress(packed)
    assert len(raw) == 5214784 and hashlib.sha256(raw).hexdigest() == "b46c62fa140e70e161abf122f5658d29351dbf71158eb4377647140fe0ec36bd"
    magic, version, length = struct.unpack_from("<4sII", raw)
    assert magic == b"glTF" and version == 2 and length == len(raw)
    n, tag = struct.unpack_from("<I4s", raw, 12)
    assert tag == b"JSON"
    doc = json.loads(raw[20:20+n])
    assert len(doc["images"]) == 6 and len(doc["meshes"]) == 2
    assert doc["nodes"][0]["children"] == [1,2]
    low = [float("inf")]*3
    high = [-float("inf")]*3
    for p in doc["meshes"][0]["primitives"]:
        a = doc["accessors"][p["attributes"]["POSITION"]]
        for j in range(3):
            low[j] = min(low[j], a["min"][j])
            high[j] = max(high[j], a["max"][j])
    assert all(abs(high[i]-low[i]-d)<.0001 for i,d in enumerate((.75,.77,.22)))
    assert abs(low[1]) < .0001 and abs(low[2]) < .0001
    binary_start = 20+n+8
    for img in doc["images"]:
        v = doc["bufferViews"][img["bufferView"]]
        off = binary_start+v.get("byteOffset",0)
        assert raw[off:off+8] == b"\x89PNG\r\n\x1a\n"
    text = old_html.decode("utf-8")
    viewer = re.search(r'<script type="module">([\s\S]*?)</script>',text).group(1)
    photos = re.findall(r'<img src="(data:image/jpeg;base64,[A-Za-z0-9+/=]+)"',text)
    assert len(photos)>=2 and len(viewer)>900000
    # Publish byte-identical approved V3 to the cabinet; no mesh/material changes.
    cabinet_asset = out / "assets" / "pipe-2152838-v3"
    cabinet_asset.mkdir(parents=True, exist_ok=True)
    (cabinet_asset / "pipe.glb").write_bytes(raw)
    (cabinet_asset / "original.jpg").write_bytes(base64.b64decode(photos[0].split(",",1)[1]))
    assert hashlib.sha256((cabinet_asset / "pipe.glb").read_bytes()).hexdigest() == "b46c62fa140e70e161abf122f5658d29351dbf71158eb4377647140fe0ec36bd"

    page = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PIPE V3 — материал и декор | согласование</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eeece7;color:#252722;font-family:Arial,Helvetica,sans-serif}main{max-width:1450px;margin:auto;padding:32px}header{display:flex;align-items:end;justify-content:space-between;border-bottom:1px solid #d3d0c8;padding-bottom:22px;gap:12px}.eyebrow{font-size:11px;letter-spacing:.18em;color:#686b5e;text-transform:uppercase}h1{font-size:clamp(34px,5vw,62px);font-weight:500;letter-spacing:-.06em;margin:8px 0}.meta{font-size:14px;color:#686b5e}.layout{display:grid;grid-template-columns:1.75fr 1fr;gap:18px;margin-top:22px}.panel{background:#fff;border-radius:12px;border:1px solid #dedbd4;overflow:hidden}.toolbar{display:flex;gap:7px;flex-wrap:wrap;padding:14px;background:#fff}.toolbar button{font:inherit;font-size:12px;padding:9px 12px;border:1px solid #d0d0c7;background:#fff;border-radius:5px;color:#292b26;cursor:pointer}.toolbar button.active{background:#252722;color:#fff;border-color:#252722}.toolbar button:focus-visible{outline:2px solid #315f44}.stage{position:relative;background:radial-gradient(ellipse at 48% 42%,#faf8f3,#ddd9d0)}model-viewer{height:clamp(470px,64vw,690px);width:100%;display:block;--poster-color:transparent;touch-action:pan-y}.caption{font-size:12px;color:#676b61;padding:13px 15px;border-top:1px solid #e8e4df}.title{font-size:14px;font-weight:600;padding:17px 17px 6px}.reference{padding:10px 16px}.reference img{width:100%;display:block;border-radius:7px;object-fit:contain;max-height:350px}.ref-label{font-size:11px;color:#777;margin:7px 0 15px;text-transform:uppercase;letter-spacing:.08em}.info{padding:0 17px 19px;font-size:13px;line-height:1.55}.palette{display:flex;gap:5px;margin:12px 0}.palette span{height:21px;width:33px;border-radius:4px}a{color:inherit}.status{font-size:12px;color:#666;line-height:1.5;margin:18px 0}.error{color:#8e2d15}.footer{border-top:1px solid #d5d0c8;padding-top:12px;margin-top:20px;color:#69695f;font-size:12px}@media(max-width:850px){main{padding:15px}.layout{grid-template-columns:1fr}header{align-items:start;flex-direction:column}model-viewer{height:480px}}@media(max-width:480px){model-viewer{height:400px}.toolbar{padding:9px}.toolbar button{padding:8px}}
</style></head><body><main><header><div><div class="eyebrow">THE CASE / 3D ASSET REVIEW</div><h1>Larvij PIPE / V3</h1><div class="meta">IMR-2152838 · 750 × 770 × 220 мм · настенная полка</div></div><div class="eyebrow">НА СОГЛАСОВАНИЕ</div></header>
<div class="layout"><section class="panel"><div class="toolbar"><button id="full" class="active">С декором</button><button id="bare">Без декора</button><button data-orbit="25deg 75deg 2m">3/4</button><button data-orbit="0deg 90deg 2m">Фронт</button><button data-orbit="90deg 90deg 2m">Сбоку</button><button data-orbit="180deg 90deg 2m">Сзади</button><button data-orbit="0deg 25deg 2m">Сверху</button><button id="detail">Фактура крупно</button></div><div class="stage"><model-viewer id="viewer" camera-controls interaction-prompt="none" shadow-intensity="0" exposure="0.88" camera-orbit="25deg 75deg 2m" camera-target="0m .46m .11m" min-camera-orbit="auto 0deg .24m" max-camera-orbit="auto 180deg 5m" loading="eager" reveal="auto"></model-viewer></div><div class="caption" id="status" role="status">Загрузка 3D-модели…</div></section>
<aside class="panel"><div class="title">Оригинал Larvij PIPE</div><div class="reference"><img src="__PHOTO0__" alt="Фотография оригинальной полки"><div class="ref-label">Оригинал · общий вид</div><img src="__PHOTO1__" alt="Крупный план оригинальной древесины"><div class="ref-label">Оригинал · фактура и крепления</div></div><div class="info"><strong>V3 / новая стилизация</strong><div class="palette"><span style="background:#b8854e"></span><span style="background:#234ba6"></span><span style="background:#d64427"></span><span style="background:#236a52"></span><span style="background:#e5ad23"></span></div>Медовая сосна с продольными волокнами и отдельным рисунком торцов. Кобальтовая керамика, скульптурный декор, цветные книги и журналы, антуриум в рельефном кашпо.<br><br><a href="https://www.inmyroom.ru/products/2152838-polka-pipe-korichnevogo-cveta" target="_blank" rel="noopener">Карточка оригинала ↗</a></div></aside></div>
<div class="footer">V3 — предварительная модель. Геометрия полки сохранена; отделка реконструирована по фотографиям, а оформление декора предложено для кабинета. В интерьер пока не добавлена.</div></main>
<script type="module">__VIEWER__</script>
<script>
const data="__GLB__";
const v=document.getElementById("viewer"),status=document.getElementById("status");
let key="full",urls={};
function bytesFromBase64(s){const a=atob(s),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return b}
function makeBare(raw){
 const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),n=view.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(raw.slice(20,20+n)));
 j.nodes[0].children=[1];
 const t=new TextEncoder().encode(JSON.stringify(j)),pad=(4-t.length%4)%4,N=t.length+pad,tail=raw.slice(20+n),b=new Uint8Array(20+N+tail.length),d=new DataView(b.buffer);
 b.set(raw.slice(0,20));d.setUint32(8,b.length,true);d.setUint32(12,N,true);b.set(t,20);b.fill(32,20+t.length,20+N);b.set(tail,20+N);return b;
}
function setModel(k){key=k;delete document.body.dataset.modelLoaded;v.src=urls[k];v.cameraTarget=k==="full"?"0m .46m .11m":"0m .385m .11m";v.cameraOrbit="25deg 75deg 2m";document.getElementById("full").classList.toggle("active",k==="full");document.getElementById("bare").classList.toggle("active",k==="bare");status.className="caption";status.textContent="Загрузка 3D-модели…"}
v.addEventListener("load",()=>{document.body.dataset.modelLoaded=key;status.textContent="Вращение — мышь или палец · колесо — приближение";});
v.addEventListener("error",()=>{document.body.dataset.modelLoaded="error";status.className="caption error";status.textContent="Не удалось отобразить WebGL-модель."});
document.getElementById("full").onclick=()=>setModel("full");document.getElementById("bare").onclick=()=>setModel("bare");
document.querySelectorAll("[data-orbit]").forEach(b=>b.onclick=()=>{v.cameraTarget=key==="full"?"0m .46m .11m":"0m .385m .11m";v.cameraOrbit=b.dataset.orbit;v.jumpCameraToGoal()});
document.getElementById("detail").onclick=()=>{v.cameraTarget="-.17m .185m .19m";v.cameraOrbit="18deg 82deg .46m";v.jumpCameraToGoal()};
try{const raw=bytesFromBase64(data);urls.full=URL.createObjectURL(new Blob([raw],{type:"model/gltf-binary"}));urls.bare=URL.createObjectURL(new Blob([makeBare(raw)],{type:"model/gltf-binary"}));setModel("full")}catch(e){status.className="caption error";status.textContent="Ошибка чтения модели: "+e.message;document.body.dataset.modelLoaded="error"}
</script></body></html>"""
    # Single-pass replacement: never alter tokens inside the embedded viewer or binary data.
    tokens = {"PHOTO0":photos[0],"PHOTO1":photos[1],"VIEWER":viewer,"GLB":base64.b64encode(raw).decode("ascii")}
    page = re.sub(r"__(PHOTO0|PHOTO1|VIEWER|GLB)__",lambda m:tokens[m.group(1)],page)
    assert page.count('id="viewer"')==1 and "PIPE V3" in page
    assert base64.b64decode(re.search(r'const data="([A-Za-z0-9+/=]+)"',page).group(1)) == raw
    (out / "pipe-2152838-v3-review.html").write_text(page,encoding="utf-8")
    print("PIPE V3 verified: exact GLB checksum, 6 textures, 750x770x220 mm, standalone HTML")
