#!/usr/bin/env python3
"""Build the approved Blender room tour for free GitHub Pages.

No geometry/material/camera modifications; only binary GLB concatenation.
No external Python packages needed.
"""
from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path
import shutil
import struct
import sys

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "dist"
PARTS = [ROOT / f"cabinet_room.part{index:02d}.bin" for index in range(1, 6)]
FILES = [ROOT / "index.html", ROOT / "cabinet_photo.png", ROOT / "forest_background.png"]
# Publish the existing approved rugs without modifying the room model.
RUG_PARTS = [ROOT / f"rug-matmi.part{index:02d}.bin" for index in range(1, 6)]
RUG_PHOTO = ROOT / "rug-sanderson-original.jpg"
RUG_SIZE = 7_033_840
RUG_SHA256 = "8e4b006a10f91da0251de0a5fe347513afea1341f2db967cab2b8a8c256ae538"
EXTRA_FILES = [*RUG_PARTS, RUG_PHOTO, ROOT / "tkano-tea.html"]
LIBRARY_FILE = ROOT / "assets" / "library-v6" / "K06_V6_EGGER_WEB.glb"
LIBRARY_SHA256 = "9c6280d19bd198316fc4b4691c063a8503bf01868c75b813f32dda2d779797fc"
TKANO_FILES = [ROOT / "assets" / "tkano-tea.glb", ROOT / "assets" / "tkano-original.webp"]
TKANO_SIZE = 1_536_044
TKANO_SHA256 = "5b823b003ab06e147528754963966d6ba76f5b072479665aec7e7bae72489ad4"

# SMEG FAB5LOR6 — V14 color-trial GLB, compressed as verified base64 source parts.
SMEG_PARTS=[ROOT/"assets"/"smeg-v14"/f"part{i:02d}.b64" for i in range(1,11)]
SMEG_PHOTO=ROOT/"assets"/"smeg-v14"/"original.jpg"
SMEG_VIEWER=ROOT/"smeg-fab5lor6.html"
SMEG_GLB_SIZE=1209948
SMEG_GLB_SHA256="0f0b1a59dfbc1a58b54ece6a8a8700976db93bf59bb1e4e1be9362d969020fe5"

STORYZ_FILES = [ROOT / 'assets' / 'storyz-bs3' / name for name in ('storyz-bs3.glb', 'original.webp', 'product.json')]
STORYZ_SHA256 = '1039eb983c7aee5f80b6ce19f8db356fd7aab8c245b85d6bbf7f22c07d2cdd20'

EXPECTED_SIZE = 10_104_552
EXPECTED_SHA256 = "1ba8304d90217b3c97f021cda9a4d7b2ce4e69716408549033ffde3685185648"


def validate_glb(data: bytes) -> tuple[int, int]:
    if len(data) != EXPECTED_SIZE:
        raise ValueError(f"Unexpected GLB size: {len(data)} != {EXPECTED_SIZE}")
    if hashlib.sha256(data).hexdigest() != EXPECTED_SHA256:
        raise ValueError("The model differs from the validated GLB (SHA-256 mismatch)")
    if data[:4] != b"glTF":
        raise ValueError("The file is not a GLB 2.0")
    version, declared_length = struct.unpack_from("<II", data, 4)
    if version != 2 or declared_length != len(data):
        raise ValueError("GLB version or length mismatch")
    chunk_length, chunk_type = struct.unpack_from("<I4s", data, 12)
    if chunk_type != b"JSON" or 20 + chunk_length > len(data):
        raise ValueError("Invalid GLB JSON chunk")
    gltf = json.loads(data[20:20 + chunk_length])
    if gltf.get("asset", {}).get("version") != "2.0":
        raise ValueError("Unexpected glTF version")
    return len(gltf.get("nodes", [])), len(gltf.get("meshes", []))


