"""korean-class 저장소의 지난 OMR·셀프해설지·암기 훈련·약술 논술 페이지를 모아 bank.json(보관함)을 만든다.
사용: python3 tools/build_bank.py <korean-class 폴더> <출력 bank.json>"""
import re, json, glob, os, sys
ROOT, OUT = sys.argv[1], sys.argv[2]
BASE = "https://saenarachild-crypto.github.io/korean-class/"
def read(p):
    try: return open(p, encoding="utf-8").read()
    except Exception: return ""
def title(p):
    m = re.search(r"<title>([^<]*)", read(p)); t = m.group(1).strip() if m else os.path.basename(p)
    return re.sub(r"^김현석 국어\s*·\s*", "", t).strip()
def baked(p):
    m = re.search(r"window\.__BAKED_ASGN__\s*=\s*(\{.*?\});\s*\n", read(p), re.S)
    if not m: return None
    try: return json.loads(m.group(1))
    except Exception: return None
def area_of(label):
    if "독서" in label and "문학" not in label: return "독서"
    if "문학" in label and "독서" not in label: return "문학"
    return "공통"

omr = []
for p in sorted(glob.glob(os.path.join(ROOT, "*.html"))):
    b = os.path.basename(p); d = baked(p)
    if not d or "sectionA" not in d or not d["sectionA"].get("answers"): continue
    A, B = d["sectionA"], d.get("sectionB")
    items, n = [], 0
    for sec in [A] + ([B] if B and B.get("answers") else []):
        ar = area_of(sec.get("label", "")); start = sec.get("startNum", 1)
        if sec is A and B and B.get("answers") and ar == "공통": ar = "독서"
        if sec is B and ar == "공통": ar = "문학"
        for i, ans in enumerate(sec["answers"]):
            n += 1; it = {"n": n, "answer": ans, "area": ar}
            if start + i != n: it["ln"] = start + i
            items.append(it)
    note = re.sub(r"\s*·?\s*제출 기한[^·]*$", "", d.get("subTitle", "")).strip(" ·")
    m = re.search(r"(\d{4}-\d{2}-\d{2})", b)
    t = d.get("title", title(p))
    if "mini" in b and m: grp = "미니모의고사"; t = m.group(1)[5:].replace("-", "/") + " 주 " + t
    elif "weekly" in b: grp = "주간과제"
    elif "kkut" in b or "final" in b: grp = "마침내 모의고사 끝판"
    elif "simul" in b or "더프" in b or "deopeu" in b: grp = "마침내 시뮬"
    else: grp = "기타 OMR"
    files = []
    if d.get("problemLink"): files.append({"name": d.get("problemLinkLabel") or "문제지 PDF", "url": d["problemLink"]})
    if d.get("solutionLink"): files.append({"name": "해설지 PDF", "url": d["solutionLink"], "afterDone": True})
    extra = {}
    if d.get("requiredReadings"): extra["readings"] = [{"qRange": r.get("qRange", ""), "title": r.get("title", "")} for r in d["requiredReadings"]]
    if B and B.get("variants"):
        extra["opt"] = {"start": B.get("startNum", 35), "sets": {v.get("name", k): v["answers"] for k, v in B["variants"].items() if v.get("answers")}}
    tm = re.search(r"(\d+)분", d.get("subTitle", ""))
    if tm and len(items) <= 20: extra["timeLimit"] = int(tm.group(1))
    omr.append(dict({"id": b[:-5], "group": grp, "title": t, "date": m.group(1) if m else "", "items": items, "files": files,
                "maxAttempts": d.get("maxAttempts", 3), "cooldownMin": d.get("cooldownMin", 10), "note": note, "src": BASE + b}, **extra))

links = []
def add(group, t, url, url2=None, order=0):
    o = {"group": group, "title": t, "url": url, "order": order}
    if url2: o["omr"] = url2
    links.append(o)
for p in sorted(glob.glob(os.path.join(ROOT, "self-*.html"))):
    b = os.path.basename(p); m = re.search(r"(\d+)", b)
    add("마침내 시뮬 셀프해설지", title(p), BASE + b, order=int(m.group(1)) if m else 0)
    if '"questions"' in read(p):  # 사이트에서 채점 + 셀프해설지 과제로 낼 수 있게(내용은 낼 때 파일에서 읽음)
        omr.append({"id": b[:-5], "group": "마침내 시뮬 셀프해설지", "title": title(p).replace(" 셀프해설지", ""), "date": "", "lazy": True, "src": BASE + b, "order": int(m.group(1)) if m else 0})
