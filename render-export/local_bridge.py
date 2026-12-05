"""Cabinet local renderer. Run with installed Python, not with uploaded code.
Loopback only, explicit pairing, exact trusted origin, one rendering job at a time.
"""
import argparse, html, http.server, json, os, pathlib, re, secrets, struct, subprocess, threading, time, urllib.parse, zipfile
ORIGIN="https://alinavasileva-cco.github.io"
URL=ORIGIN+"/3D/"
LIMIT=3*1024**3
LOCK=threading.RLock()
JOBS={}
ROOT=None
TOKEN=None
BLENDER=None
IMPORTER=pathlib.Path(__file__).with_name("import_render.py").resolve()
def job_status(j):
    images=[]
    for p in j["dir"].glob("scene_Blender_*/Renders/*.png"):
        try:
            with p.open("rb") as f: h=f.read(24)
            if h[:8]!=b"\x89PNG\r\n\x1a\n":continue
            w,hg=struct.unpack(">II",h[16:24])
            if not (w and hg):continue
            # Only expose fully written images with IEND.
            with p.open("rb") as f:
                f.seek(-12,2)
                if f.read(12)[4:8]!=b"IEND":continue
            images.append({"name":p.name,"width":w,"height":hg,"bytes":p.stat().st_size})
        except (OSError,ValueError,struct.error):continue
    return {"id":j["id"],"state":j["state"],"bytes":j["bytes"],"images":sorted(images,key=lambda a:a["name"]),"error":j.get("error",""),"expected":j.get("expected",0)}
def verify_package(p):
    with zipfile.ZipFile(p) as z:
        names=z.namelist()
        if len(names)!=len(set(names)) or len(names)>10000:raise ValueError("Invalid archive entries")
        if sum(i.file_size for i in z.infolist())>LIMIT:raise ValueError("Unpacked archive exceeds 3 GiB")
        for i in z.infolist():
            q=pathlib.PurePosixPath(i.filename)
            if q.is_absolute() or ".." in q.parts or "\\" in i.filename or ":" in i.filename or (i.external_attr>>16)&0o170000==0o120000:raise ValueError("Unsafe archive path")
            if not (re.fullmatch(r"parts/\d{3,5}\.glb",i.filename) or i.filename in {"configuration.json","materials.json","cameras.json","lighting.json","forest_background.png","import_render.py","scene_manifest.json","integrity.json"}):raise ValueError("Unexpected archive file")
        if z.testzip() is not None:raise ValueError("Archive CRC mismatch")
        m=json.loads(z.read("scene_manifest.json"))
        if m["schema"]!="cabinet-cycles-v1" or m["options"]["quality"] not in ("test","hd","4k"):raise ValueError("Invalid manifest")
        for e in m["parts"]+m["files"]:
            if e["file"] not in names or e["file"]=="scene_manifest.json":raise ValueError("Invalid manifest entry")
        cams=json.loads(z.read("cameras.json"))
        if not 1<=len(cams)<=80:raise ValueError("Invalid camera count")
        return len(cams)
