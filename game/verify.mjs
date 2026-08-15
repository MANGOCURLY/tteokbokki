#!/usr/bin/env node
/* 분식집 접객 RPG — 설계 데이터 검증 (verify.py의 Node 포팅본)
   왜: 이 PC에 Python이 없어 verify.py를 실행할 수 없다. 검증 항목은 1:1 동일.
   사용: node game/verify.mjs   (전 항목 통과 시 exit 0) */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const P = (...a) => path.join(HERE, ...a);

const ok = [], errs = [];
function check(cond, msgOk, msgErr){ (cond ? ok : errs).push(cond ? msgOk : msgErr); return cond; }

/* 결정적 난수 (verify.py의 random.seed(99)와 같은 목적 — 시드만 다름) */
let seed = 99;
function rnd(){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function choice(arr){ return arr[Math.floor(rnd()*arr.length)]; }
function weighted(items, ws){
  let tot = ws.reduce((a,b)=>a+b,0), r = rnd()*tot;
  for(let i=0;i<items.length;i++){ r -= ws[i]; if(r<=0) return items[i]; }
  return items[items.length-1];
}

/* ── 1. JSON 파싱 ── */
const FILES = ['data/words-core-150.json','data/menu-bunsik.json',
               'data/dialogue-templates-bunsik.json','data/dialogue-bunsik-sample.json'];
const D = {};
for(const f of FILES){
  try{ D[f] = JSON.parse(fs.readFileSync(P(f),'utf8')); }
  catch(e){ errs.push(`[1] 파싱 실패 ${f}: ${e.message}`); }
}
if(errs.length){ console.log(errs.map(e=>'  X '+e).join('\n')); process.exit(1); }
ok.push('[1] JSON 4개 파싱 성공');

const W = D['data/words-core-150.json'].words;
const M = D['data/menu-bunsik.json'];
const T = D['data/dialogue-templates-bunsik.json'];
const kos = W.map(w=>w.ko);

/* ── 2. 단어 무결성 ── */
const cnt = a => a.reduce((m,k)=>(m[k]=(m[k]||0)+1,m),{});
const dupKo = Object.entries(cnt(kos)).filter(([,c])=>c>1).map(([k])=>k);
const dupMn = Object.entries(cnt(W.map(w=>w.mean))).filter(([,c])=>c>1).map(([k])=>k);
check(!dupKo.length && !dupMn.length,
  `[2] 단어 ${W.length}개, ko/mean 중복 0`,
  `[2] 중복 발견 ko=${dupKo} mean=${dupMn}`);

/* ── 3. 기존 app.js quizOk 필터 재현 ── */
function norm(s){
  s = String(s).split(' / ')[0].replace(/\([^)]*\)/g,'').split(',')[0];
  return s.replace(/\s+/g,' ').trim();
}
const bad = W.filter(w => !(
  w.type !== 'sentence' && w.pos !== '문법'
  && norm(w.ko) && norm(w.mean)
  && /[가-힣]/.test(norm(w.ko))
  && !/[가-힣]/.test(norm(w.mean))
  && norm(w.mean).length <= 40)).map(w=>w.ko);
check(!bad.length, `[3] quizOk ${W.length}개 전부 통과`, `[3] quizOk 탈락: ${bad}`);

/* ── 4. 오답 보기 확보 가능성 ── */
const by = {};
for(const w of W){ (by[w.level+'|'+w.pos] ||= []).push(w); }
const fail4 = W.filter(w => (by[w.level+'|'+w.pos]||[]).filter(x =>
  x.ko !== w.ko && !x.confusableGroups.some(g=>w.confusableGroups.includes(g))
).length < 3).map(w=>w.ko);
check(!fail4.length, `[4] 1순위 규칙만으로 오답 3개 확보 — ${W.length}/${W.length}`,
  `[4] 오답 확보 실패: ${fail4}`);

/* ── 5. 메뉴 / 레벨 노출 분포 ── */
const sp = M.menus.reduce((a,m)=>a+m.spawnRate,0);
check(Math.abs(sp-1.0)<1e-9, '[5a] spawnRate 합계 1.0', `[5a] spawnRate 합계 ${sp}`);
check(M.menus.every(m=>m.levelMix.length===5 && m.ingredients.length===5),
  '[5b] 모든 메뉴 levelMix 5개 / 재료 5개', '[5b] levelMix 또는 ingredients 길이 오류');
