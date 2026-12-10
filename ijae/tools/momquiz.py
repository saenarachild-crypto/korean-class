# -*- coding: utf-8 -*-
"""엄마 확인용 카톡 메시지 만들기: python3 momquiz.py [YYYY-MM-DD]
ijae/index.html 안의 데이터로 그날 문제와 답을 뽑는다. 주말·자료 없는 날은 SKIP 출력."""
import json, re, sys, datetime, html, os

def _load_data(src):
    import json, re, os, base64
    m = re.search(r'<script type="application/json" id="data-enc">(.*?)</script>', src, re.S)
    if not m:
        return json.loads(re.search(r'<script type="application/json" id="data">(.*?)</script>', src, re.S).group(1))
    E = json.loads(m.group(1))
    pw = os.environ.get('IJAE_PW')
    if not pw: raise SystemExit('NOPW: 가족 비밀번호를 환경변수 IJAE_PW로 넘겨 주세요')
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    from cryptography.hazmat.primitives import hashes
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=base64.b64decode(E['salt']), iterations=E['iter']).derive(pw.encode())
    return json.loads(AESGCM(key).decrypt(base64.b64decode(E['iv']), base64.b64decode(E['ct']), None))

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'index.html'), encoding='utf-8').read()
D = _load_data(src)
day = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else (datetime.datetime.utcnow() + datetime.timedelta(hours=9)).date()
start = datetime.date.fromisoformat(D['start'])
diff = (day - start).days
DOW = '월화수목금토일'
if diff < 0: print('SKIP'); sys.exit()
w, d = diff // 7 + 1, diff % 7 + 1
wk = D['weeks'].get(str(w))
if d > 5 or not wk or not wk['days'][d-1]: print('SKIP'); sys.exit()
dd = wk['days'][d-1]
seed = w * 31 + d * 17
txt = lambda s: html.unescape(re.sub(r'<[^>]+>', '', s)).strip()
L = [f"[👩 엄마 확인] {day.month}/{day.day}({DOW[day.weekday()]}) 이재 과제 체크",
     "이재가 오늘 공부를 끝냈으면 아래를 물어보고, 앱의 '엄마 확인' 카드에 ⭕/❌ 누른 뒤 엄마 비밀번호로 완료(엄마 +10,000원).", ""]
n = len(dd['vocab'])
L.append("① 단어 — 영어를 불러 주고 뜻 말하기 (앱 카드와 같은 단어)")
for k in range(3):
    v = dd['vocab'][(seed + k * 7) % n]; L.append(f"   • {v['w']} → {v['m']}")
g = dd['gram']['q'][seed % len(dd['gram']['q'])]
rot = (seed * 7 + 3) % len(g['c']); ch = g['c'][rot:] + g['c'][:rot]
L += ["", "② 문법 — 문제를 읽어 주고 고르게 하기", f"   Q. {txt(g['q'])}", "   보기: " + " / ".join(f"{i+1}) {txt(c)}" for i, c in enumerate(ch)), f"   정답: {txt(g['c'][g['a']])}"]
s = dd['sent'][(seed + 2) % len(dd['sent'])]
L += ["", "③ 해석 — 영어 문장을 보여 주고 우리말로", f"   {s['e']}", f"   모범 해석: {s['k']} (뜻이 같으면 정답)"]
cu = dd.get('cheon') or {}
if cu.get('unit'):
    cs = dd.get('cs')
    if cs:
        c1 = cs[(seed + 3) % len(cs)]
        L += ["", f"④ 천일문 {cu['unit']} 변형 문장 — 문장을 보여 주고 어디서 끊는지(/)와 해석 말하기", f"   {c1['e']}",
              "   끊어읽기: " + " / ".join(f"{c} [{r}]" for c, r in zip(c1['chunks'], c1['roles'])), f"   모범 해석: {c1['k']}"]
    else:
        L += ["", f"④ 천일문 {cu['unit']} ({cu.get('title','')}) — 책을 펴서 오늘 범위 문장 2개를 골라 해석시키기", "   정답 확인: 천일비급(해설집)"]
if dd.get('pool'):
    B = dd['pool']['B']; q = B[0] if seed % 2 == 0 else B[8 if len(B) > 8 else 0]
else:
    qs = dd['math']['q']; q = qs[seed % len(qs)]
L += ["", "⑤ 수학 — 오늘 학습지에 있는 문제. 노트에서 이 문제 풀이를 찾아 설명해 보라고 하기", f"   Q. {q['q']}", f"   정답: {q['a']}"]
if dd.get('kor'):
    L += ["", f"⑥ 국어 — 개념의 나비효과 {dd['kor']['label']}: 워크북에서 틀린 문제 하나를 골라 '왜 그게 답인지' 설명해 보라고 하기 (정답·해설: 답지)"]
L += ["", "❌가 2개 이상이면 그 부분을 내일 아침에 다시 보게 해 주세요."]
print("\n".join(L))