def run_job(j):
    try:
        count=verify_package(j["dir"]/"scene.zip")
        with LOCK:
            if j["state"]=="cancelled":return
            j["expected"]=count;j["state"]="rendering"
        with (j["dir"]/"blender.log").open("wb") as f:
            p=subprocess.Popen([str(BLENDER),"-b","--factory-startup","--python-exit-code","3","--python",str(IMPORTER),"--",str(j["dir"]/"scene.zip")],stdout=f,stderr=subprocess.STDOUT,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            with LOCK:
                j["process"]=p
                if j["state"]=="cancelled":p.terminate()
            code=p.wait()
        with LOCK:
            status=job_status(j)
            if j["state"]=="cancelled":return
            if code or len(status["images"])!=count:j["state"]="error";j["error"]="Blender не завершил все кадры. Проверь локальный blender.log."
            else:j["state"]="done"
    except Exception as e:
        with LOCK:j["state"]="error";j["error"]=str(e)[:400]
class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def cors(self):
        if self.headers.get("Origin")==ORIGIN:
            self.send_header("Access-Control-Allow-Origin",ORIGIN)
            self.send_header("Vary","Origin")
            self.send_header("Access-Control-Allow-Methods","GET,POST,OPTIONS")
            self.send_header("Access-Control-Allow-Headers","Content-Type,X-Cabinet-Token")
            self.send_header("Access-Control-Allow-Private-Network","true")
    def reply(self,status,data,ctype="application/json"):
        if isinstance(data,dict):data=json.dumps(data,ensure_ascii=False).encode()
        elif isinstance(data,str):data=data.encode()
        self.send_response(status);self.cors();self.send_header("Content-Type",ctype);self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff");self.send_header("X-Frame-Options","DENY");self.send_header("Referrer-Policy","no-referrer");self.send_header("Content-Length",str(len(data)));self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
    def auth(self):
        if self.headers.get("Origin")!=ORIGIN or not secrets.compare_digest(self.headers.get("X-Cabinet-Token",""),TOKEN):
            self.reply(403,{"error":"Pairing required"});return False
        return True
    def do_OPTIONS(self):
        if self.headers.get("Origin")!=ORIGIN:self.reply(403,{"error":"Origin denied"});return
        self.reply(204,b"")
    def do_GET(self):
        path=urllib.parse.urlsplit(self.path).path
        if path=="/":
            # Never reveal token cross-origin; this page requires a top-level local visit.
            if self.headers.get("Sec-Fetch-Site") not in (None,"none","same-origin","cross-site") or self.headers.get("Sec-Fetch-Mode") not in (None,"navigate"):
                self.reply(403,{"error":"Navigation required"});return
            link=URL+"#render-token="+TOKEN
            self.reply(200,"<!doctype html><meta charset=utf-8><title>Cabinet · Blender</title><style>body{font:18px system-ui;max-width:620px;margin:12vh auto;padding:24px}a{display:inline-block;background:#222;color:white;padding:14px;border-radius:8px;text-decoration:none}</style><h1>Blender подключён</h1><p>Разрешить кабинету отправлять текущую сцену на этот компьютер. Рендер выполняется локально.</p><a href='"+html.escape(link,quote=True)+"'>Открыть кабинет и подключить рендер</a>","text/html; charset=utf-8");return
        if not self.auth():return
        if path=="/api/health":self.reply(200,{"ok":True,"version":1,"blender":BLENDER.name});return
        m=re.fullmatch(r"/api/jobs/([a-f0-9]{32})(?:/images/([A-Za-z0-9_-]+\.png))?",path)
        if not m or m[1] not in JOBS:self.reply(404,{"error":"Unknown job"});return
        with LOCK:j=JOBS[m[1]];status=job_status(j)
        if not m[2]:self.reply(200,status);return
        if not any(x["name"]==m[2] for x in status["images"]):self.reply(404,{"error":"Image not ready"});return
        p=next(j["dir"].glob("scene_Blender_*/Renders/"+m[2]),None)
        if p is None:self.reply(404,{"error":"Image missing"});return
        self.reply(200,p.read_bytes(),"image/png")
    def do_POST(self):
        if not self.auth():return
        path=urllib.parse.urlsplit(self.path).path
        try:
            n=int(self.headers.get("Content-Length","0"))
            if n<0 or n>64*1024**2:raise ValueError("Chunk limit")
            if path=="/api/jobs":
                if n:raise ValueError("Unexpected body")
                with LOCK:
                    if any(j["state"] in ("uploading","validating","rendering") for j in JOBS.values()):self.reply(409,{"error":"Уже выполняется задание"});return
                    key=secrets.token_hex(16);folder=ROOT/key;folder.mkdir()
                    JOBS[key]={"id":key,"dir":folder,"state":"uploading","bytes":0}
                self.reply(200,{"id":key});return
            m=re.fullmatch(r"/api/jobs/([a-f0-9]{32})/(chunk|finish|cancel)",path)
            if not m or m[1] not in JOBS:self.reply(404,{"error":"Unknown job"});return
            j=JOBS[m[1]]
            if m[2]=="cancel":
                with LOCK:
                    if j["state"] in ("uploading","validating","rendering"):
                        j["state"]="cancelled"
                        if j.get("process") and j["process"].poll() is None:j["process"].terminate()
                self.reply(200,job_status(j));return
            if j["state"]!="uploading":raise ValueError("Job is not uploading")
            if m[2]=="chunk":
                if j["bytes"]+n>LIMIT:raise ValueError("Archive limit")
                data=self.rfile.read(n)
                if len(data)!=n:raise ValueError("Short upload")
                with LOCK:
                    with (j["dir"]/"scene.zip").open("ab") as f:f.write(data)
                    j["bytes"]+=n
                self.reply(200,{"bytes":j["bytes"]});return
            with LOCK:j["state"]="validating"
            threading.Thread(target=run_job,args=(j,),daemon=True).start()
            self.reply(200,job_status(j))
        except Exception as e:self.reply(400,{"error":str(e)[:400]})
def main():
    global ROOT,TOKEN,BLENDER
    p=argparse.ArgumentParser();p.add_argument("--blender",required=True);p.add_argument("--root",required=True);p.add_argument("--port",type=int,default=8766);p.add_argument("--test-token",default=None,help=argparse.SUPPRESS);a=p.parse_args()
    BLENDER=pathlib.Path(a.blender).resolve();ROOT=pathlib.Path(a.root).resolve()
    if not BLENDER.is_file() or not IMPORTER.is_file():raise RuntimeError("Blender or trusted importer missing")
    ROOT.mkdir(parents=True,exist_ok=True)
    TOKEN=a.test_token or secrets.token_urlsafe(32)
    server=http.server.ThreadingHTTPServer(("127.0.0.1",a.port),Handler);server.daemon_threads=True
    print("Cabinet render bridge: http://127.0.0.1:"+str(a.port)+"/",flush=True)
    server.serve_forever()
if __name__=="__main__":main()