const c5 = {};
for(const m of M.menus) for(const lv of m.levelMix) c5[lv]=(c5[lv]||0)+m.spawnRate;
const tot5 = Object.values(c5).reduce((a,b)=>a+b,0);
const dist = Object.fromEntries(Object.entries(c5).map(([k,v])=>[k, Math.round(v/tot5*1000)/10]));
check((dist[3]||0) >= 20, `[5c] 레벨 노출 ${JSON.stringify(dist)} — 고급 20% 이상 확보`,
  `[5c] 고급 단어 노출 부족: ${JSON.stringify(dist)}`);

/* ── 6. 정산 로직 전수 테스트 ── */
const RATE = Object.fromEntries(M.payoutTable.map(r=>[r.wrongTier, r.rate]));
const HINT = {0:0.0, 1:0.0, 2:0.1, 3:0.3};
const COEF = M.settlementCoefficient.value;
function settle(price, qty, nwrong, nrec, hint, mini){
  const tier = Math.min(5, Math.floor(0.5*nrec + 1.0*(nwrong-nrec)));
  let base = RATE[tier];
  if(mini && tier>=3) base = tier===3 ? 0.6 : 0.0;
  const fin = base >= 0 ? Math.max(0, base - HINT[hint]) : base;
  return [Math.round(price*qty*fin*COEF), tier];
}
let viol=[], n6=0;
for(let nw=0;nw<6;nw++) for(let nr=0;nr<=nw;nr++) for(let h=0;h<4;h++)
  for(const qty of [1,2,3]) for(const mini of [false,true]){
    n6++;
    const [amt] = settle(3000, qty, nw, nr, h, mini);
    const floor = Math.round(-0.2*3000*qty*COEF)-1;
    if(amt < floor) viol.push([nw,nr,h,qty,mini,amt]);
  }
check(!viol.length, `[6] 정산 전수 ${n6}조합 — 손실 하한 위반 0건`,
  `[6] 손실 하한 위반 ${viol.length}건: ${JSON.stringify(viol.slice(0,3))}`);

/* ── 7. 경제 밸런스 (기존 퀴즈 대비) ── */
function serve(p, mini=true){
  const m = weighted(M.menus, M.menus.map(x=>x.spawnRate));
  const pr = Math.min(0.95, p+0.30);
  let w=0, left=M.retry.perCustomer;
  for(let i=0;i<5;i++){
    if(rnd()<p) continue;
    if(left>0){ left--; w += rnd()<pr ? 0.5 : 1.0; }
    else w += 1.0;
  }
  const tier = Math.min(5, Math.floor(w));
  let base = RATE[tier];
  if(mini && tier>=3 && rnd()<0.75) base = tier===3 ? 0.6 : 0.0;
  const tip = rnd() < Math.min(0.95, p+0.15) ? 240 : 0;
  return (m.price*base + tip)*COEF;
}
const ratios={};
for(const p of [0.5,0.7,0.85]){
  let s=0; for(let i=0;i<20000;i++) s+=serve(p);
  ratios[p]=(s/20000)/500;
}
check(Object.values(ratios).every(r=>r>=0.7&&r<=2.0),
  `[7] 계수 ${COEF} → 퀴즈 5문항 대비 `+Object.entries(ratios).map(([p,r])=>`${Math.round(p*100)}%:${r.toFixed(1)}배`).join(' / '),
  `[7] 경제 밸런스 이탈: ${JSON.stringify(ratios)}`);

/* ── 8. 단어 커버리지 ── */
const bylv = {};
for(const w of W){ (bylv[w.level] ||= []).push(w.ko); }
function cover(N){
  const seen = new Set();
  for(let i=0;i<N;i++){
    const m = weighted(M.menus, M.menus.map(x=>x.spawnRate));
    for(const lv of m.levelMix){
      const pool = bylv[lv].filter(k=>!seen.has(k));
      seen.add(choice(pool.length ? pool : bylv[lv]));
    }
  }
  return seen.size;
}
const r8 = Array.from({length:200}, ()=>cover(70));
check(Math.min(...r8) === W.length,
  `[8] 미노출 우선 출제 → 손님 70명에 ${W.length}/${W.length} (200회 전부)`,
  `[8] 커버리지 미달: 최저 ${Math.min(...r8)}/${W.length}`);

