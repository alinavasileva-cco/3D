"""Import verified Cabinet Cycles ZIP and render selected views. Blender 4.3+.
Run: blender -b --python import_render.py -- path/to/package.zip
Existing project is never overwritten; output goes to a new directory beside ZIP.
"""
import bpy, sys, json, zipfile, hashlib, pathlib, datetime, math, re, tempfile
from mathutils import Vector

def load_json(path): return json.loads(path.read_text(encoding="utf-8"))
def xyz(a): return Vector((a[0],-a[2],a[1]))
def safe_name(s): return re.sub(r"[^a-zA-Z0-9_-]+","_",s)[:90]
def assert_file(path, entry):
    if path.stat().st_size != entry["bytes"]: raise RuntimeError("Size mismatch "+entry["file"])
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    if h.hexdigest()!=entry["sha256"]: raise RuntimeError("SHA256 mismatch "+entry["file"])
def run(package, render=True):
    package=pathlib.Path(package).resolve()
    out=package.parent/(package.stem+"_Blender_"+datetime.datetime.now().strftime("%Y%m%d_%H%M%S_%f"))
    out.mkdir()
    with zipfile.ZipFile(package) as z:
        if len(set(z.namelist()))!=len(z.namelist()):raise RuntimeError("Duplicate ZIP entries")
        for i in z.infolist():
            p=(out/i.filename).resolve()
            if not p.is_relative_to(out):raise RuntimeError("Unsafe ZIP path")
        z.extractall(out)
    manifest=load_json(out/"scene_manifest.json")
    if manifest["schema"]!="cabinet-cycles-v1":raise RuntimeError("Unsupported manifest")
    for e in manifest["parts"]+manifest["files"]:assert_file(out/e["file"],e)
    print("SOURCE CHECK",len(manifest["parts"]),"parts",manifest["objects"],"meshes",flush=True)
    # Only use a newly created scene; don't delete or save over the user's existing scene.
    sc=bpy.data.scenes.new("Cabinet | verified snapshot")
    old=bpy.context.window.scene
    bpy.context.window.scene=sc
    qa={"schema":"cabinet-cycles-v1","source":str(package),"parts":[],"warnings":manifest.get("warnings",[]),"views":[],"integrity":"pending"}
    by_id={}
    for e in manifest["parts"]:
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(out/e["file"]))
        added=[o for o in bpy.data.objects if o not in before]
        for o in added:
            if o.type=="MESH":
                v=o.get("cabinetExportId") or re.match(r"CAB_\d{6}",o.name)
                key=v if isinstance(v,str) else v.group() if v else None
                if key:by_id.setdefault(key,[]).append(o)
        qa["parts"].append({"name":e["name"],"imported_meshes":sum(o.type=="MESH" for o in added)})
    bpy.context.view_layer.update()
    errors=[];max_error=0
    for part in manifest["parts"]:
        for node in part["objects"]:
            obs=by_id.get(node["id"],[])
            if not obs:errors.append("Missing "+node["id"]+" "+node["name"]);continue
            pts=[o.matrix_world@Vector(v) for o in obs for v in o.bound_box]
            actual=[min(v[i] for v in pts) for i in range(3)]+[max(v[i] for v in pts) for i in range(3)]
            a=node["bounds"]; expected=[a[0],-a[5],a[1],a[3],-a[2],a[4]]
            err=max(abs(x-y) for x,y in zip(actual,expected))
            max_error=max(max_error,err)
            if err>.004:errors.append("Bounds differ %.5fm: %s %s"%(err,node["id"],node["name"]))
    qa["max_bounds_error_m"]=max_error
    qa["source_ids"]=manifest["objects"];qa["imported_ids"]=len(by_id)
    missing_images=[i.name for i in bpy.data.images if i.source=="FILE" and not i.packed_file and not pathlib.Path(bpy.path.abspath(i.filepath)).is_file()]
    if missing_images:errors.extend("Missing texture "+i for i in missing_images)
    qa["errors"]=errors;qa["integrity"]="failed" if errors else "bounds and file integrity passed"
    (out/"render_QA.json").write_text(json.dumps(qa,indent=2,ensure_ascii=False),encoding="utf-8")
    if errors:raise RuntimeError("Import QA failed: "+"; ".join(errors[:10]))
    # Physical lighting in the measured window, without adding geometric objects.
    sc.unit_settings.system="METRIC";sc.unit_settings.scale_length=1
    sc.render.engine="CYCLES"
    try:
        p=bpy.context.preferences.addons["cycles"].preferences;p.compute_device_type="OPTIX";p.refresh_devices()
        for d in p.devices:d.use=d.type=="OPTIX"
        sc.cycles.device="GPU" if any(d.use for d in p.devices) else "CPU"
    except Exception:sc.cycles.device="CPU"
    mode=manifest["options"]["quality"]
    sc.cycles.samples={"test":32,"hd":128,"4k":256}[mode];sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.025 if mode=="4k" else .05
    sc.cycles.use_denoising=True;sc.cycles.max_bounces=12;sc.cycles.diffuse_bounces=6;sc.cycles.glossy_bounces=6;sc.cycles.transmission_bounces=8;sc.cycles.transparent_max_bounces=16
    sc.render.resolution_x,sc.render.resolution_y={"test":(960,720),"hd":(1920,1440),"4k":(3840,2880)}[mode]
    sc.render.resolution_percentage=100;sc.render.image_settings.file_format="PNG";sc.render.image_settings.color_mode="RGB";sc.render.image_settings.color_depth="8";sc.render.image_settings.compression=15
    sc.view_settings.view_transform="AgX";sc.view_settings.exposure=-.45
    world=bpy.data.worlds.new("Cabinet daylight");sc.world=world;world.use_nodes=True
    nodes=world.node_tree.nodes;links=world.node_tree.links;nodes.clear()
    output=nodes.new("ShaderNodeOutputWorld");ambient=nodes.new("ShaderNodeBackground");ambient.inputs["Color"].default_value=(.68,.78,1,1);ambient.inputs["Strength"].default_value=.10
    env=nodes.new("ShaderNodeTexEnvironment");env.image=bpy.data.images.load(str(out/"forest_background.png"),check_existing=True)
    bg=nodes.new("ShaderNodeBackground");bg.inputs["Strength"].default_value=.65;links.new(env.outputs[0],bg.inputs["Color"])
    lp=nodes.new("ShaderNodeLightPath");mix=nodes.new("ShaderNodeMixShader");visible=nodes.new("ShaderNodeMath");visible.operation="MAXIMUM";links.new(lp.outputs["Is Camera Ray"],visible.inputs[0]);links.new(lp.outputs["Is Transmission Ray"],visible.inputs[1]);links.new(visible.outputs[0],mix.inputs[0]);links.new(ambient.outputs[0],mix.inputs[1]);links.new(bg.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],output.inputs[0])
    def area(name,loc,target,power,sx,sy,color):
        d=bpy.data.lights.new(name,"AREA");d.energy=power;d.shape="RECTANGLE";d.size=sx;d.size_y=sy;d.color=color
        o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
        return o
    light=load_json(out/"lighting.json")
    mode=light["mode"]
    if mode=="current":mode=light.get("sourceMode","day")
    if mode in ("evening","night"):
        ambient.inputs["Strength"].default_value=.035;bg.inputs["Strength"].default_value=.08
    elif mode=="whiteNight":
        ambient.inputs["Strength"].default_value=.06;bg.inputs["Strength"].default_value=.18
        area("White night through existing window",(1.585,-.26,1.52),(1.585,-3,1.10),55,1.53,1.97,(.73,.84,1))
    else:
        area("Daylight through existing north window",(1.585,-.26,1.52),(1.585,-3,1.10),220 if mode=="day" else 150,1.53,1.97,(1,.94,.87) if mode=="day" else (.87,.94,1))
        area("Existing window sky spill",(1.585,-.16,2.25),(1.585,-2.5,1.7),38,1.55,.55,(.8,.9,1))
    # Preserve the selected on/off state of actual point/spot fixtures.
    for i,l in enumerate(light["source"]):
        if not l.get("visible") or l["type"] not in ("PointLight","SpotLight") or l["intensity"]<=0:continue
        d=bpy.data.lights.new(l["name"] or "Source fixture "+str(i),"SPOT" if l["type"]=="SpotLight" else "POINT")
        d.color=l["color"];d.energy=l["intensity"]*4*math.pi/683*100 # calibrated approximate conversion, not certified luminaire photometry
        d.shadow_soft_size=.035
        if d.type=="SPOT":d.spot_size=2*l["angle"];d.spot_blend=l.get("penumbra",0)
        o=bpy.data.objects.new(d.name,d);sc.collection.objects.link(o);o.location=xyz(l["position"])
        if d.type=="SPOT" and l.get("target"):o.rotation_euler=(xyz(l["target"])-o.location).to_track_quat("-Z","Y").to_euler()
    qa["warnings"].append("Three.js light intensities are not measured luminaire photometry; Cycles lighting is calibrated approximation.")
    qa["lighting_mode"]=mode;qa["source_fixtures"]=light.get("fixtures",[])
    qa["engine"]=sc.render.engine;qa["device"]=sc.cycles.device;qa["samples"]=sc.cycles.samples;qa["resolution"]=[sc.render.resolution_x,sc.render.resolution_y]
    views=load_json(out/"cameras.json");rdir=out/"Renders";rdir.mkdir()
    ceiling=[o for o in sc.objects if "ПОТОЛОК" in o.name or "ceiling" in o.name.lower()]
    walls=[o for o in sc.objects if "K06_SHELL__WALL_" in o.name or "K06_SHELL__DOOR_" in o.name]
    wall_visibility={o.name:o.hide_render for o in walls}
    cams=[]
    for v in views:
        d=bpy.data.cameras.new(v["id"]);o=bpy.data.objects.new(v["id"],d);sc.collection.objects.link(o)
        o.location=xyz(v["pos"]);target=xyz(v["look"]);delta=target-o.location
        if v.get("ortho"):
            d.type="ORTHO";d.ortho_scale=v["ortho"];o.rotation_euler=delta.to_track_quat("-Z","Y").to_euler() if v.get("angled") else (0,0,0)
        else:
            if not v.get("angled"):delta.z=0
            d.lens=v["lens"];d.sensor_width=36;d.shift_y=0;o.rotation_euler=delta.to_track_quat("-Z","Y").to_euler()
        d.clip_start=.025;d.clip_end=100;cams.append((v,o))
    sc.camera=cams[0][1]
    # Pack source textures and save separate master. Save before render as a recovery point.
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"Cabinet_Cycles.blend"))
    for v,o in cams:
        if not render:break
        sc.camera=o
        for c in ceiling:c.hide_render=bool(v.get("ortho"))
        for w in walls:w.hide_render=bool(v.get("cutaway")) or wall_visibility[w.name]
        sc.render.filepath=str(rdir/(safe_name(v["id"])+".png"))
        bpy.ops.render.render(write_still=True)
        p=pathlib.Path(sc.render.filepath)
        with p.open("rb") as f:
            h=f.read(24)
        if h[:8]!=b"\x89PNG\r\n\x1a\n" or int.from_bytes(h[16:20],"big")!=sc.render.resolution_x or int.from_bytes(h[20:24],"big")!=sc.render.resolution_y:raise RuntimeError("Invalid rendered PNG")
        qa["views"].append({"id":v["id"],"file":p.name,"bytes":p.stat().st_size,"camera":v})
        (out/"render_QA.json").write_text(json.dumps(qa,indent=2,ensure_ascii=False),encoding="utf-8")
    for c in ceiling:c.hide_render=False
    for w in walls:w.hide_render=wall_visibility[w.name]
    sc.camera=cams[0][1]
    (out/"render_QA.json").write_text(json.dumps(qa,indent=2,ensure_ascii=False),encoding="utf-8")
    print("OUTPUT",out,flush=True)
    return out
if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if not args:raise RuntimeError("Pass ZIP path after --")
    run(args[0],render="--import-only" not in args)