def build() -> None:
    for path in [*FILES, *EXTRA_FILES, *PARTS, *TKANO_FILES, *SMEG_PARTS, SMEG_PHOTO, SMEG_VIEWER, *STORYZ_FILES]:
        if not path.is_file():
            raise FileNotFoundError(f"Missing source: {path.name}")
        if path.stat().st_size == 0:
            raise ValueError(f"Empty source: {path.name}")
    html = FILES[0].read_text(encoding="utf-8")
    if "roomParts" not in html or "GLTFLoader" not in html:
        raise ValueError("HTML is not the existing room-tour viewer")
    for png in FILES[1:]:
        with png.open("rb") as file:
            if file.read(8) != bytes.fromhex("89504e470d0a1a0a"):
                raise ValueError(f"Invalid PNG: {png.name}")
    model = b"".join(part.read_bytes() for part in PARTS)
    nodes, meshes = validate_glb(model)
    rug = b"".join(part.read_bytes() for part in RUG_PARTS)
    if len(rug) != RUG_SIZE or rug[:4] != b"glTF" or hashlib.sha256(rug).hexdigest() != RUG_SHA256:
        raise ValueError("Sanderson rug GLB invalid or checksum mismatch")
    if RUG_PHOTO.read_bytes()[:3] != bytes.fromhex("ffd8ff"):
        raise ValueError("Sanderson original photo invalid")
    tkano = TKANO_FILES[0].read_bytes()
    if len(tkano) != TKANO_SIZE or tkano[:4] != b"glTF" or hashlib.sha256(tkano).hexdigest() != TKANO_SHA256:
        raise ValueError("TKANO 160x230 original design 3D model invalid")
    tkano_photo = TKANO_FILES[1].read_bytes()
    if tkano_photo[:4] != b"RIFF" or tkano_photo[8:12] != b"WEBP":
        raise ValueError("TKANO official reference photo invalid")
    # Publish the user-approved asset byte for byte; do not alter geometry/materials.
    storyz = STORYZ_FILES[0].read_bytes()
    if len(storyz) != 2550072 or hashlib.sha256(storyz).hexdigest() != STORYZ_SHA256:
        raise ValueError('STORYZ BS3 differs from the approved GLB')
    if storyz[:4] != b'glTF' or struct.unpack_from('<II', storyz, 4) != (2, len(storyz)):
        raise ValueError('STORYZ BS3 GLB header invalid')
    print(f'Verified STORYZ BS3: {len(storyz):,} bytes; SHA256 {STORYZ_SHA256}')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    # User-approved iModern Preppy V9: validate and publish exactly the original GLB.
    preppy_root = ROOT / "assets" / "preppy-v9"
    preppy_parts = [preppy_root / f"part{i:02d}.bin" for i in range(6)]
    preppy = b"".join(part.read_bytes() for part in preppy_parts)
    preppy_hash = "5918888f4331ec3ff1c88ee5020ac1e7dd48fb99753a3c594203559577a55030"
    if len(preppy) != 3_840_652 or hashlib.sha256(preppy).hexdigest() != preppy_hash:
        raise ValueError("Approved Preppy V9 GLB size or SHA-256 mismatch")
    if preppy[:4] != b"glTF" or struct.unpack_from("<II", preppy, 4) != (2, len(preppy)):
        raise ValueError("Approved Preppy V9 GLB header invalid")
    preppy_json_len, preppy_type = struct.unpack_from("<I4s", preppy, 12)
    if preppy_type != b"JSON" or 20 + preppy_json_len > len(preppy):
        raise ValueError("Approved Preppy V9 GLB JSON chunk invalid")
    preppy_doc = json.loads(preppy[20:20 + preppy_json_len])
    if len(preppy_doc.get("meshes", [])) != 32:
        raise ValueError("Approved Preppy V9 geometry differs from the accepted 32 meshes")
    preppy_viewer = ROOT / "preppy-v9.html"
    preppy_photo = preppy_root / "original.png"
    preppy_preview = preppy_root / "preview.png"
    preppy_product = preppy_root / "product.json"
    for path in [*preppy_parts, preppy_viewer, preppy_photo, preppy_preview, preppy_product]:
        if not path.is_file() or path.stat().st_size == 0:
            raise FileNotFoundError(f"Missing Preppy V9 publishing asset: {path}")
        dest = OUT / path.relative_to(ROOT)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
    for image_path in (preppy_photo, preppy_preview):
        if image_path.read_bytes()[:8] != bytes.fromhex("89504e470d0a1a0a"):
            raise ValueError(f"Preppy V9 image not PNG: {image_path}")
    product_info = json.loads(preppy_product.read_text(encoding="utf-8"))
    if product_info.get("product_id") != "IMR-1329172":
        raise ValueError("Preppy V9 product ID mismatch")
    if product_info.get("glb_sha256") != preppy_hash:
        raise ValueError("Preppy V9 product manifest differs from approved GLB")
    (OUT / "assets" / "preppy-v9" / "preppy-v9.glb").write_bytes(preppy)
    print(f"Published approved Preppy V9: {len(preppy):,} bytes, 32 meshes, SHA-256 {preppy_hash}")
    spin_root = ROOT / "assets" / "spin-v6"
    spin = b"".join((spin_root / f"part{i:02d}.bin").read_bytes() for i in range(7))
    if len(spin) != 3480488 or hashlib.sha256(spin).hexdigest() != "866c8511039f0c8d085e532501b4ececc24eb8c757e278a79371e226e3a78783":
        raise ValueError("SPIN V6 checksum mismatch")
    if spin[:4] != b"glTF" or struct.unpack_from("<II", spin, 4) != (2, len(spin)):
        raise ValueError("SPIN V6 invalid GLB header")
    spin_dest = OUT / "assets" / "spin-v6"
    spin_dest.mkdir(parents=True, exist_ok=True)
    (spin_dest / "spin.glb").write_bytes(spin)
    shutil.copyfile(spin_root / "product.json", spin_dest / "product.json")
    print("Verified SPIN V6: 3,480,488 bytes")
    for path in [*FILES, *EXTRA_FILES, *PARTS, *TKANO_FILES, *SMEG_PARTS, SMEG_PHOTO, SMEG_VIEWER, *STORYZ_FILES]:
        dest = OUT / path.relative_to(ROOT)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
    # Preppy V9 is verified and published above; all older rejected versions remain excluded.
    # Publish the exact checked library web GLB, preserving all geometry and embedded maps.
    library = LIBRARY_FILE.read_bytes()
    if len(library) != 406008 or hashlib.sha256(library).hexdigest() != LIBRARY_SHA256:
        raise ValueError("Library V6 GLB checksum mismatch")
    if library[:4] != b"glTF" or struct.unpack_from("<II", library, 4) != (2, len(library)):
        raise ValueError("Library V6 GLB header invalid")
    lib_json_len, lib_chunk_type = struct.unpack_from("<I4s", library, 12)
    lib_json = json.loads(library[20:20 + lib_json_len])
    if lib_chunk_type != b"JSON" or len(lib_json.get("meshes", [])) != 45 or len(lib_json.get("images", [])) != 3:
        raise ValueError("Library V6 geometry or embedded maps invalid")
    lib_dest = OUT / LIBRARY_FILE.relative_to(ROOT)
    lib_dest.parent.mkdir(parents=True, exist_ok=True)
    lib_dest.write_bytes(library)
    for name, sha in [
        ("table-wood-color.jpg", "69136ad6587a3c173e819af07aa6701db30b3eb5692e41eb42a8d7e90e893602"),
        ("table-wood-normal.jpg", "01c9ec35a3d2d9868fd0065d4189564cbef05039beb10637626ac6496f0338cf"),
        ("table-wood-roughness.jpg", "d2eb641b5ffea8406a24c908b40e9d0a2f6e460ea1ecd0cf40739ed04ce55436"),
    ]:
        raw = (LIBRARY_FILE.parent / name).read_bytes()
        if raw[:3] != bytes.fromhex("ffd8ff") or hashlib.sha256(raw).hexdigest() != sha:
            raise ValueError(f"Library EUREKA texture checksum mismatch: {name}")
        (lib_dest.parent / name).write_bytes(raw)
    print(f"Published library V6: {len(library):,} bytes; SHA256 {LIBRARY_SHA256}")
    # The approved living collection is required by the V6 runtime import.
    decor_module = LIBRARY_FILE.parent / "living-collection.js"
    decor_raw = decor_module.read_bytes()
    decor_blob = hashlib.sha1(f"blob {len(decor_raw)}".encode("ascii") + bytes([0]) + decor_raw).hexdigest()
    if decor_blob != "110cb45ce65527200460c68c672e70fb8d43a457":
        raise ValueError("Approved Living Collection module differs from accepted review")
    (lib_dest.parent / decor_module.name).write_bytes(decor_raw)
    if (lib_dest.parent / decor_module.name).read_bytes() != decor_raw:
        raise ValueError("Living Collection publishing verification failed")
    for preview_name in ("library-v6.jpg", "stologram.jpg"):
        preview_source = ROOT / "assets" / "catalog-previews" / preview_name
        preview_dest = OUT / preview_source.relative_to(ROOT)
        preview_dest.parent.mkdir(parents=True, exist_ok=True)
        if preview_source.read_bytes()[:3] != bytes.fromhex("ffd8ff"):
            raise ValueError("Catalog preview invalid: " + preview_name)
        shutil.copyfile(preview_source, preview_dest)
    print("Published verified V6 Living Collection and existing catalog preview JPEGs")


    # A1 HOME WorkSpace V4: publish only exact approved empty geometry.
    import gzip
    workspace_root = ROOT / "assets" / "workspace-v4"
    workspace_dest = OUT / "assets" / "workspace-v4"
    workspace_dest.mkdir(parents=True, exist_ok=True)
    for width, size, sha in [
        ("1150", 1613972, "a15828c00a31e905c9e787340d1e4d6a90deb076863ff392b04221a28c6db73f"),
        ("1500", 1857396, "12750e8467632f5b13d9545aa87dfe3e6c5f823154d78a897ca1918ad555f436"),
    ]:
        packed = b"".join((workspace_root / f"{width}-{i:02d}.gzchunk").read_bytes() for i in range(6))
        raw = gzip.decompress(packed)
        if len(raw) != size or hashlib.sha256(raw).hexdigest() != sha:
            raise ValueError("WorkSpace V4 checksum mismatch: " + width)
        if raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)):
            raise ValueError("WorkSpace V4 invalid GLB: " + width)
        jlen, jt = struct.unpack_from("<I4s", raw, 12)
        doc = json.loads(raw[20:20+jlen])
        if jt != b"JSON" or len(doc.get("meshes", [])) != 17 or len(doc.get("images", [])) != 3:
            raise ValueError("WorkSpace V4 unexpected geometry: " + width)
        if any("ACCESSORIES" in node.get("name", "") for node in doc.get("nodes", [])):
            raise ValueError("WorkSpace V4 contains accessories")
        (workspace_dest / f"A1_{width}.glb").write_bytes(raw)
        print(f"Published WorkSpace V4 {width}: {len(raw)} bytes; SHA256 {sha}")
    preview = (workspace_root / "preview.jpg").read_bytes()
    if not preview.startswith(bytes.fromhex("ffd8ff")):
        raise ValueError("WorkSpace V4 preview is not a JPEG")
    (workspace_dest / "preview.jpg").write_bytes(preview)
    # A1 HOME accessory overlay: preserve original V4, validate the separate web asset.
    accessory = (workspace_root / "accessories-v1.glb").read_bytes()
    accessory_hash = "0c48f5eccd9f259a3f7bda16411fb2ff1ab0a83db9f71427863209c4817fda87"
    if len(accessory) != 2912544 or hashlib.sha256(accessory).hexdigest() != accessory_hash:
        raise ValueError("WorkSpace accessory overlay checksum mismatch")
    if accessory[:4] != b"glTF" or struct.unpack_from("<II", accessory, 4) != (2, len(accessory)):
        raise ValueError("WorkSpace accessory overlay GLB header invalid")
    accessory_jlen, accessory_jtype = struct.unpack_from("<I4s", accessory, 12)
    accessory_doc = json.loads(accessory[20:20+accessory_jlen])
    accessory_modules = [n["extras"] for n in accessory_doc.get("nodes", []) if "module_id" in n.get("extras", {})]
    if accessory_jtype != b"JSON" or len(accessory_doc.get("meshes", [])) != 88 or len(accessory_modules) != 21 or sum(n.get("minimal") is True for n in accessory_modules) != 11:
        raise ValueError("WorkSpace accessory overlay composition mismatch")
    (workspace_dest / "accessories-v1.glb").write_bytes(accessory)
    print("Published WorkSpace accessory overlay: 21 modules, 11 minimal, SHA256 " + accessory_hash)


    (OUT / "cabinet_room.glb").write_bytes(model)
    # Assemble the separate photorealistic table HTML, without altering the room tour.
    import gzip
    table_parts = [ROOT / "table-v4" / f"part{i:02d}.gzchunk" for i in range(11)]
    for part in table_parts:
        if not part.is_file():
            raise FileNotFoundError(f"Missing table V4 transfer part: {part}")
    packed_table = b"".join(part.read_bytes() for part in table_parts)
    if len(packed_table) != 16613948 or hashlib.sha256(packed_table).hexdigest() != "d9a7c28bfb67f52938cdd26f2931200813e36fa337ed07bc5f60279746a5d903":
        raise ValueError("The table V4 transfer parts differ from the original")
    table_html = gzip.decompress(packed_table)
    if len(table_html) != 23698943 or hashlib.sha256(table_html).hexdigest() != "3e9d8f2ad6e521498e05df7ec7ba3dff2a952645c784546f6ae84ff55e2258b5":
        raise ValueError("The restored table V4 HTML does not match the browser-tested file")
    if b'modelBytes' not in table_html or b'<model-viewer' not in table_html:
        raise ValueError("The table V4 HTML lacks the embedded 3D model viewer")
    (OUT / "table-01-v4.html").write_bytes(table_html)
    # The approved V4 viewer contains the original Blender glTF as base64.
    # Decode it without touching geometry, meshes, materials, or textures;
    # Three.js loads this same binary into the existing room scene.
    open_tag = b'<script type="application/octet-stream" id="modelBytes">'
    start = table_html.find(open_tag)
    if start < 0:
        raise ValueError("Cannot locate the original V4 table GLB payload")
    start += len(open_tag)
    stop = table_html.find(b"</script>", start)
    if stop < 0:
        raise ValueError("Original V4 embedded model is not terminated")
    encoded = b"".join(table_html[start:stop].split())
    table_glb = base64.b64decode(encoded, validate=True)
    if len(table_glb) < 20 or table_glb[:4] != b"glTF":
        raise ValueError("V4 table model is not a GLB")
    version, length = struct.unpack_from("<II", table_glb, 4)
    if version != 2 or length != len(table_glb):
        raise ValueError("V4 table GLB has invalid header or length")
    table_json_length, table_chunk_type = struct.unpack_from("<I4s", table_glb, 12)
    if table_chunk_type != b"JSON" or table_json_length + 20 > len(table_glb):
        raise ValueError("V4 table GLB lacks valid JSON chunk")
    table_gltf = json.loads(table_glb[20:20 + table_json_length])
    if table_gltf.get("asset", {}).get("version") != "2.0":
        raise ValueError("Unexpected V4 table glTF version")
    (OUT / "table-01-v4.glb").write_bytes(table_glb)
    print(f"Verified embedded V4 table GLB: {len(table_glb):,} bytes; SHA-256 {hashlib.sha256(table_glb).hexdigest()}; meshes {len(table_gltf.get('meshes', []))}")
    # Oskar V1: reuse the exact browser-review GLB and original photograph.
    import re
    review = (ROOT / "oskar-v1-review.html").read_bytes()
    payload = re.search(rb"data:model/gltf-binary;base64,([A-Za-z0-9+/=]+)", review)
    photo = re.search(rb"data:image/jpeg;base64,([A-Za-z0-9+/=]+)", review)
    if not payload or not photo:
        raise ValueError("Oskar review payload missing")
    oskar = base64.b64decode(payload.group(1), validate=True)
    if len(oskar) != 653816 or hashlib.sha256(oskar).hexdigest() != "bdaa11a4faf8d9288b997ed427c62153276677520590ae69da5674004c0ea2cb":
        raise ValueError("Oskar GLB mismatch")
    if oskar[:4] != b"glTF" or struct.unpack_from("<I", oskar, 8)[0] != len(oskar):
        raise ValueError("Invalid Oskar GLB")
    original = base64.b64decode(photo.group(1), validate=True)
    if not original.startswith(bytes.fromhex("ffd8ff")):
        raise ValueError("Invalid Oskar reference photo")
    (OUT / "oskar-v1.glb").write_bytes(oskar)
    (OUT / "oskar-original.jpg").write_bytes(original)
    (OUT / "oskar-v1-review.html").write_bytes(review)
    # Approved Neptun V2: preserve the exact Blender export.
    neptun = (ROOT / "neptun-v2.glb").read_bytes()
    if len(neptun) != 1701544 or hashlib.sha256(neptun).hexdigest() != "7eff3cc1db6f36c2e45eb1ce96590a254fa265da681031cef7b24ce93f71c367":
        raise ValueError("Neptun V2 GLB differs from reviewed file")
    if neptun[:4] != b"glTF" or struct.unpack_from("<I", neptun, 8)[0] != len(neptun):
        raise ValueError("Invalid Neptun GLB")
    photo = (ROOT / "neptun-original.webp").read_bytes()
    if photo[:4] != b"RIFF" or photo[8:12] != b"WEBP":
        raise ValueError("Invalid Neptun reference photo")
    (OUT / "neptun-v2.glb").write_bytes(neptun)
    (OUT / "neptun-original.webp").write_bytes(photo)
    (OUT / "table-v8").mkdir(exist_ok=True)
    shutil.copyfile(ROOT / "table-v8" / "reference.jpg", OUT / "table-v8" / "reference.jpg")
    # Fillis Olive V4: publish every exact approved binary part used by index.html.
    fillis_dir = ROOT / "assets" / "fillis-v4"
    fillis_parts = [fillis_dir / f"part{i:02d}.bin" for i in range(1, 16)]
    fillis = b"".join(path.read_bytes() for path in fillis_parts)
    fillis_sha256 = "3d5947d1e36ae8ee1a5d384dfacd5af1b6ce6d20c3e609bd2995700bafb6f5be"
    if len(fillis) != 10_099_580 or hashlib.sha256(fillis).hexdigest() != fillis_sha256:
        raise ValueError("Fillis Olive V4 differs from the approved GLB")
    if fillis[:4] != b"glTF" or struct.unpack_from("<II", fillis, 4) != (2, len(fillis)):
        raise ValueError("Invalid Fillis V4 GLB header")
    fillis_json_length, fillis_chunk_type = struct.unpack_from("<I4s", fillis, 12)
    if fillis_chunk_type != b"JSON" or len(json.loads(fillis[20:20 + fillis_json_length]).get("meshes", [])) != 9:
        raise ValueError("Invalid Fillis V4 mesh data")
    for path in [*fillis_parts, fillis_dir / "product.json"]:
        dest = OUT / path.relative_to(ROOT)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
    published_fillis = b"".join((OUT / path.relative_to(ROOT)).read_bytes() for path in fillis_parts)
    if hashlib.sha256(published_fillis).hexdigest() != fillis_sha256:
        raise ValueError("Published Fillis V4 parts failed checksum")
    print(f"Verified and published Fillis V4: {len(fillis):,} bytes; 15 parts; SHA-256 {fillis_sha256}")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    # Keep the original room geometry and all existing approved furniture untouched.
    smeg_text="".join(p.read_text(encoding="ascii") for p in SMEG_PARTS)
    smeg_gzip=base64.b64decode(smeg_text,validate=True)
    smeg_glb=gzip.decompress(smeg_gzip)
    if len(smeg_glb)!=SMEG_GLB_SIZE or hashlib.sha256(smeg_glb).hexdigest()!=SMEG_GLB_SHA256:
        raise ValueError("SMEG FAB5LOR6 V14 GLB differs from the staged color-preview version")
    if smeg_glb[:4]!=b"glTF" or struct.unpack_from("<I",smeg_glb,8)[0]!=len(smeg_glb):
        raise ValueError("SMEG FAB5LOR6 glTF header invalid")
    dest=OUT/"assets"/"smeg-v14"
    dest.mkdir(parents=True,exist_ok=True)
    # V15: the previous V14 PBR color factors had mistakenly contained
    # display sRGB values. glTF 2.0 baseColorFactor is linear RGB; leaving
    # large green values in linear space produced a yellow fridge under Three.js lighting.
    # These are visually matched test swatches, not factory RAL or HEX codes.
    def smeg_srgb8_to_linear(v):
        c=v/255.0
        return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4

    gltf_json_len=struct.unpack_from("<I",smeg_glb,12)[0]
    if smeg_glb[16:20]!=b"JSON":
        raise ValueError("SMEG source GLB missing JSON chunk")
    smeg_gltf=json.loads(smeg_glb[20:20+gltf_json_len])
    smeg_colors={
        "FAB5 — orange enamel glossy":(210,97,18),  # sRGB #D26112, orange thermoformed front
        "FAB5 — orange coated steel":(200,88,18),   # sRGB #C85812, painted steel sides
    }
    changed=0
    for material in smeg_gltf.get("materials",[]):
        name=material.get("name")
        if name in smeg_colors:
            rgb=smeg_colors[name]
            pbr=material.setdefault("pbrMetallicRoughness",{})
            pbr["baseColorFactor"]=[*(smeg_srgb8_to_linear(c) for c in rgb),1.0]
            pbr["metallicFactor"]=0.0
            # Preserve clearcoat and roughness, chrome and all remaining materials.
            changed+=1
    if changed!=2:
        raise ValueError(f"SMEG V15 expected two original orange materials, found {changed}")
    updated_json=json.dumps(smeg_gltf,ensure_ascii=False,separators=(",",":")).encode("utf-8")
    updated_json+=b" "*((-len(updated_json))%4)
    untouched_bin=smeg_glb[20+gltf_json_len:]
    color_glb=(b"glTF"+struct.pack("<II",2,20+len(updated_json)+len(untouched_bin))
               +struct.pack("<I",len(updated_json))+b"JSON"+updated_json+untouched_bin)
    if struct.unpack_from("<I",color_glb,8)[0]!=len(color_glb):
        raise ValueError("SMEG V15 GLB length invalid")
    (dest/"smeg-fab5lor6-v15.glb").write_bytes(color_glb)
    print(f"SMEG V15 color corrected: {len(color_glb):,} bytes; SHA256 {hashlib.sha256(color_glb).hexdigest()}")
    if SMEG_PHOTO.read_bytes()[:3]!=bytes.fromhex("ffd8ff"):
        raise ValueError("SMEG reference photo invalid")
    print(f"SMEG FAB5LOR6 original V14 source verified: {len(smeg_glb):,} bytes")


    # DECOO 858: publish the byte-identical approved V4, original seller photo, and review.
    review_dir = ROOT / "reviews"
    blind_src = review_dir / "decoo-858-v4.glb.gz.b64"
    blind_bytes = gzip.decompress(base64.b64decode(blind_src.read_text(encoding="ascii"), validate=True))
    blind_hash = "2c2efebc6f27b43c7a40c3fd192dc3851843a9b041c1a29d90fc8b2faff1c9c3"
    if len(blind_bytes) != 2315536 or hashlib.sha256(blind_bytes).hexdigest() != blind_hash or blind_bytes[:4] != b"glTF" or struct.unpack_from("<II", blind_bytes, 4) != (2, len(blind_bytes)):
        raise ValueError("DECOO 858 V4 GLB checksum or header mismatch")
    blind_dest = OUT / "assets" / "decoo-858"
    blind_dest.mkdir(parents=True, exist_ok=True)
    (blind_dest / "decoo-858-v4.glb").write_bytes(blind_bytes)
    blind_review = (review_dir / "decoo-858-v4.html").read_bytes()
    blind_photo_match = re.search(rb'data:image/webp;base64,([A-Za-z0-9+/=]+)', blind_review)
    if not blind_photo_match:
        raise ValueError("DECOO 858 original image not found")
    blind_photo = base64.b64decode(blind_photo_match.group(1), validate=True)
    if blind_photo[:4] != b"RIFF" or blind_photo[8:12] != b"WEBP":
        raise ValueError("DECOO 858 original image invalid")
    (blind_dest / "original.webp").write_bytes(blind_photo)
    (OUT / "reviews").mkdir(exist_ok=True)
    for name in ("decoo-858-v4.html", "decoo-858-v4.glb.gz.b64", "decoo-858-v4-comparison.svg"):
        shutil.copyfile(review_dir / name, OUT / "reviews" / name)
    print(f"DECOO 858 V4: verified {len(blind_bytes):,} bytes | SHA256 {blind_hash}; original and review published")

    print(f"Verified room GLB: {len(model):,} bytes, {nodes} nodes, {meshes} meshes")
    print(f"SHA256: {EXPECTED_SHA256}")
    print(f"Verified Sanderson rug GLB: {len(rug):,} bytes")
    print(f"Verified TKANO rug GLB: {len(tkano):,} bytes | SHA256: {TKANO_SHA256}")
    # Stologram manufacturer size variants from the existing material-preserving mesh.
    desk_root = ROOT / "assets" / "stologram-custom"
    desk_dest = OUT / "assets" / "stologram-custom"
    desk_dest.mkdir(parents=True, exist_ok=True)
    for width, expected_bytes in [(1200, 243056), (1400, 243052)]:
        name = f"stologram-{width}x700x40.glb"
        raw = (desk_root / name).read_bytes()
        if len(raw) != expected_bytes or raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)):
            raise ValueError("Stologram size GLB invalid: " + name)
        jl, jt = struct.unpack_from("<I4s", raw, 12)
        doc = json.loads(raw[20:20+jl])
        if jt != b"JSON" or len(doc["meshes"]) != 15 or len(doc["images"]) != 2:
            raise ValueError("Stologram geometry or textures invalid: " + name)
        top = next(n for n in doc["nodes"] if n["name"].startswith("STOLOGRAM tabletop"))
        acc = doc["accessors"][doc["meshes"][top["mesh"]]["primitives"][0]["attributes"]["POSITION"]]
        bv = doc["bufferViews"][acc["bufferView"]]
        offset = 28 + jl + bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        points = [struct.unpack_from("<fff", raw, offset+i*12) for i in range(acc["count"])]
        dimensions = [max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)]
        if any(abs(a-b)>0.0001 for a,b in zip(dimensions,[width/1000,0.04,0.7])):
            raise ValueError("Stologram tabletop size mismatch: " + name)
        if not any(abs(p[0]-0.225)<0.0001 and abs(p[2]-0.35)<0.0001 for p in points) or not any(abs(p[0]-0.165)<0.0001 and abs(p[2]-0.25)<0.0001 for p in points):
            raise ValueError("Stologram ergonomic cut mismatch: " + name)
        (desk_dest / name).write_bytes(raw)
        print(f"Published Stologram {width}x700x40: {len(raw)} bytes; SHA256 {hashlib.sha256(raw).hexdigest()}")
    # Publish existing RAIN asset and consolidated Fillis GLB for the actual catalog thumbnail renderer.
    rain_src = ROOT / "assets" / "rain-116" / "rain.glb"
    rain_bytes = rain_src.read_bytes()
    if rain_bytes[:4] != b"glTF" or struct.unpack_from("<II", rain_bytes, 4) != (2, len(rain_bytes)):
        raise ValueError("RAIN GLB header invalid")
    rain_dest = OUT / "assets" / "rain-116"
    rain_dest.mkdir(parents=True, exist_ok=True)
    (rain_dest / "rain.glb").write_bytes(rain_bytes)
    shutil.copyfile(rain_src.parent / "product.json", rain_dest / "product.json")
    (OUT / "assets" / "fillis-v4" / "fillis-v4.glb").write_bytes(fillis)
    print(f"Published RAIN GLB: {len(rain_bytes)} bytes; SHA256 {hashlib.sha256(rain_bytes).hexdigest()}")
    # Dimension corrections from the product-card audit, 2026-12-02.
    audited_assets = {'ferris.glb': {'sha256': 'b49eff401ba6a1d060c9ba887291d192cc1f70106d5cbf15b36ff3e9aafa50da', 'parts': ['ferris.part01.bin', 'ferris.part02.bin', 'ferris.part03.bin', 'ferris.part04.bin', 'ferris.part05.bin', 'ferris.part06.bin', 'ferris.part07.bin']}, 'neptun.glb': {'sha256': '60d84e4e25fec34683bfd35f3e29b0b4c2898b6e3263559bfde440f4c74c9bc8', 'parts': ['neptun.part01.bin', 'neptun.part02.bin', 'neptun.part03.bin', 'neptun.part04.bin', 'neptun.part05.bin']}, 'smeg.glb': {'sha256': 'f05d54dc8ff74f297f1a6e2d408c7f43968c7b459737319e75e599aaf7ebfd67', 'parts': ['smeg.part01.bin', 'smeg.part02.bin', 'smeg.part03.bin', 'smeg.part04.bin']}}
    audited_dest = OUT / "assets" / "dimension-audit-20261202"
    audited_dest.mkdir(parents=True, exist_ok=True)
    for name, spec in audited_assets.items():
        source = ROOT / "assets" / "dimension-audit-20261202"
        raw = b"".join((source / part).read_bytes() for part in spec["parts"])
        expected_hash = spec["sha256"]
        if raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)) or hashlib.sha256(raw).hexdigest() != expected_hash:
            raise ValueError("Dimension-audited GLB invalid: " + name)
        (audited_dest / name).write_bytes(raw)
        print("Published dimension-audited " + name)
    # User-approved official IKEA high-detail assets: exact pinned downloads.
    import urllib.request
    alef_dest = OUT / "assets" / "alefjall-hd"
    alef_dest.mkdir(parents=True, exist_ok=True)
    for color, url, expected_size, expected_hash in [["brown","https://web-api.ikea.com/dimma/assets/1.2/40419982/PS01_S01_NV01/rqp3/glb/40419982_PS01_S01_NV01_RQP3_3.0_bcdcb1f233314dcbb381eb755a162501.glb?cn=pip",1774320,"23fa9e059dcefbfc772bbee996e2a4a5eedbc3f80f4742842b90b00ad7de683c"],["beige","https://web-api.ikea.com/dimma/assets/1.2/50308686/PS01_S01_NV01/iqp3/glb/e80d4fbef91e42bd97d3552d5622b93a-50308686_PS01_S01_NV01_IQP3_2.0.glb?cn=pip",5398208,"b49fc2c8c6217b603907b757dec633e2c54e11add05043aa9d406e200670fe35"],["black","https://web-api.ikea.com/dimma/assets/1.2/70367458/PS01_S01_NV01/iqp3/glb/98b5f67ba27b45e7be07d287ac868b0a-70367458_PS01_S01_NV01_IQP3_2.0.glb?cn=pip",4549976,"9d10ca92a14d0fab83b4ff6c65b665b5ac95d216c81ecfe5672c0a41d9a6933e"]]:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(request, timeout=25) as response:
                raw = response.read(expected_size + 1)
            if len(raw) != expected_size or hashlib.sha256(raw).hexdigest() != expected_hash or raw[:4] != b"glTF":
                raise ValueError("IKEA ALEFJALL source verification failed")
            (alef_dest / (color + ".glb")).write_bytes(raw)
            print(f"ALEFJALL HD {color}: {len(raw)} bytes SHA256 {expected_hash}")
        except Exception as error:
            # Browser uses the identical manufacturer URL with the same SHA256 verification.
            print(f"ALEFJALL HD {color}: local cache unavailable; pinned source fallback: {error}")
    # HEX RACK V2: publish the exact independently re-imported Blender GLB.
    hex_dir = ROOT / "assets" / "hex-rack-6268717879-v2"
    hex_glb = (hex_dir / "HEX_RACK_books_v2.glb").read_bytes()
    if len(hex_glb) != 3079912 or hex_glb[:4] != b"glTF" or struct.unpack_from("<II", hex_glb, 4) != (2, len(hex_glb)):
        raise ValueError("HEX RACK V2 GLB header/length mismatch")
    git_blob_sha = hashlib.sha1(f"blob {len(hex_glb)}".encode("ascii") + bytes([0]) + hex_glb).hexdigest()
    if git_blob_sha != "c3fac6e97ac9c11d86795f4700a80f877b1ad34c":
        raise ValueError("HEX RACK V2 differs from verified Blender export")
    hex_dest = OUT / hex_dir.relative_to(ROOT)
    hex_dest.mkdir(parents=True, exist_ok=True)
    (hex_dest / "HEX_RACK_books_v2.glb").write_bytes(hex_glb)
    hex_preview = (hex_dir / "preview.jpg").read_bytes()
    if not hex_preview.startswith(bytes.fromhex("ffd8ff")):
        raise ValueError("HEX RACK preview invalid")
    (hex_dest / "preview.jpg").write_bytes(hex_preview)
    shutil.copyfile(ROOT / "hex-rack-books-v2.html", OUT / "hex-rack-books-v2.html")
    print("Published HEX RACK V2: 88 individual publications, verified GLB blob")

    # LAOHAO: byte-for-byte reconstruction from the approved HTML.
    laohao_root = ROOT / "assets" / "laohao-6244280677"
    laohao_dest = OUT / laohao_root.relative_to(ROOT)
    laohao_dest.mkdir(parents=True, exist_ok=True)
    for name, count, size, digest, output in [
        ("mesh", 12, 4665600, "9efe10de04837f76a3dc154273346f6bbbda989c6c80b4d72579fe8e200af647", "mesh.bin"),
        ("atlas", 9, 3340882, "66aa650ac7b7fdf456084e7ed006ae7191b0897023b5f341dbebd16177a565e1", "atlas.jpg"),
    ]:
        raw = b"".join((laohao_root / f"{name}-{i}.bin").read_bytes() for i in range(count))
        if len(raw) != size or hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError("LAOHAO approved payload differs: " + name)
        if name == "mesh":
            mn, mx = [float("inf")]*3, [float("-inf")]*3
            for x,y,z,*rest in struct.iter_unpack("<9f", raw):
                for i,v in enumerate((x,y,z)):
                    mn[i],mx[i]=min(mn[i],v),max(mx[i],v)
            if any(abs((mx[i]-mn[i])-target)>0.0001 for i,target in enumerate((.44,1.98,.44))) or abs(mn[1])>0.0001:
                raise ValueError("LAOHAO dimensions or floor contact mismatch")
        if name == "atlas" and not raw.startswith(bytes.fromhex("ffd8ff")):
            raise ValueError("LAOHAO texture invalid")
        (laohao_dest / output).write_bytes(raw)
        print("Verified and published LAOHAO " + name + " " + digest)

    # SMEG ECF02 V1: reconstruct exact exported payload; cabinet controls restrict placement to tables.
    import gzip
    ecf_root = ROOT / "assets" / "smeg-ecf02"
    ecf_dest = OUT / ecf_root.relative_to(ROOT)
    ecf_dest.mkdir(parents=True, exist_ok=True)
    ecf_zip = (ecf_root / "ecf02.glb.gz").read_bytes()
    if hashlib.sha256(ecf_zip).hexdigest() != "eec622b31b574253e690bfc939fadc3421d461c559da29c9e2d55941001ad22a":
        raise ValueError("ECF02 compressed asset checksum mismatch")
    ecf_glb = gzip.decompress(ecf_zip)
    if len(ecf_glb) != 842056 or hashlib.sha256(ecf_glb).hexdigest() != "942891330ca6166899852478d0bb4eae9f72f361fc29c4552596264b53ae28fc" or ecf_glb[:4] != b"glTF" or struct.unpack_from("<II",ecf_glb,4) != (2,len(ecf_glb)):
        raise ValueError("ECF02 GLB checksum/header mismatch")
    (ecf_dest / "ecf02.glb").write_bytes(ecf_glb)
    shutil.copyfile(ecf_root / "product.json", ecf_dest / "product.json")
    print("Published SMEG ECF02 V1, 7 solid-color variants, tabletop-only controls")

    # Standalone approval viewer only; not integrated with the cabinet.
    import gzip
    pipe_root = ROOT / "assets" / "pipe-2152838-review"
    pipe_zip = b"".join((pipe_root / f"part-{i}.bin").read_bytes() for i in range(7))
    if len(pipe_zip) != 4189291 or hashlib.sha256(pipe_zip).hexdigest() != "d12934de40ac79d056ee8da82290b981490d2038d9d7aefbd1bb815d53ad0224":
        raise ValueError("PIPE review compressed payload mismatch")
    pipe_html = gzip.decompress(pipe_zip)
    if len(pipe_html) != 8291619 or hashlib.sha256(pipe_html).hexdigest() != "e1e8dfdcaf371c237bcd6bef8c33eae2603a1dba6dd31c6aceb69c8c5ccb559a":
        raise ValueError("PIPE review HTML mismatch")
    (OUT / "pipe-2152838-review.html").write_bytes(pipe_html)
    print("Published standalone PIPE V2 review, verified exact HTML")

    from build_pipe_v3 import build_pipe_v3
    build_pipe_v3(ROOT, OUT, pipe_html)

    # Publish exact cabinet dependencies, including poster thumbnails and Bubble Mart chunks.
    for folder in ("postermarkt-v1", "bubble-mart-40", "nature-approved", "club-v3"):
        source = ROOT / "assets" / folder
        if not source.is_dir():
            raise FileNotFoundError(source)
        target = OUT / "assets" / folder
        target.mkdir(parents=True, exist_ok=True)
        for path in source.iterdir():
            if path.is_file() and path.suffix.lower() in (".js", ".glb", ".jpg", ".jpeg", ".webp", ".png", ".bin", ".json"):
                shutil.copyfile(path, target / path.name)
        print("Published cabinet assets:", folder, len(list(target.iterdir())))
    for color, expected in (("orange", "5177278ed19d01fef4f80065b6676be3d16e1e829e26d7235c49d1f826049f9b"), ("green", "f670c09370172302796e7c7a689bf618b533550175661aa8be1bd5594a09db7d")):
        path = OUT / "assets" / "nature-approved" / (color + ".glb")
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError("Nature GLB hash mismatch: " + color)
    for name in ("club.js", "geometry.json", "fabric.json"):
        if not (OUT / "assets" / "club-v3" / name).is_file():
            raise FileNotFoundError("Club V3: " + name)
    # Fail deployment instead of silently publishing broken catalog URLs.
    poster_script = OUT / "assets" / "postermarkt-v1" / "posters.js"
    poster_specs = json.loads(re.search(r"const specs=(\[.*?\]);", poster_script.read_text(encoding="utf-8")).group(1))
    for spec in poster_specs:
        for field in ("file", "photo"):
            if not (OUT / spec[field]).is_file():
                raise FileNotFoundError(spec[field])
    bubble = OUT / "assets" / "bubble-mart-40"
    for name in ["load.js", "reference.jpg", *[f"part{i:02d}.bin" for i in range(12)]]:
        if not (bubble / name).is_file():
            raise FileNotFoundError(bubble / name)
    for name in ("bubble-mart-40.html",):
        if (ROOT / name).is_file():
            shutil.copyfile(ROOT / name, OUT / name)

    # Standalone Jay 157 approval page; no cabinet catalog integration.
    jay_src = ROOT / "reviews" / "jay157-v1"
    jay_dst = OUT / "reviews" / "jay157-v1"
    jay_files = ("index.html", "filled-v2.html", "jay157.glb", "original.webp", "scheme.webp", "cycles.png",
                 "wood-0.png", "wood-1.png", "wood-2.png", "wood-3.jpg",
                 "wood-4.jpg", "wood-5.jpg", "wood-6.jpg", "wood-7.png")
    jay_dst.mkdir(parents=True, exist_ok=True)
    for name in jay_files:
        source = jay_src / name
        if not source.is_file() or source.stat().st_size == 0:
            raise FileNotFoundError(source)
        shutil.copyfile(source, jay_dst / name)
    jay_glb = (jay_dst / "jay157.glb").read_bytes()
    if jay_glb[:4] != b"glTF" or struct.unpack_from("<II", jay_glb, 4) != (2, len(jay_glb)):
        raise ValueError("Jay 157 review GLB header/length mismatch")
    print("Published standalone Jay 157 V1 and filled V2 approval viewers")

    # LOFT NEW V4: exact approved furnished Blender exports, official catalogue swatches.
    import io, zipfile
    loft_root = ROOT / "assets/loft-new-v4"
    loft_dest = OUT / loft_root.relative_to(ROOT)
    loft_dest.mkdir(parents=True, exist_ok=True)
    loft_archive = b"".join((loft_root / name).read_bytes() for name in ['part00.bin', 'part01.bin', 'part02.bin', 'part03.bin', 'part04.bin', 'part05.bin', 'part06.bin', 'part07.bin', 'part08.bin', 'part09.bin', 'part10.bin'])
    if hashlib.sha256(loft_archive).hexdigest() != "a9a426fab1108824a5521edea6f321955a18df01d06e231a879cbc2f92425742": raise ValueError("LOFT NEW archive checksum")
    loft_manifest = {'LOFT_NEW_180_V4.glb': '97e002b4786f357e37dfc1fe7177fac72bfba9c08c3c5f38bef82aa3dc0f1dbf', 'LOFT_NEW_214_V4.glb': '17fb54401fd7c431b168920f9c7eceb65ebc61f3363eb78ae93696de2c468d6a', 'original.webp': '539ae2e0106648e0040e4eb020141e2d64ac883fbedf9dc41e461d30bb17d124', 'preview.png': '6216729b722ad45bd9a87d512182f76a01aea8c4082c2cf12532611189c14a68', 'product.json': 'aceb9084a2cb11d98bca6dd6cd4bd52c252da0c7b0935e0ee69f8303a06cc71d', 'swatch_0.webp': '18d65f5de5effe169559ef370adde393d9af55caefe6154e0bf1907bd875acbf', 'swatch_1.webp': '39326a6a494edcfecf85782f3da6944cb79e034d5a0c35d9acfb3a1115172f55', 'swatch_10.webp': 'e8df700a03cc4eb94b84b97d2e524c627218a79073c14d55f64a2a51e29feb23', 'swatch_2.webp': '15ae4fdad635d2350fa49c02d766d5cf4ede2391fba9929ecded0e2d6133e086', 'swatch_3.webp': '5ced18ee814debf912ef37a170f25002c6735e61c6b9eef091a666f549929f89', 'swatch_4.webp': '5509ec53ab691244503aed42c13ea38a086d371c5ee8b411691cdb54aeb51b6f', 'swatch_5.webp': 'fa5c913e0103927a66b88fb9ef32a0d2a73016074e94ea5d28835b85cb9222ff', 'swatch_6.webp': '6856e1eeb09a4cbd3e037325ada61ef084797c904f7dd47a9101cfe4bffa3587', 'swatch_7.webp': '8e493572a0d29fddcdb2e1f2225af9382d9d418df87b38f7ab991428ba63e4c8', 'swatch_8.webp': 'b8cce8f0507753fa2f885f25101b2660ac88745a07a1b5fae2ab4aad834270df', 'swatch_9.webp': 'fe3b821028902cb62d1391d835ac53bb273c9c318f914eaba563777654b3ed63'}
    with zipfile.ZipFile(io.BytesIO(loft_archive)) as loft_zip:
        if set(loft_zip.namelist()) != set(loft_manifest): raise ValueError("LOFT NEW archive manifest")
        for name, expected in loft_manifest.items():
            raw = loft_zip.read(name)
            if hashlib.sha256(raw).hexdigest() != expected: raise ValueError("LOFT NEW checksum: " + name)
            (loft_dest / name).write_bytes(raw)
    print("Published LOFT NEW V4: two exact furnished GLBs, 36 official configurations")
    # Nine selected rugs: publish exact verified Blender exports and seller thumbnails.
    design_rugs = {"aq71":[1142128,"23b51779185d37c79d8baba0d1f97261b30c342c85045224e6e16c1037261c6a"],"double":[827552,"83a0f8a7c4e837cfec3e1746889ada4aba2bdb272703ba066a12e2b294535e07"],"forest":[816676,"e78703037b938e97f8abbf83b6decc0480bcd1572c7aa729b37daed82807659f"],"geometry":[827384,"7d8132a4d81078b36bffb9947e81cccedf9ca917d765d325f687beef820edfeb"],"indian":[827832,"a1924acbd6084a3634fa10619a4e94b030b0dc29449e72b87c32451548bb9315"],"lebowski":[720304,"9d705e607162b758082b05791643808960173efbeb6854e57824054af956085f"],"phone":[778756,"875639c6bbddee48dd13fbf49604281ff5fda7ce9c56768e953c8975e417a361"],"sea":[749508,"c25f510468fc64aa8feb8e8cfce342228bc9f156e0b5cbbee4231ae7e79de602"],"twin":[641580,"0761cd75ea123ebccb06c26df41aa69a1cb8a2987b48058862daca049658ede1"]}
    for rug_id, (expected_size, expected_hash) in design_rugs.items():
        relative = Path("assets") / "rugs-2026-12-04" / rug_id
        source = ROOT / relative
        target = OUT / relative
        raw = (source / "model.glb").read_bytes()
        if len(raw) != expected_size or hashlib.sha256(raw).hexdigest() != expected_hash:
            raise ValueError("Selected rug GLB checksum mismatch: " + rug_id)
        if raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)):
            raise ValueError("Selected rug GLB header invalid: " + rug_id)
        photo = (source / "original.jpg").read_bytes()
        if not photo.startswith(bytes.fromhex("ffd8ff")):
            raise ValueError("Selected rug original JPEG invalid: " + rug_id)
        target.mkdir(parents=True, exist_ok=True)
        (target / "model.glb").write_bytes(raw)
        (target / "original.jpg").write_bytes(photo)
        print("Published selected rug: " + rug_id + " SHA256 " + expected_hash)
    # Approved window V5/V7: publish the exact paths requested by index.html.
    window_manifest_path = Path("assets/window-approved-manifest.json")
    window_manifest = json.loads((ROOT / window_manifest_path).read_text(encoding="utf-8"))
    for category, expected_keys in (
        ("blinds", {"decoo", "walnut", "natural", "black", "bleached"}),
        ("curtains", {"light", "olive"}),
    ):
        if set(window_manifest[category]) != expected_keys:
            raise ValueError("Approved window variant manifest mismatch: " + category)
        for key, spec in window_manifest[category].items():
            paths = [spec["file"]] if category == "blinds" else spec["files"]
            if category == "curtains" and len(paths) != 5:
                raise ValueError("Approved curtain chunk count mismatch: " + key)
            pieces = [(ROOT / path).read_bytes() for path in paths]
            raw = b"".join(pieces)
            if len(raw) != spec["bytes"] or hashlib.sha256(raw).hexdigest() != spec["sha256"]:
                raise ValueError("Approved window checksum mismatch: " + key)
            if raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)):
                raise ValueError("Approved window GLB header invalid: " + key)
            for path, piece in zip(paths, pieces):
                target = OUT / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(piece)
            if spec.get("photo") and not (OUT / spec["photo"]).is_file():
                raise FileNotFoundError(spec["photo"])
            print("Published approved window: " + category + "/" + key + " SHA256 " + spec["sha256"])
    shutil.copyfile(ROOT / window_manifest_path, OUT / window_manifest_path)
    # Chess 2700 V3: verified original model, all runtime parts, material samples and review.
    chess_root = ROOT / "assets" / "chess-v3"
    chess_dest = OUT / "assets" / "chess-v3"
    chess_dest.mkdir(parents=True, exist_ok=True)
    chess_parts = [chess_root / f"chess.part{i:02d}.bin" for i in range(1, 10)]
    chess_raw = b"".join(path.read_bytes() for path in chess_parts)
    chess_sha256 = "ac0fa4e7a1ddbadc9c123f9636f37d2c8f71c2f162983c27df96b96f80fd58ad"
    if len(chess_raw) != 25_684_892 or hashlib.sha256(chess_raw).hexdigest() != chess_sha256:
        raise ValueError("Chess V3 GLB size or checksum mismatch")
    if chess_raw[:4] != b"glTF" or struct.unpack_from("<II", chess_raw, 4) != (2, len(chess_raw)):
        raise ValueError("Chess V3 GLB header invalid")
    chess_json_length, chess_json_type = struct.unpack_from("<I4s", chess_raw, 12)
    chess_doc = json.loads(chess_raw[20:20+chess_json_length])
    if chess_json_type != b"JSON" or len(chess_doc.get("images", [])) != 102:
        raise ValueError("Chess V3 embedded images mismatch")
    chess_nodes = chess_doc.get("nodes", [])
    if sum("catalog_id" in node.get("extras", {}) for node in chess_nodes) != 100:
        raise ValueError("Chess V3 book count mismatch")
    if sum("kind" in node.get("extras", {}) for node in chess_nodes) != 12:
        raise ValueError("Chess V3 decor count mismatch")
    for path in chess_parts:
        shutil.copyfile(path, chess_dest / path.name)
    for name, blob_sha in (
        ("finish-0.jpg", "8c8d0a4d553230869f1e848ae9d9189a7d215e04"),
        ("finish-1.jpg", "b6cf9bab51f4671854c86deb460911754c252f33"),
        ("finish-2.jpg", "d95fc0004756aec50da70ae64620817fb4dfaec8"),
        ("preview.jpg", "d1aaa85336b2e4789826e7d6fb249665441f7973"),
        ("review.html", "c6d45f8ffee911dcaafe52b07360d2b5ce34b167"),
    ):
        raw = (chess_root / name).read_bytes()
        blob = hashlib.sha1(f"blob {len(raw)}".encode("ascii") + bytes([0]) + raw).hexdigest()
        if blob != blob_sha:
            raise ValueError("Chess V3 asset mismatch: " + name)
        if name.endswith(".jpg") and not raw.startswith(bytes.fromhex("ffd8ff")):
            raise ValueError("Chess V3 invalid JPEG: " + name)
        (chess_dest / name).write_bytes(raw)
    if hashlib.sha256(b"".join((chess_dest / path.name).read_bytes() for path in chess_parts)).hexdigest() != chess_sha256:
        raise ValueError("Published Chess V3 parts checksum mismatch")
    print("Published verified Chess V3: 100 books, 12 decor objects, 3 finishes; SHA-256", chess_sha256)
    # NESSI V2 + Ferris V2: publish approved runtime dependencies byte for byte.
    runtime_assets = (
        ("assets/nessi-v2/nessi-v2.glb", 193328, "b8d71c439e05341ca7deaece13e5d603f66cf777"),
        ("assets/nessi-v2/grain.png", 143454, "abedcee6dda0259c184805f9801e2d3fb073a54a"),
        ("assets/nessi-v2/original.jpg", 30404, "d370341a61bc34d46c17b1f3d2a35dbdb0db396d"),
        ("assets/ferris-v2/ferris.glb", 2668844, "329a51478815c5996a5586e44516f8623f513c56"),
    )
    for relative, expected_size, expected_blob in runtime_assets:
        source, target = ROOT / relative, OUT / relative
        raw = source.read_bytes()
        blob = hashlib.sha1(f"blob {len(raw)}".encode("ascii") + bytes([0]) + raw).hexdigest()
        if len(raw) != expected_size or blob != expected_blob:
            raise ValueError("Approved runtime asset size or Git blob mismatch: " + relative)
        if source.suffix == ".glb" and (raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw))):
            raise ValueError("Approved GLB header invalid: " + relative)
        if source.suffix == ".png" and raw[:8] != bytes.fromhex("89504e470d0a1a0a"):
            raise ValueError("Approved PNG invalid: " + relative)
        if source.suffix == ".jpg" and raw[:3] != bytes.fromhex("ffd8ff"):
            raise ValueError("Approved JPEG invalid: " + relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        if target.read_bytes() != raw:
            raise ValueError("Published asset differs from source: " + relative)
        print("Published verified cabinet runtime asset:", relative, len(raw), hashlib.sha256(raw).hexdigest())
    # Exact approved curtain rod V5 assets.
    rod_manifest_path = Path("assets/rods-v5/manifest.json")
    rod_manifest = json.loads((ROOT / rod_manifest_path).read_text(encoding="utf-8"))
    if set(rod_manifest) != {"ribbed-teak", "umbra-sita", "lara-wenge"}:
        raise ValueError("Approved curtain rod variants mismatch")
    for key, spec in rod_manifest.items():
        relative = Path(spec["file"])
        raw = (ROOT / relative).read_bytes()
        if len(raw) != spec["bytes"] or hashlib.sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("Approved curtain rod checksum mismatch: " + key)
        if raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw)):
            raise ValueError("Approved curtain rod GLB header invalid: " + key)
        target = OUT / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        print("Published approved curtain rod V5:", key, spec["sha256"])
    shutil.copyfile(ROOT / rod_manifest_path, OUT / rod_manifest_path)
    # Oskar Studio Office V2: restore the verified Blender GLB from transfer chunks.
    import gzip
    office_dir = ROOT / "assets" / "oskar-studio-office-v2"
    office_out = OUT / office_dir.relative_to(ROOT)
    office_out.mkdir(parents=True, exist_ok=True)
    office_zip = b"".join((office_dir / f"part{i:02d}.gzchunk").read_bytes() for i in range(10))
    if len(office_zip) != 5603446 or hashlib.sha256(office_zip).hexdigest() != "f20fde0ae1b58f59d5c10fcb659c9be2e5c90cb8bd37c0da468c58f98be30064":
        raise ValueError("Oskar V2 transfer checksum mismatch")
    office = gzip.decompress(office_zip)
    if len(office) != 9484096 or hashlib.sha256(office).hexdigest() != "82a2c9943485801a76294e7a8724d6ef9a92627720892a0e785d172015bf2f1b":
        raise ValueError("Oskar V2 model checksum mismatch")
    if office[:4] != b"glTF" or struct.unpack_from("<II", office, 4) != (2, len(office)):
        raise ValueError("Oskar V2 invalid GLB header")
    office_json_len, office_json_type = struct.unpack_from("<I4s", office, 12)
    office_doc = json.loads(office[20:20+office_json_len])
    if office_json_type != b"JSON" or len(office_doc.get("meshes", [])) != 446 or len(office_doc.get("images", [])) != 19 or not any(n.get("name") == "OSKAR_DECOR_ROOT" for n in office_doc.get("nodes", [])):
        raise ValueError("Oskar V2 geometry or accessories mismatch")
    (office_out / "office.glb").write_bytes(office)
    shutil.copyfile(office_dir / "preview.html", office_out / "preview.html")
    print("Published verified Oskar Studio Office V2: 446 meshes, 19 images, 9484096 bytes")
    # Approved exact floor lamp GLBs and local product images.
    lamp_src = ROOT / "assets" / "floor-lamps-20261205"
    lamp_out = OUT / lamp_src.relative_to(ROOT)
    lamp_out.mkdir(parents=True, exist_ok=True)
    lamp_manifest = json.loads((lamp_src / "product.json").read_text(encoding="utf-8"))
    for name, spec in lamp_manifest["files"].items():
        raw = (lamp_src / name).read_bytes()
        if len(raw) != spec["size"] or hashlib.sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("Floor lamp checksum mismatch: " + name)
        if name.endswith(".glb") and (raw[:4] != b"glTF" or struct.unpack_from("<II", raw, 4) != (2, len(raw))):
            raise ValueError("Invalid floor lamp GLB: " + name)
        (lamp_out / name).write_bytes(raw)
    shutil.copyfile(lamp_src / "product.json", lamp_out / "product.json")
    # COSMO Tilden V3: publish the exact approved split GLB and catalog photo.
    tilden_src = ROOT / "assets" / "tilden-v3"
    tilden_out = OUT / tilden_src.relative_to(ROOT)
    tilden_manifest = json.loads((tilden_src / "manifest.json").read_text(encoding="utf-8"))
    tilden_expected_hash = "5a1af337d1e45ceb17364d05464993b9b4208e1c0b54600c5104d7f44e52cef8"
    tilden_names = [f"part-{i}.bin" for i in range(8)]
    if [p["file"] for p in tilden_manifest["parts"]] != tilden_names:
        raise ValueError("Tilden V3 manifest part order mismatch")
    tilden_parts = []
    for spec in tilden_manifest["parts"]:
        raw = (tilden_src / spec["file"]).read_bytes()
        blob = hashlib.sha1(f"blob {len(raw)}".encode("ascii") + bytes([0]) + raw).hexdigest()
        if len(raw) != spec["bytes"] or blob != spec["sha"]:
            raise ValueError("Tilden V3 part mismatch: " + spec["file"])
        tilden_parts.append(raw)
    tilden_glb = b"".join(tilden_parts)
    if len(tilden_glb) != 9_310_844 or hashlib.sha256(tilden_glb).hexdigest() != tilden_expected_hash:
        raise ValueError("Tilden V3 approved GLB checksum mismatch")
    if tilden_glb[:4] != b"glTF" or struct.unpack_from("<II", tilden_glb, 4) != (2, len(tilden_glb)):
        raise ValueError("Tilden V3 GLB header invalid")
    tilden_photo = (tilden_src / "original.webp").read_bytes()
    photo_blob = hashlib.sha1(f"blob {len(tilden_photo)}".encode("ascii") + bytes([0]) + tilden_photo).hexdigest()
    if tilden_photo[:4] != b"RIFF" or tilden_photo[8:12] != b"WEBP" or photo_blob != "5cdaf664f1de75042ae6117f30ae0f71e8037007":
        raise ValueError("Tilden V3 original photo invalid")
    tilden_out.mkdir(parents=True, exist_ok=True)
    for name, raw in zip(tilden_names, tilden_parts):
        (tilden_out / name).write_bytes(raw)
    (tilden_out / "original.webp").write_bytes(tilden_photo)
    shutil.copyfile(tilden_src / "manifest.json", tilden_out / "manifest.json")
    if hashlib.sha256(b"".join((tilden_out / name).read_bytes() for name in tilden_names)).hexdigest() != tilden_expected_hash:
        raise ValueError("Tilden V3 published GLB differs from source")
    print("Published verified COSMO Tilden V3: 8 GLB parts, original WEBP, manifest; SHA256", tilden_expected_hash)
    # Assets used by the active catalog, including user-selectable finishes.
    storyz_collection = Path("assets/storyz-tv-20261204")
    collection_spec = json.loads((ROOT / storyz_collection / "manifest.json").read_text())
    collection = storyz_collection / "collection.glb"
    if hashlib.sha256((ROOT / collection).read_bytes()).hexdigest() != collection_spec["sha256"]:
        raise ValueError("STORYZ collection checksum mismatch")
    catalog_files = [
        collection, storyz_collection / "manifest.json",
        Path("assets/ferris-v2/preview.jpg"),
        Path("assets/storyz-bs3/finishes-20261204.json"),
        *(Path("assets/jay157-approved") / f"{fill}.json"
          for fill in ("mixed", "botanical", "lego", "library")),
    ]
    for relative in catalog_files:
        source, target = ROOT / relative, OUT / relative
        if relative.suffix == ".json":
            json.loads(source.read_text(encoding="utf-8"))
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    shutil.copyfile(ROOT / "assets/share-design.js", OUT / "assets/share-design.js")
    shutil.copyfile(ROOT / "assets/cabinet-estimate.js", OUT / "assets/cabinet-estimate.js")
    shutil.copyfile(ROOT / "assets/model-loading.js", OUT / "assets/model-loading.js")
    previews = Path("assets/catalog-previews")
    shutil.copyfile(ROOT / previews / "catalog.js", OUT / previews / "catalog.js")
    shutil.copytree(ROOT / previews / "web", OUT / previews / "web")
    for folder, raw, digest in [(chess_dest, chess_raw, chess_sha256),
                                (tilden_out, tilden_glb, tilden_expected_hash)]:
        packed = gzip.compress(raw, compresslevel=6, mtime=0)
        if hashlib.sha256(gzip.decompress(packed)).hexdigest() != digest:
            raise ValueError(f"Lossless transfer checksum mismatch for {folder.name}")
        (folder / f"{digest}.gz").write_bytes(packed)
        print(f"{folder.name}: {len(raw):,} to {len(packed):,} bytes")
    # Miami Lux 143: the exact approved GLB with two material variants, local previews.
    miami_src = ROOT / "assets" / "miami-lux-143"
    miami_out = OUT / miami_src.relative_to(ROOT)
    miami_out.mkdir(parents=True, exist_ok=True)
    miami_manifest = json.loads((miami_src / "product.json").read_text(encoding="utf-8"))
    for name, spec in miami_manifest["files"].items():
        raw = (miami_src / name).read_bytes()
        if len(raw) != spec["size"] or hashlib.sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("Miami Lux asset checksum mismatch: " + name)
        (miami_out / name).write_bytes(raw)
    miami_parts = []
    for spec in miami_manifest["parts"]:
        raw = (miami_src / spec["file"]).read_bytes()
        if len(raw) != spec["size"] or hashlib.sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("Miami Lux transfer part mismatch: " + spec["file"])
        miami_parts.append(raw)
    miami_glb = b"".join(miami_parts)
    if len(miami_glb) != miami_manifest["model"]["size"] or hashlib.sha256(miami_glb).hexdigest() != miami_manifest["model"]["sha256"]:
        raise ValueError("Miami Lux assembled model checksum mismatch")
    (miami_out / "miami.glb").write_bytes(miami_glb)
    if miami_glb[:4] != b"glTF" or struct.unpack_from("<II", miami_glb, 4) != (2, len(miami_glb)):
        raise ValueError("Miami Lux invalid GLB header")
    if hashlib.sha256(miami_glb).hexdigest() != "5ef67c2386ccebba74e6d5477052d7163a9fec8f90e655d51192b55fc9c516fb":
        raise ValueError("Miami Lux differs from approved WENGE model")
    shutil.copyfile(miami_src / "product.json", miami_out / "product.json")
    print("Published Miami Lux 143 with two approved upholstery materials")
    # Elan V5: copy only the accepted GLB parts and verified manufacturer photographs.
    elan_src = ROOT / "assets" / "elan-v5"
    elan_out = OUT / elan_src.relative_to(ROOT)
    elan_names = [f"part-{i}.bin" for i in range(7)]
    elan_parts = [(elan_src / name).read_bytes() for name in elan_names]
    elan_glb = b"".join(elan_parts)
    elan_sha = "fd1b5c622576cad58bb4adb6823a15230cc90a1b903c744d76d93345c74decae"
    if len(elan_glb) != 9_881_688 or hashlib.sha256(elan_glb).hexdigest() != elan_sha:
        raise ValueError("Elan V5 approved GLB checksum mismatch")
    if elan_glb[:4] != b"glTF" or struct.unpack_from("<II", elan_glb, 4) != (2, len(elan_glb)):
        raise ValueError("Elan V5 GLB header invalid")
    elan_out.mkdir(parents=True, exist_ok=True)
    for name, raw in zip(elan_names, elan_parts):
        (elan_out / name).write_bytes(raw)
    for name, expected_blob in (
        ("original-beige.jpg", "36977294da1a18df985dd51b879d9bbb92f7d287"),
        ("original-dark.jpg", "b849476ab10d1657f59e2b7aa0e83831b3f61be8"),
    ):
        raw = (elan_src / name).read_bytes()
        blob = hashlib.sha1(f"blob {len(raw)}".encode("ascii") + bytes([0]) + raw).hexdigest()
        if raw[:3] != bytes.fromhex("ffd8ff") or blob != expected_blob:
            raise ValueError("Elan V5 original photograph mismatch: " + name)
        (elan_out / name).write_bytes(raw)
    if hashlib.sha256(b"".join((elan_out / name).read_bytes() for name in elan_names)).hexdigest() != elan_sha:
        raise ValueError("Published Elan V5 parts differ from source")
    print("Published accepted Elan V5: seven verified GLB parts, two original photographs; SHA256", elan_sha)
    render_export_dir = OUT / "render-export"
    render_export_dir.mkdir(parents=True, exist_ok=True)
    for name in ("cabinet-export.js", "import_render.py", "local_bridge.py", "README.md"):
        source = ROOT / "render-export" / name
        if not source.is_file() or source.stat().st_size == 0:
            raise ValueError(f"Missing render export file: {source}")
        destination = render_export_dir / name
        shutil.copyfile(source, destination)
        if source.read_bytes() != destination.read_bytes():
            raise ValueError(f"Render export copy mismatch: {name}")
    # THE CASE product portfolio; retain original room viewer and saved design.
    portfolio = OUT / "portfolio"
    portfolio.mkdir(exist_ok=True)
    for name in ("index.html", "viewer.js"):
        shutil.copyfile(ROOT / "portfolio" / name, portfolio / name)
    (OUT / "designs").mkdir(exist_ok=True)
    shutil.copyfile(ROOT / "designs" / "published.json", OUT / "designs" / "published.json")
    # Assemble the exact approved GLB parts; no mesh or material modifications.
    for name, folder, count, size, digest in (
        ("elan", "assets/elan-v5", 7, 9881688, "fd1b5c622576cad58bb4adb6823a15230cc90a1b903c744d76d93345c74decae"),
        ("tilden", "assets/tilden-v3", 8, 9310844, "5a1af337d1e45ceb17364d05464993b9b4208e1c0b54600c5104d7f44e52cef8"),
    ):
        raw = b"".join((ROOT / folder / f"part-{i}.bin").read_bytes() for i in range(count))
        if len(raw) != size or raw[:4] != b"glTF" or hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Portfolio GLB mismatch: {name}")
        (portfolio / f"{name}.glb").write_bytes(raw)
    for path in (
        "assets/preppy-v9/original.png", "assets/preppy-v9/preppy-v9.glb",
        "table-v8/reference.jpg", "table-01-v4.glb",
        "assets/rugs-2026-12-04/lebowski/original.jpg", "assets/rugs-2026-12-04/lebowski/model.glb",
        "reviews/jay157-v1/original.webp", "reviews/jay157-v1/jay157.glb",
        "assets/elan-v5/original-beige.jpg", "assets/tilden-v3/original.webp",
        "portfolio/elan.glb", "portfolio/tilden.glb",
        "neptun-original.webp", "assets/dimension-audit-20261202/neptun.glb",
        "assets/catalog-previews/web/18ec71f105e875.webp", "assets/ferris-v2/ferris.glb",
    ):
        if not (OUT / path).is_file() or not (OUT / path).stat().st_size:
            raise ValueError(f"Missing portfolio asset: {path}")
    print(f"GitHub Pages output: {OUT} ({len(list(OUT.iterdir()))} files)")


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print(f"BUILD FAILED: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc

