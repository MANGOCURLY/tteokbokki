#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
분식집 접객 RPG — 설계 데이터 검증 스크립트
사용: python3 game/verify.py
전 항목 통과 시 exit 0, 하나라도 실패하면 exit 1
"""
import json, re, math, random, statistics, collections, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
def P(*a): return os.path.join(HERE, *a)

ok, errs = [], []
def check(cond, msg_ok, msg_err):
    (ok if cond else errs).append(msg_ok if cond else msg_err)
    return cond

random.seed(99)

# ── 1. JSON 파싱 ─────────────────────────────────────────────
FILES = ['data/words-core-150.json', 'data/menu-bunsik.json',
         'data/dialogue-templates-bunsik.json', 'data/dialogue-bunsik-sample.json']
D = {}
for f in FILES:
    try:
        D[f] = json.load(open(P(f), encoding='utf-8'))
    except Exception as e:
        errs.append(f"[1] 파싱 실패 {f}: {e}")
if errs:
    print("\n".join("  X " + e for e in errs)); sys.exit(1)
ok.append("[1] JSON 4개 파싱 성공")

W = D['data/words-core-150.json']['words']
M = D['data/menu-bunsik.json']
T = D['data/dialogue-templates-bunsik.json']
kos = [w['ko'] for w in W]

# ── 2. 단어 무결성 ───────────────────────────────────────────
dup_ko  = [k for k, c in collections.Counter(kos).items() if c > 1]
dup_mn  = [k for k, c in collections.Counter(w['mean'] for w in W).items() if c > 1]
check(not dup_ko and not dup_mn,
      f"[2] 단어 {len(W)}개, ko/mean 중복 0",
      f"[2] 중복 발견 ko={dup_ko} mean={dup_mn}")

# ── 3. 기존 app.js quizOk 필터 재현 ──────────────────────────
def norm(s):
    s = s.split(' / ')[0]
    s = re.sub(r'\([^)]*\)', '', s)
    s = s.split(',')[0]
    return re.sub(r'\s+', ' ', s).strip()
bad = [w['ko'] for w in W if not (
    w['type'] != 'sentence' and w['pos'] != '문법'
    and norm(w['ko']) and norm(w['mean'])
    and re.search(r'[가-힣]', norm(w['ko']))
    and not re.search(r'[가-힣]', norm(w['mean']))
    and len(norm(w['mean'])) <= 40)]
check(not bad, f"[3] quizOk {len(W)}개 전부 통과", f"[3] quizOk 탈락: {bad}")

# ── 4. 오답 보기 확보 가능성 ─────────────────────────────────
by = collections.defaultdict(list)
for w in W: by[(w['level'], w['pos'])].append(w)
fail = [w['ko'] for w in W if len([
    x for x in by[(w['level'], w['pos'])]
    if x['ko'] != w['ko'] and not (set(x['confusableGroups']) & set(w['confusableGroups']))]) < 3]
check(not fail, f"[4] 1순위 규칙만으로 오답 3개 확보 — {len(W)}/{len(W)}",
      f"[4] 오답 확보 실패: {fail}")

# ── 5. 메뉴 / 레벨 노출 분포 ─────────────────────────────────
sp = sum(m['spawnRate'] for m in M['menus'])
check(abs(sp - 1.0) < 1e-9, f"[5a] spawnRate 합계 1.0", f"[5a] spawnRate 합계 {sp}")
check(all(len(m['levelMix']) == 5 and len(m['ingredients']) == 5 for m in M['menus']),
      "[5b] 모든 메뉴 levelMix 5개 / 재료 5개", "[5b] levelMix 또는 ingredients 길이 오류")
c = collections.Counter()
for m in M['menus']:
    for lv in m['levelMix']: c[lv] += m['spawnRate']
tot = sum(c.values())
dist = {k: round(v / tot * 100, 1) for k, v in sorted(c.items())}
check(dist.get(3, 0) >= 20,
      f"[5c] 레벨 노출 {dist} — 고급 20% 이상 확보",
      f"[5c] 고급 단어 노출 부족: {dist}")

# ── 6. 정산 로직 전수 테스트 ─────────────────────────────────
RATE = {r['wrongTier']: r['rate'] for r in M['payoutTable']}
HINT = {0: 0.0, 1: 0.0, 2: 0.1, 3: 0.3}
COEF = M['settlementCoefficient']['value']
def settle(price, qty, nwrong, nrec, hint, mini):
    tier = min(5, math.floor(0.5 * nrec + 1.0 * (nwrong - nrec)))
    base = RATE[tier]
    if mini and tier >= 3:
        base = 0.6 if tier == 3 else 0.0
    final = max(0.0, base - HINT[hint]) if base >= 0 else base
    return round(price * qty * final * COEF), tier
viol, n = [], 0
for nw in range(6):
    for nr in range(nw + 1):
        for h in range(4):
            for qty in (1, 2, 3):
                for mini in (False, True):
                    n += 1
                    amt, tier = settle(3000, qty, nw, nr, h, mini)
                    floor = round(-0.2 * 3000 * qty * COEF) - 1
                    if amt < floor: viol.append((nw, nr, h, qty, mini, amt))
check(not viol, f"[6] 정산 전수 {n}조합 — 손실 하한 위반 0건",
      f"[6] 손실 하한 위반 {len(viol)}건: {viol[:3]}")

# ── 7. 경제 밸런스 (기존 퀴즈 대비) ──────────────────────────
def serve(p, mini=True):
    m = random.choices(M['menus'], weights=[x['spawnRate'] for x in M['menus']])[0]
    pr = min(0.95, p + 0.30); w = 0.0; left = M['retry']['perCustomer']
    for _ in range(5):
        if random.random() < p: continue
        if left > 0:
            left -= 1; w += 0.5 if random.random() < pr else 1.0
        else: w += 1.0
    tier = min(5, math.floor(w)); base = RATE[tier]
    if mini and tier >= 3 and random.random() < 0.75:
        base = 0.6 if tier == 3 else 0.0
    tip = 240 if random.random() < min(0.95, p + 0.15) else 0
    return (m['price'] * base + tip) * COEF
ratios = {}
for p in (0.5, 0.7, 0.85):
    avg = statistics.mean(serve(p) for _ in range(20000))
    ratios[p] = avg / 500          # 기존 퀴즈 5문항 = 500원
check(all(0.7 <= r <= 2.0 for r in ratios.values()),
      f"[7] 계수 {COEF} → 퀴즈 5문항 대비 " + " / ".join(f"{p:.0%}:{r:.1f}배" for p, r in ratios.items()),
      f"[7] 경제 밸런스 이탈: {ratios}")

# ── 8. 단어 커버리지 ─────────────────────────────────────────
bylv = collections.defaultdict(list)
for w in W: bylv[w['level']].append(w['ko'])
def cover(N):
    seen = set()
    for _ in range(N):
        m = random.choices(M['menus'], weights=[x['spawnRate'] for x in M['menus']])[0]
        for lv in m['levelMix']:
            pool = [k for k in bylv[lv] if k not in seen] or bylv[lv]
            seen.add(random.choice(pool))
    return len(seen)
r = [cover(70) for _ in range(200)]
check(min(r) == len(W),
      f"[8] 미노출 우선 출제 → 손님 70명에 {len(W)}/{len(W)} (200회 전부)",
      f"[8] 커버리지 미달: 최저 {min(r)}/{len(W)}")

# ── 9. 대화 템플릿 ───────────────────────────────────────────
menu_ids = {m['id'] for m in M['menus']}
tmpl_keys = set(k for k in T['orderTemplates'] if not k.startswith('_'))
check(tmpl_keys == menu_ids, "[9a] 주문 템플릿 메뉴 키 5종 일치",
      f"[9a] 메뉴 키 불일치: {tmpl_keys ^ menu_ids}")
kw = {x['keyword'] for k, v in T['orderTemplates'].items() if not k.startswith('_') for x in v}
kw |= {x['keyword'] for v in T['greet'].values() for x in v}
miss = sorted(kw - set(kos))
check(not miss, f"[9b] 템플릿 keyword {len(kw)}개 전부 단어 풀에 존재",
      f"[9b] 단어 풀에 없는 keyword: {miss}  ← 제작 퀴즈 1번 슬롯이 깨진다")
nodes = [x for v in T['greet'].values() for x in v]
badw = [x['id'] for x in nodes if len(x.get('wrong', [])) != 2]
check(not badw, "[9c] 인사 노드 정답1 + 오답2 구조 정상", f"[9c] 선택지 구조 오류: {badw}")
lenbad = []
for x in nodes:
    opts = [x['correct']] + x['wrong']
    if max(map(len, opts)) - min(map(len, opts)) > 15: lenbad.append((x['id'], list(map(len, opts))))
check(not lenbad, "[9d] 선택지 길이 편차 15자 이내", f"[9d] 길이 편차 초과: {lenbad}")
leak = [x['id'] for x in nodes if x['correct'] in x['line']]
check(not leak, "[9e] NPC 대사에 정답 유출 없음", f"[9e] 정답 유출: {leak}")

# ── 10. 문서 상호 일치 ───────────────────────────────────────
docs = {}
for fn in ['GAME_SPEC_FINAL.md', 'CLAUDE_CODE_PROMPT.md', 'DECISIONS_CHECKLIST.md',
           'RESEARCH_REFERENCES.md', 'DIALOGUE_GEN_PROMPT.md']:
    p = P(fn)
    if not os.path.exists(p): errs.append(f"[10] 문서 없음: {fn}"); continue
    docs[fn] = open(p, encoding='utf-8').read()
S, PR = docs.get('GAME_SPEC_FINAL.md', ''), docs.get('CLAUDE_CODE_PROMPT.md', '')
missing = [t for t in [str(COEF), 'shopGame.buffer', str(len(W)), '70명'] if t not in S or t not in PR]
check(not missing, "[10] 스펙·프롬프트에 계수/버퍼위치/단어수/커버리지 기준 일치",
      f"[10] 문서 불일치, 누락 토큰: {missing}")
stale = [fn for fn, t in docs.items() if '150단어' in t]
check(not stale, "[11] 구 수치 '150단어' 잔존 없음", f"[11] 구 수치 잔존: {stale}")

# ── 12. 아카이브 분리 ────────────────────────────────────────
check(not os.path.exists(P('GAME_SPEC.md')),
      "[12] 구 스펙(v2)이 archive/로 분리됨",
      "[12] 루트에 구 스펙 GAME_SPEC.md 잔존 — Claude Code가 혼동한다")

# ── 출력 ─────────────────────────────────────────────────────
print("=" * 62)
print(" 분식집 접객 RPG — 설계 데이터 검증")
print("=" * 62)
for x in ok: print("  O", x)
if errs:
    print("\n  실패 %d건" % len(errs))
    for e in errs: print("  X", e)
    print("\n실패 항목을 고치기 전에는 커밋하지 마세요.")
    sys.exit(1)
print("\n  전 항목 통과 (%d/%d)" % (len(ok), len(ok)))
sys.exit(0)