for p in sorted(glob.glob(os.path.join(ROOT, "*셀프해설지*.html"))):
    add("마침내 시뮬 셀프해설지", title(p), BASE + os.path.basename(p), order=12)
for p in sorted(glob.glob(os.path.join(ROOT, "memory-drill-*.html")) + glob.glob(os.path.join(ROOT, "suteukwan-drill-*.html"))):
    b = os.path.basename(p); m = re.search(r"(\d+)", b)
    add("수특완 단기 암기 훈련", title(p), BASE + b, order=int(m.group(1)) if m else 0)
for p in sorted(glob.glob(os.path.join(ROOT, "gojeon_vocab*_OMR.html"))):
    add("고전 어휘", title(p), BASE + os.path.basename(p))
# 약술 논술: 문제지와 OMR을 한 묶음으로
stems = {}
# 약술 논술 페이지는 yaksul 폴더(원본)와 저장소 맨 위(원본 또는 yaksul 폴더로 넘겨 주는 짧은 파일)에 있다
for p in sorted(glob.glob(os.path.join(ROOT, "yaksul_*.html")) + glob.glob(os.path.join(ROOT, "yaksul[0-9]*.html")) + glob.glob(os.path.join(ROOT, "yaksul", "*.html"))):
    b = os.path.basename(p); m = re.match(r"(.+?)_(OMR|paper|문제지)\.html$", b)
    if not m or os.path.getsize(p) < 2000: continue
    rel = os.path.relpath(p, ROOT).replace(os.sep, "/")
    stems.setdefault(m.group(1), {})[m.group(2)] = rel
for stem, fs in stems.items():
    paper = fs.get("paper") or fs.get("문제지"); om = fs.get("OMR")
    main = paper or om
    t = title(os.path.join(ROOT, om or paper)).replace(" OMR", "").replace(" 문제지", "")
    if stem.startswith("yaksul_sp_"): grp = "약술 논술 · 대학별 특강"
    elif stem.startswith("yaksul_gc_") or stem.startswith("yaksul_gram"): grp = "약술 논술 · 문법"
    elif re.match(r"yaksul\d", stem): grp = "약술 논술 · 공통 회차"
    else:
        nm = re.search(r"약술 논술 (\S+) \d", t); grp = "약술 논술 · " + (nm.group(1) if nm else "학생별")
    m = re.findall(r"\d+", stem)
    add(grp, t, BASE + main, BASE + om if (om and paper) else None, order=int(m[0]) if m else 0)
    if om and "var OMR = " in read(os.path.join(ROOT, om)):  # 사이트에서 채점하는 약술형 과제로도 낼 수 있게(내용은 낼 때 파일에서 읽음)
        e = {"id": os.path.basename(om)[:-5], "group": grp, "title": t, "date": "", "lazy": True, "type": "yaksul", "src": BASE + om, "order": int(m[0]) if m else 0}
        if paper: e["paper"] = BASE + paper
        omr.append(e)

links.sort(key=lambda x: (x["group"], x["order"], x["title"]))
GO = ["주간과제", "미니모의고사", "마침내 시뮬", "마침내 시뮬 셀프해설지", "마침내 모의고사 끝판", "기타 OMR"]
omr.sort(key=lambda x: (GO.index(x["group"]) if x["group"] in GO else 50, x["group"], x.get("order", 0), x["date"], x["title"]))
LO = ["마침내 시뮬 셀프해설지", "수특완 단기 암기 훈련", "고전 어휘", "약술 논술 · 공통 회차", "약술 논술 · 문법", "약술 논술 · 대학별 특강"]
links.sort(key=lambda x: (LO.index(x["group"]) if x["group"] in LO else 99, x["group"], x["order"], x["title"]))
json.dump({"built": __import__("datetime").date.today().isoformat(), "omr": omr, "links": links}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
from collections import Counter
print("OMR", len(omr), Counter(o["group"] for o in omr)); print("links", len(links)); print(Counter(l["group"] for l in links))
