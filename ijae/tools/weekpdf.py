# -*- coding: utf-8 -*-
"""다음 주 교재 PDF 만들기: python3 weekpdf.py [주차]  (주차를 안 주면 오늘(한국시간) 기준 다음 주)
ijae/index.html을 열어 앱의 printDay()로 월~금 교재를 만들고 한 파일로 합친다. 출력: ijae/pdf/weekN.pdf
필요: playwright + chromium(또는 /usr/bin/google-chrome)"""
import asyncio, datetime, json, os, re, sys, shutil
from playwright.async_api import async_playwright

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

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..')
src = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
D = _load_data(src)
start = datetime.date.fromisoformat(D['start'])
today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()
w = int(sys.argv[1]) if len(sys.argv) > 1 else ((today - start).days // 7 + 2)
wk = D['weeks'].get(str(w))
if not wk or not any(wk['days'][:5]): print('NOWEEK', w); sys.exit(0)
mon = start + datetime.timedelta(days=7 * (w - 1)); fri = mon + datetime.timedelta(days=4)
out = os.path.join(root, 'pdf', f'week{w}.pdf')
async def main():
    async with async_playwright() as p:
        exe = shutil.which('google-chrome') or shutil.which('chromium') or None
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}))
        pg = await b.new_page()
        await pg.clock.install(time=datetime.datetime(today.year, today.month, today.day, 8))
        import base64 as _b
        from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC as _P
        from cryptography.hazmat.primitives import hashes as _h
        _E = json.loads(re.search(r'<script type="application/json" id="data-enc">(.*?)</script>', src, re.S).group(1))
        _k = _P(algorithm=_h.SHA256(), length=32, salt=_b.b64decode(_E['salt']), iterations=_E['iter']).derive(os.environ['IJAE_PW'].encode())
        await pg.add_init_script(f"try{{localStorage.setItem('ijae-key-{_E['salt']}','{_b.b64encode(_k).decode()}')}}catch(e){{}}")
        await pg.goto('file://' + os.path.abspath(os.path.join(root, 'index.html')))
        await pg.wait_for_function("typeof printDay==='function'")
        await pg.evaluate("window.print=()=>{}")
        parts = []
        for d in range(1, 6):
            if not wk['days'][d - 1]: continue
            await pg.evaluate(f"printDay({w},{d})"); await pg.clock.run_for(400)
            parts.append(await pg.evaluate("document.querySelector('#printArea').innerHTML"))
        plan = next((x for x in D['plan'] if x['w'] == w), {})
        cover = (f'<div class="pg"><h1>김이재 {w}주차 공부 교재</h1><div class="note">{mon.month}/{mon.day}(월) ~ {fri.month}/{fri.day}(금) · 월~금 날짜별 교재 · 채점이 필요한 시험은 앱에서</div>'
                 f'<h2>이번 주 진도</h2><div class="bx">🇬🇧 영어: {plan.get("eng","")}<br>📐 수학: {plan.get("math","")}<br>📕 국어: {plan.get("kor","")}</div>'
                 '<h2>엄마 체크</h2><div class="bx">매일 밤 10시 30분 카톡으로 오는 확인 문제로 점검해 주세요. 수학 학습지는 그날 이재 레벨에 따라 앱 문제가 조금 달라질 수 있어요(앱 기준으로 채점).</div></div>')
        await pg.evaluate("h=>{document.querySelector('#printArea').innerHTML=h}", cover + ''.join(parts))
        await pg.emulate_media(media='print')
        await pg.pdf(path=out, format='A4', print_background=True)
        await b.close()
asyncio.run(main())
from pypdf import PdfReader, PdfWriter
_w = PdfWriter(clone_from=PdfReader(out)); _w.encrypt(os.environ['IJAE_PW'], algorithm='AES-256'); _w.write(out)
print(out)
