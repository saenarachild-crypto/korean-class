"""강의 영상의 「설명 구간」(목차 + 한두 줄 설명)을 만든다.

학생 화면의 목차에 '05:30 제목 || 설명' 줄로 들어가면, 누르면 그 장면부터 재생되는
설명 구간 카드로 보인다. 결과는 선생님 화면 강의 등록의 '목차' 칸에 붙여 넣거나
--bundle 로 묶음 json의 그 강의에 바로 넣는다.

사용:
  python3 make_timeline.py <id>_촬영대본.json [시각 파일] [--bundle 묶음.json]
  python3 make_timeline.py --vtt 자막.vtt            (대본 없이 자막만으로)

시각 파일(줄마다 영상 속 시작 시각)은 아래 중 하나:
  - 강의 자막 .vtt (자막 한 칸 = 대본 한 줄일 때. 완성 영상 기준이라 가장 정확)
  - lecture_video.py가 만든 <출력>_줄시각.json ({"cuts": [...]})
  - rec.html이 만든 _줄시각.json ({"lines": [{"i", "start", ...}]})
  - 없으면 글자 수로 어림(lecture_video.py 미리보기와 같은 방식)

구간은 대본의 group(① 풀이법 상기, ② 구조 …)이 바뀌거나 새 문항 화면(q31, q29-3 …)이
시작될 때 나눈다. 설명은 그 구간 대본 문장에서 앞의 한두 문장을 뽑는다(외부 전송 없음).
더 다듬고 싶으면 결과를 제미나이에게 '설명만 40자 안팎으로 다듬어 줘'라고 맡기면 된다.
"""
import json, os, re, sys

MAXLEN = 80


def fmt(t):
    t = int(round(t))
    h, m, s = t // 3600, t % 3600 // 60, t % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def vtt_cues(path):
    cues, cur = [], None
    for line in open(path, encoding="utf-8").read().splitlines():
        m = re.match(r"(\d+):(\d{2}):(\d{2})[.,](\d{3})\s*-->", line) or re.match(r"(\d{2}):(\d{2})[.,](\d{3})\s*-->", line)
        if m:
            g = [int(x) for x in m.groups()]
            t = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000 if len(g) == 4 else g[0] * 60 + g[1] + g[2] / 1000
            cur = {"t": t, "text": ""}; cues.append(cur)
        elif cur is not None and line.strip():
            cur["text"] = (cur["text"] + " " + line.strip()).strip()
        elif not line.strip():
            cur = None
    return cues


def estimate(lines):
    t, out = 0.0, []
    for l in lines:
        out.append(t)
        t += max(2.5, len(l["text"]) / 5.5 + 0.6)
    return out


def starts_from(path, lines):
    if not path:
        return estimate(lines), "글자 수 어림"
    if path.lower().endswith(".vtt"):
        cues = vtt_cues(path)
        if len(cues) != len(lines):
            print(f"주의: 자막 {len(cues)}칸, 대본 {len(lines)}줄이라 수가 달라요. 앞에서부터 맞추고 모자라면 어림합니다.", file=sys.stderr)
        est = estimate(lines)
        return [cues[i]["t"] if i < len(cues) else est[i] for i in range(len(lines))], "자막"
    d = json.load(open(path, encoding="utf-8"))
    if "cuts" in d:
        return d["cuts"][: len(lines)], "줄시각(cuts)"
    st = {x["i"]: x["start"] for x in d.get("lines", [])}
    est = estimate(lines)
    return [st.get(i, est[i]) for i in range(len(lines))], "줄시각(녹화)"


def summarize(texts):
    sents = []
    for t in texts:
        sents += [s.strip() for s in re.split(r"(?<=[.?!])\s+", t) if s.strip()]
    out = ""
    for s in sents:
        if s.endswith("?"):  # 확인 질문은 설명이 아니므로 뺀다
            continue
        nxt = (out + " " + s).strip()
        if out and len(nxt) > MAXLEN:
            break
        out = nxt
        if len(out) >= 45:
            break
    if len(out) > MAXLEN:
        out = out[:MAXLEN].rsplit(" ", 1)[0] + "…"
    return out


def qlabel(screen):
    m = re.match(r"(?:pair:)?q(\d+)(?:-(\d))?$", screen or "")
    if not m:
        return None
    return f"{m.group(1)}번" + (f" {m.group(2)}번 선지" if m.group(2) else "")


def from_script(data, starts):
    lines, segs = data["lines"], []
    for i, l in enumerate(lines):
        g = re.sub(r"^[\u2460-\u2473\d.\s]+", "", l.get("group", "")).strip() or "설명"
        q = qlabel(l.get("screen", ""))
        qn = q.split("번")[0] if q else None
        if not segs or segs[-1]["g"] != g or (qn and segs[-1]["qn"] and qn != segs[-1]["qn"]):
            segs.append({"g": g, "q": None, "qn": None, "t": starts[i], "texts": [], "tags": []})
        s = segs[-1]
        if q and s["q"] is None:
            s["q"], s["qn"] = q, qn
        s["texts"].append(l["text"])
        m = re.match(r"label:(.+)", l.get("screen", ""))
        if m and m.group(1) not in s["tags"]:
            s["tags"].append(m.group(1))
    out = []
    for s in segs:
        title = s["g"] + (" · " + s["q"] if s["q"] else "") + (" (" + ", ".join(s["tags"]) + ")" if s["tags"] else "")
        out.append(f"{fmt(s['t'])} {title} || {summarize(s['texts'])}")
    return out


def from_vtt_only(path):
    cues, segs = vtt_cues(path), []
    for c in cues:
        m = re.match(r"(?:마지막 )?(\d+)번(입니다|이에요| 문제|, \d점 문항)", c["text"])
        head = re.match(r"\((가|나|다)\)", c["text"])
        if not segs or m or head:
            title = (m.group(1) + "번 문항") if m else ("(" + head.group(1) + ") 작품 읽기") if head else "도입"
            segs.append({"t": c["t"], "title": title, "texts": []})
        segs[-1]["texts"].append(c["text"])
    if len(cues) > 3 and len(segs[-1]["texts"]) > 2:  # 마지막 정리 멘트는 따로
        last = segs[-1]["texts"].pop()
        segs.append({"t": cues[-1]["t"], "title": "정리", "texts": [last]})
    return [f"{fmt(s['t'])} {s['title']} || {summarize(s['texts'])}" for s in segs]


def main():
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    if a[0] == "--vtt":
        print("\n".join(from_vtt_only(a[1])))
        return
    bundle = None
    if "--bundle" in a:
        k = a.index("--bundle"); bundle = a[k + 1]; a = a[:k] + a[k + 2:]
    data = json.load(open(a[0], encoding="utf-8"))
    starts, how = starts_from(a[1] if len(a) > 1 else None, data["lines"])
    rows = from_script(data, starts)
    text = "\n".join(rows)
    print(text)
    print(f"\n(시각 기준: {how}, 구간 {len(rows)}개)", file=sys.stderr)
    if bundle:
        b = json.load(open(bundle, encoding="utf-8"))
        hit = [l for l in b.get("lectures", []) if l.get("id") == data.get("id") or os.path.splitext(l.get("video", ""))[0] == data.get("id")]
        if not hit:
            raise SystemExit(f"묶음에서 강의 {data.get('id')}를 못 찾았어요.")
        hit[0]["chapters"] = text
        json.dump(b, open(bundle, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"묶음 {bundle} 의 {data.get('id')} 목차를 바꿨어요.", file=sys.stderr)


if __name__ == "__main__":
    main()
