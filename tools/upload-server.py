"""Phone -> PC upload page over wifi (owner 2026-11-20: "quick link to upload large file over wifi").
Open http://<pc wifi ip>:<port>/ on the phone, pick files, they stream straight to disk in ../incoming/
(no size limit, no copy in memory). Run: python tools/upload-server.py [port=8131]"""
import os, sys, re, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import unquote

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8131
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "incoming")
os.makedirs(OUT, exist_ok=True)

PAGE = """<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Send to PC</title><style>
body{margin:0;font:18px system-ui,sans-serif;background:#14202a;color:#eef3f6;padding:20px}
h1{font-size:24px;margin:0 0 16px}
label{display:block;background:#2e7d5b;color:#fff;text-align:center;padding:22px;border-radius:12px;font-size:22px;font-weight:600}
input{display:none}
.row{background:#1f2f3b;border:1px solid #35495a;border-radius:10px;padding:12px;margin-top:12px}
.bar{height:12px;background:#35495a;border-radius:6px;margin-top:8px;overflow:hidden}
.fill{height:100%;width:0;background:#4fc38a}
.ok{color:#7ee0a8}.err{color:#ff9a8a}
</style></head><body>
<h1>Send files to the PC</h1>
<label>Choose files<input id="f" type="file" multiple></label>
<div id="list"></div>
<script>
const list=document.getElementById('list');
document.getElementById('f').onchange=async e=>{
  for(const file of e.target.files){
    const row=document.createElement('div');row.className='row';
    row.innerHTML='<div></div><div class="bar"><div class="fill"></div></div><div class="st">Waiting</div>';
    row.children[0].textContent=file.name+' ('+(file.size/1048576).toFixed(1)+' MB)';
    list.prepend(row);
    const fill=row.querySelector('.fill'),st=row.querySelector('.st');
    await new Promise(res=>{
      const x=new XMLHttpRequest();x.open('PUT','/upload?name='+encodeURIComponent(file.name));
      x.upload.onprogress=p=>{if(p.lengthComputable){fill.style.width=(100*p.loaded/p.total)+'%';st.textContent=Math.round(100*p.loaded/p.total)+'%';}};
      x.onload=()=>{if(x.status===200){fill.style.width='100%';st.textContent='Saved on the PC';st.className='st ok';}else{st.textContent='Failed ('+x.status+')';st.className='st err';}res();};
      x.onerror=()=>{st.textContent='Failed (connection)';st.className='st err';res();};
      x.send(file);
    });
  }
  e.target.value='';
};
</script></body></html>"""

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = PAGE.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_PUT(self):
        if not self.path.startswith("/upload?name="):
            self.send_error(404); return
        name = os.path.basename(unquote(self.path.split("=", 1)[1])) or "file"
        name = re.sub(r"[^\w.\- ()]", "_", name)
        dest = os.path.join(OUT, time.strftime("%Y%m%d-%H%M%S-") + name)
        left = int(self.headers.get("Content-Length", 0))
        with open(dest, "wb") as fh:
            while left > 0:
                chunk = self.rfile.read(min(left, 1 << 20))
                if not chunk: break
                fh.write(chunk); left -= len(chunk)
        ok = left == 0
        if not ok: os.remove(dest)
        print(("saved " if ok else "incomplete ") + dest, flush=True)
        self.send_response(200 if ok else 400); self.send_header("Content-Length", "0"); self.end_headers()

    def log_message(self, *a): pass

print(f"upload page on port {PORT}, saving to {OUT}", flush=True)
ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