/* ── 9. 대화 템플릿 ── */
const menuIds = new Set(M.menus.map(m=>m.id));
const tmplKeys = new Set(Object.keys(T.orderTemplates).filter(k=>!k.startsWith('_')));
check([...tmplKeys].sort().join()===[...menuIds].sort().join(),
  '[9a] 주문 템플릿 메뉴 키 5종 일치', `[9a] 메뉴 키 불일치`);
const kw = new Set();
for(const [k,v] of Object.entries(T.orderTemplates)) if(!k.startsWith('_')) for(const x of v) kw.add(x.keyword);
for(const v of Object.values(T.greet)) for(const x of v) kw.add(x.keyword);
const miss = [...kw].filter(k=>!kos.includes(k)).sort();
check(!miss.length, `[9b] 템플릿 keyword ${kw.size}개 전부 단어 풀에 존재`,
  `[9b] 단어 풀에 없는 keyword: ${miss}  ← 제작 퀴즈 1번 슬롯이 깨진다`);
const nodes = Object.values(T.greet).flat();
const badw = nodes.filter(x=>(x.wrong||[]).length!==2).map(x=>x.id);
check(!badw.length, '[9c] 인사 노드 정답1 + 오답2 구조 정상', `[9c] 선택지 구조 오류: ${badw}`);
const lenbad = [];
for(const x of nodes){
  const L = [x.correct, ...x.wrong].map(s=>s.length);
  if(Math.max(...L)-Math.min(...L) > 15) lenbad.push([x.id, L]);
}
check(!lenbad.length, '[9d] 선택지 길이 편차 15자 이내', `[9d] 길이 편차 초과: ${JSON.stringify(lenbad)}`);
const leak = nodes.filter(x=>x.line.includes(x.correct)).map(x=>x.id);
check(!leak.length, '[9e] NPC 대사에 정답 유출 없음', `[9e] 정답 유출: ${leak}`);

/* ── 10. 문서 상호 일치 ── */
const docs = {};
for(const fn of ['GAME_SPEC_FINAL.md','CLAUDE_CODE_PROMPT.md','DECISIONS_CHECKLIST.md',
                 'RESEARCH_REFERENCES.md','DIALOGUE_GEN_PROMPT.md']){
  if(!fs.existsSync(P(fn))){ errs.push(`[10] 문서 없음: ${fn}`); continue; }
  docs[fn] = fs.readFileSync(P(fn),'utf8');
}
const S = docs['GAME_SPEC_FINAL.md']||'', PR = docs['CLAUDE_CODE_PROMPT.md']||'';
const missing = [String(COEF),'shopGame.buffer',String(W.length),'70명'].filter(t=>!S.includes(t)||!PR.includes(t));
check(!missing.length, '[10] 스펙·프롬프트에 계수/버퍼위치/단어수/커버리지 기준 일치',
  `[10] 문서 불일치, 누락 토큰: ${missing}`);
const stale = Object.entries(docs).filter(([,t])=>t.includes('150단어')).map(([fn])=>fn);
check(!stale.length, "[11] 구 수치 '150단어' 잔존 없음", `[11] 구 수치 잔존: ${stale}`);

/* ── 12. 아카이브 분리 ── */
check(!fs.existsSync(P('GAME_SPEC.md')),
  '[12] 구 스펙(v2)이 archive/로 분리됨',
  '[12] 루트에 구 스펙 GAME_SPEC.md 잔존 — Claude Code가 혼동한다');

/* ── 출력 ── */
console.log('='.repeat(62));
console.log(' 분식집 접객 RPG — 설계 데이터 검증 (Node 포팅본)');
console.log('='.repeat(62));
for(const x of ok) console.log('  O', x);
if(errs.length){
  console.log(`\n  실패 ${errs.length}건`);
  for(const e of errs) console.log('  X', e);
  console.log('\n실패 항목을 고치기 전에는 커밋하지 마세요.');
  process.exit(1);
}
console.log(`\n  전 항목 통과 (${ok.length}/${ok.length})`);
