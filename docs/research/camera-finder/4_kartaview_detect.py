"""Step 4 (KartaView): open AI model (YOLOE, text prompts) marks possible cameras. ~0.5 s per photo on 4 CPUs.
pip install torch torchvision ultralytics pillow git+https://github.com/ultralytics/CLIP.git
(first run downloads yoloe-11s-seg.pt and mobileclip_blt.ts from github.com)
Safe to run again: skips photos already done. Can run while step 3 is still downloading.
usage: python3 -I 4_kartaview_detect.py [part] [parts]   e.g. "0 2" and "1 2" in two processes -> kv_det_<part>.json"""
import sys, json, os, glob, time
from ultralytics import YOLOE
from PIL import Image
part, parts = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (0, 1)
names = ["cctv camera", "surveillance camera", "dome camera", "solar panel", "electrical box on pole"]
m = YOLOE("yoloe-11s-seg.pt"); m.set_classes(names, m.get_text_pe(names))
outf = f"kv_det_{part}.json"; out = json.load(open(outf)) if os.path.exists(outf) else {}
files = [f for i, f in enumerate(sorted(glob.glob("kv_img/*.jpg"))) if i % parts == part]
t = time.time()
for n, f in enumerate(files):
    k = os.path.basename(f)
    if k in out: continue
    try: im = Image.open(f).convert("RGB")
    except Exception: continue          # still downloading
    w, h = im.size; top = im.crop((0, 0, w, int(h*0.6)))    # cameras are in the upper part
    dets = []
    for ox, tl in ((0, top.crop((0, 0, w//2+200, top.height))), (w//2-200, top.crop((w//2-200, 0, w, top.height)))):
        r = m.predict(tl, imgsz=1280, conf=0.10, verbose=False)[0]
        for b, c, s in zip(r.boxes.xyxy.tolist(), r.boxes.cls.tolist(), r.boxes.conf.tolist()):
            dets.append([names[int(c)], round(s, 3), [round(b[0]+ox), round(b[1]), round(b[2]+ox), round(b[3])]])
    out[k] = dets
    if n % 20 == 0: json.dump(out, open(outf, "w")); print(n, len(files), round(time.time()-t), flush=True)
json.dump(out, open(outf, "w")); print("done", len(out))
