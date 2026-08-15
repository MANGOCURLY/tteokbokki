/* =====================================================================
   떡볶이 게임 (Tteokbokki Game / Jeu de Tteokbokki)
   — 대화형 접객 RPG · Phase 1+2+4
   설계: game/GAME_SPEC_FINAL.md v3 (충돌 시 스펙 문서가 우선)

   app.js가 먼저 로드되어 전역(student, bank, L, updateBank, renderHome,
   persistProgress, currentUserEmail, progressLocked, KNOWN_STREAK)을 제공한다.
   이 파일은 전역에 startShopGame / stopShopGame 두 개만 추가한다.
   ===================================================================== */

(function(){
"use strict";

/* ---------- 상수 ---------- */
var SG_VER = 1;
var DATA_BASE = 'game/data/';
var IMG_BASE  = 'game/캐릭터이미지/';
var CANVAS_W = 256, CANVAS_H = 192;   // 내부 해상도 고정, 정수 배율만 (§15.1)
var TYPE_MS = 30;                     // 타이핑 글자당 ms (§15.5)
var ANSWER_SHOW_MS = 900;             // 오답 시 정답 노출 시간 — 0.8초 이상 필수 (§6.1)
var RACE_WEIGHTS = { beast: 0.35, human: 0.40, alien: 0.25 }; // F5: 외계인은 초반부터 섞는다

/* 종족 → 스프라이트 시트 행 (bust_all 128×160 / faceset_all 96×96, 행: 곰/외계인/사람) */
var RACE_ROW = { beast: 0, alien: 1, human: 2 };
/* 표정 → 열 (평상/기쁨/슬픔) */
var FACE_COL = { neutral: 0, happy: 1, sad: 2 };

/* 손님 발화·주인 응답에 쓰는 속성 표현 (dialogue JSON _placeholders 참조) */
var MODE_WORD = {
  cust:  { human: {t:'포장이요',    f:'먹고 갈게요'},
           alien: {t:'가지고 간다', f:'여기서 먹는다'},
           beast: {t:'싸 줘',       f:'여기서 먹을래'} },
  owner: { t:'포장', f:'매장 식사' }
};
var SPICY_WORD = {
  cust:  { hot:'강하게', none:'약하게' },
  owner: { hot:'매운맛', none:'순한 맛' }
};

/* ---------- 게임 UI 문자열 (기존 앱처럼 fr/en) ---------- */
var GL = {
  fr: {
    title: "Jeu de Tteokbokki",
    served: "clients", retry: "essais", exit: "Quitter",
    shop: "Boutique", recipes: "Recettes", settings: "Options",
    hint: "Indice", hintUsed: "Indice utilisé",
    craftBtn: function(m){ return "Préparer " + m + " !"; },
    craftTitle: "En cuisine",
    q_ko2mean: "Que veut dire…", q_mean2ko: "Comment dit-on…",
    answerWas: "La bonne réponse :",
    reviewAsk: "Le client attend… on réessaie ?",
    reviewGo: "On réessaie !", reviewSkip: "Tant pis, je sers ça",
    reviewTitle: "Seconde chance",
    resultTitle: "Addition",
    taste: "Goût", tip: "Pourboire", bonus: "Service parfait ×2 !",
    hintCost: "Indices", total: "Total", perfect: "PARFAIT",
    reviewOk: "Rattrapé ! Le client patiente.",
    reviewFail: "Raté… on sert comme ça.",
    heardAs: "compris comme", menuL: "Menu", qtyL: "Quantité", modeL: "Sur place/à emporter", spicyL: "Piquant",
    next: "Client suivant →",
    buy: "Acheter", owned: "Embauché·e",
    zen: "Mode Zen (aucune perte, essais illimités)",
    reduceMotion: "Réduire les animations",
    skipTyping: "Texte instantané",
    largeFont: "Grande police",
    affinity: "Affinité", unlockAt: "débloqué à 10",
    lockedWord: "???", exampleLocked: "Exemple : encore 3 bonnes réponses",
    kinds: { normal: "", regular: "Habitué·e", leech: "Client·e difficile" },
    races: { beast: "Client bête", human: "Client", alien: "??? " },
    balloonHintFree: "gratuit", newCard: "Nouvelle carte !",
    emptyRecipes: "Réponds juste pour remplir ton livre de recettes.",
    saveOff: "⚠️ Sauvegarde serveur désactivée — progression locale seulement"
  },
  en: {
    title: "Tteokbokki Game",
    served: "served", retry: "retries", exit: "Exit",
    shop: "Shop", recipes: "Recipes", settings: "Options",
    hint: "Hint", hintUsed: "Hint used",
    craftBtn: function(m){ return "Make " + m + "!"; },
    craftTitle: "Cooking",
    q_ko2mean: "What does this mean…", q_mean2ko: "How do you say…",
    answerWas: "The answer was:",
    reviewAsk: "The customer is waiting… try again?",
    reviewGo: "Let's retry!", reviewSkip: "Serve it anyway",
    reviewTitle: "Second chance",
    resultTitle: "Bill",
    taste: "Taste", tip: "Tip", bonus: "Perfect service ×2!",
    hintCost: "Hints", total: "Total", perfect: "PERFECT",
    reviewOk: "Saved it! The customer waited.",
    reviewFail: "Failed… serving as is.",
    heardAs: "heard as", menuL: "Menu", qtyL: "Quantity", modeL: "For here/to go", spicyL: "Spice",
    next: "Next customer →",
    buy: "Hire", owned: "Hired",
    zen: "Zen mode (no losses, unlimited retries)",
    reduceMotion: "Reduce animations",
    skipTyping: "Instant text",
    largeFont: "Large font",
    affinity: "Affinity", unlockAt: "unlocks at 10",
    lockedWord: "???", exampleLocked: "Example: 3 more correct answers",
    kinds: { normal: "", regular: "Regular", leech: "Picky customer" },
    races: { beast: "Beast customer", human: "Customer", alien: "???" },
    balloonHintFree: "free", newCard: "New card!",
    emptyRecipes: "Answer correctly to fill your recipe book.",
    saveOff: "⚠️ Server save off — local progress only"
  }
};

/* ---------- 모듈 상태 ---------- */
var SG = {
  data: null,        // {words, menu, dial} — JSON 3종
  pool: [],          // 출제 가능한 내장 단어 175개
  byKo: {},          // ko → 단어
  linked: {},        // ko → student.words 항목 (SRS 연동 대상)
  sheetPool: [],     // 학생 시트 단어 (출제 소스로만 사용 — 사용자 결정)
  save: null,        // shopGame 영속 객체 (§13.4)
  run: null,         // 현재 손님 세션
  ui: null,          // DOM 참조
  raf: 0,
  lastT: 0,
  typing: null,      // 타이핑 연출 상태
  canvasDirty: true,
  balloon: null,     // {glyph, t}
  imgs: {},          // bust / face
  active: false,
  lang: 'fr',
  L: GL.fr
};

/* =====================================================================
   1. 순수 로직 — 정산 / 손님 팩토리 / 문제 생성 (Node 테스트 대상)
   ===================================================================== */

/* 오답 가중치 목록 → wrongTier (§8.2) */
function computeTier(weights){
  var sum = 0;
  for(var i=0;i<weights.length;i++) sum += weights[i];
  return Math.min(5, Math.floor(sum));
}

/* 힌트 차감 (§8.3) — step2는 통역사 고용 시 무료 */
function hintPenalty(hintStep, hasInterpreter){
  var p = 0;
  if(hintStep >= 2 && !hasInterpreter) p += 0.1;
  if(hintStep >= 3) p += 0.3;
  return p;
}

/* 정산 계산기 (§8 전체) — 전수 테스트 대상. 부수효과 없음 */
function settleCustomer(o){
  // o: {price, qty, weights[], hintStep, retryUsed, miniResult:'none'|'success'|'fail'|'skip',
  //     tipEligible, tipBase, raceTipMult, kindPayMult, hasInterpreter, zen, coef}
  var tier = computeTier(o.weights);
  var rateRow = null;
  for(var i=0;i<o.payoutTable.length;i++) if(o.payoutTable[i].wrongTier===tier) rateRow = o.payoutTable[i];
  var base = rateRow.rate;
  // 복습 미니게임 성공 시 상향 (§8.4)
  if(tier >= 3 && o.miniResult === 'success') base = (tier === 3) ? 0.6 : 0.0;
  // Zen 모드: 손실 구간 제거 (§14)
  if(o.zen && base < 0) base = 0;
  var pen = hintPenalty(o.hintStep, o.hasInterpreter);
  var finalRate = base >= 0 ? Math.max(0, base - pen) : base;
  var main = o.price * o.qty * finalRate;
  // 팁: ③주문 첫 시도 정답일 때만 (§6.2)
  var tip = o.tipEligible ? Math.round(o.tipBase * o.raceTipMult * o.kindPayMult) : 0;
  // 완벽 접객 보너스 (§8.5)
  var perfect = (tier === 0 && o.hintStep <= 1 && o.retryUsed === 0);
  if(perfect) tip *= 2;
  var totalRaw = main + tip;                       // 계수 적용 전 (밸런싱 모니터링용)
  var total = Math.round(totalRaw * o.coef);       // 정산 계수 0.25 (§12.1)
  return { tier: tier, baseRate: base, finalRate: finalRate, hintPen: pen,
           main: Math.round(main), tip: tip, perfect: perfect,
           totalRaw: Math.round(totalRaw), total: total, mood: rateRow.npcMood };
}

/* 난수 유틸 — 테스트에서 주입 가능하도록 분리 */
function rnd(){ return SG._rnd ? SG._rnd() : Math.random(); }
function pick(arr){ return arr[Math.floor(rnd()*arr.length)]; }
function weightedPick(items, wOf){
  var tot = 0, i;
  for(i=0;i<items.length;i++) tot += wOf(items[i]);
  var r = rnd()*tot;
  for(i=0;i<items.length;i++){ r -= wOf(items[i]); if(r<=0) return items[i]; }
  return items[items.length-1];
}
function shuffleA(a){
  var r = a.slice();
  for(var i=r.length-1;i>0;i--){ var j=Math.floor(rnd()*(i+1)); var t=r[i]; r[i]=r[j]; r[j]=t; }
  return r;
}

/* 단어가 게임 노출된 적 있는가 — 미노출 우선(§7.3)의 판정.
   레시피북(정답 이력) ∪ wrongPool(오답 이력) ∪ 연동 단어의 SRS seen */
function isExposed(ko){
  if(SG.save.recipeBook[ko]) return true;
  if(SG.save.wrongPool.indexOf(ko) >= 0) return true;
  var w = SG.linked[ko];
  return !!(w && w.seen > 0);
}

/* SRS due 판정 — 단골 손님의 출제 소스 (§5.1). 학습 이력이 있고 master가 아닌 것 */
function isDue(w){ return w && w.seen > 0 && w.status !== 'master'; }

/* ---------- 손님 팩토리 (§5) — 부분 지정 + 나머지 자동 생성 ---------- */
function spawnCustomer(overrides){
  overrides = overrides || {};
  var races = Object.keys(RACE_WEIGHTS);
  var race = overrides.race || weightedPick(races, function(r){ return RACE_WEIGHTS[r]; });

  // kind: 해금 조건 미충족 시 가중치가 일반으로 흡수됨 (§5.1)
  var kinds = SG.data.menu.customerKinds.filter(function(k){
    if(k.id === 'regular') return (SG.save.affinity[race]||0) >= 10;
    if(k.id === 'leech')   return SG.save.wrongPool.length >= 3;
    return true;
  });
  var kind = overrides.kind
    ? SG.data.menu.customerKinds.filter(function(k){ return k.id===overrides.kind; })[0]
    : weightedPick(kinds, function(k){ return k.weight; });

  var menu = overrides.menu
    ? SG.data.menu.menus.filter(function(m){ return m.id===overrides.menu; })[0]
    : weightedPick(SG.data.menu.menus, function(m){ return m.spawnRate; });

  var tmpls = SG.data.dial.orderTemplates[menu.id].filter(function(t){ return t.race===race; });
  var tmpl = pick(tmpls);

  // 주문 속성 벡터 (§4) — 템플릿 attrs에 없는 속성은 검사하지 않는다(불투명성 금지)
  var attrs = tmpl.attrs;
  var fixed = tmpl.fixed || {};
  var order = {
    menu: menu.id,
    qty: attrs.indexOf('qty')>=0 ? 1+Math.floor(rnd()*3) : 1,
    takeout: attrs.indexOf('takeout')>=0 ? rnd()<0.5 : null,
    spicy: attrs.indexOf('spicy')>=0 ? (fixed.spicy || (rnd()<0.5?'hot':'none')) : null,
    extra: []
  };
  if(fixed.spicy) order.spicy = fixed.spicy;

  var raceInfo = SG.data.menu.races.filter(function(r){ return r.id===race; })[0];
  return {
    race: race, raceInfo: raceInfo, kind: kind, menu: menu,
    tmpl: tmpl, order: order,
    greet: pick(SG.data.dial.greet[race]),
    expression: 'neutral'
  };
}

/* 손님 발화 문장 채우기 */
function fillLine(line, c, lang){
  var o = c.order, unit = c.menu.attributes.portionUnit;
  var modeW = o.takeout===null ? '' : MODE_WORD.cust[c.race][o.takeout?'t':'f'];
  var out = line
    .replace(/\{qty\}/g, String(o.qty))
    .replace(/\{unit\}/g, unit)
    .replace(/\{mode\}/g, modeW)
    .replace(/\{spicyWord\}/g, o.spicy ? SPICY_WORD.cust[o.spicy] : '');
  return out.replace(/\s+/g,' ').replace(/\s+([.,!?])/g,'$1').trim();
}

/* 번역문(en/fr) 플레이스홀더 채우기 — 힌트 3단계 "문장 전체 번역"용 (§8.3) */
var TR_WORD = {
  en: { t:'to go', f:'for here', hot:'strong', none:'mild' },
  fr: { t:'à emporter', f:'sur place', hot:'fort', none:'doux' }
};
function fillTr(tr, c, lang){
  if(!tr) return '';
  var o = c.order, w = TR_WORD[lang] || TR_WORD.en;
  return String(tr[lang] || tr.en || '')
    .replace(/\{qty\}/g, String(o.qty))
    .replace(/\{mode\}/g, o.takeout===null ? '' : w[o.takeout?'t':'f'])
    .replace(/\{spicyWord\}/g, o.spicy ? w[o.spicy] : '')
    .replace(/\s+/g,' ').replace(/\s+([.,!?])/g,'$1').trim();
}

/* 주인 응답 선택지 3개 생성 (§4.1) — 속성 분기에서 뽑는다 */
function buildOrderChoices(c){
  var o = c.order, menus = SG.data.menu.menus, br = SG.data.dial.responseBranches;
  var unit = c.menu.attributes.portionUnit;
  var ownerMode = o.takeout===null ? '' : MODE_WORD.owner[o.takeout?'t':'f'];

  function fill(t, over){
    over = over || {};
    var wrongMenu = over.wrongMenu || '';
    var modeVal = over.mode !== undefined ? over.mode : ownerMode;
    var s = t;
    // 포장 속성이 없는 주문(짐승 등)은 "{mode}로/{mode}요" 구문을 통째로 걷어낸다
    // — 안 하면 "떡볶이 2인분, 로 준비해 드릴게요" 같은 비문이 나온다
    if(!modeVal) s = s.replace(/,?\s*\{mode\}(로|요)?/g, '');
    s = s
      .replace(/\{menu\}/g, c.menu.ko)
      .replace(/\{wrongMenu\}/g, wrongMenu)
      .replace(/\{qty\}/g, String(o.qty))
      .replace(/\{wrongQty\}/g, String(over.wrongQty||''))
      .replace(/\{unit\}/g, over.wrongMenuUnit || unit)
      .replace(/\{mode\}/g, modeVal)
      .replace(/\{wrongMode\}/g, over.wrongMode || '');
    return s.replace(/\s+/g,' ').replace(/\s+([.,!?])/g,'$1').replace(/,\s*(맞|말)/g,' $1').trim();
  }

  var choices = [{ text: fill(pick(br.allCorrect)), branch: 'allCorrect', ok: true }];

  // 오답 후보 분기 — 템플릿 attrs로 판정 가능한 것만
  var wrongBranches = [];
  var otherMenus = menus.filter(function(m){ return m.id !== o.menu; });
  var wm1 = pick(otherMenus);
  wrongBranches.push({ branch:'menuWrong', make:function(){
    return fill(pick(br.menuWrong), { wrongMenu: wm1.ko, wrongMenuUnit: wm1.attributes.portionUnit });
  }});
  if(c.tmpl.attrs.indexOf('qty')>=0){
    var wq = o.qty===1 ? 2 : (rnd()<0.5 ? o.qty-1 : o.qty+1);
    wrongBranches.push({ branch:'qtyWrong', make:function(){
      return fill(pick(br.qtyWrong), { wrongQty: wq });
    }});
  }
  if(o.takeout!==null || o.spicy){
    var wMode;
    if(o.spicy && (o.takeout===null || rnd()<0.5)){
      wMode = SPICY_WORD.owner[o.spicy==='hot'?'none':'hot'];   // 맵기 반전
    } else {
      wMode = MODE_WORD.owner[o.takeout?'f':'t'];               // 포장/매장 반전
    }
    wrongBranches.push({ branch:'modifierWrong', make:function(){
      return fill(pick(br.modifierWrong), { wrongMode: wMode });
    }});
  }
  // 분기가 1개뿐이면(짐승: menu만) 다른 메뉴로 menuWrong 하나 더
  if(wrongBranches.length < 2){
    var rest = otherMenus.filter(function(m){ return m.id !== wm1.id; });
    var wm2 = pick(rest);
    wrongBranches.push({ branch:'menuWrong', make:function(){
      return fill(pick(br.menuWrong), { wrongMenu: wm2.ko, wrongMenuUnit: wm2.attributes.portionUnit });
    }});
  }
  var picked = shuffleA(wrongBranches).slice(0,2);
  for(var i=0;i<picked.length;i++) choices.push({ text: picked[i].make(), branch: picked[i].branch, ok:false });
  return shuffleA(choices);
}

/* ---------- 출제 단어 선정 (§7.2 / §7.3) ---------- */
function pickQuizWords(c){
  var words = [];
  var used = {};
  // ⭐ 1번 슬롯 = 주문 문장의 핵심 단어 (강제, §7.2)
  var kw = SG.byKo[c.tmpl.keyword];
  words.push(kw); used[kw.ko] = true;

  // keyword가 levelMix에서 자기 레벨 슬롯 1개를 소비한다.
  // 왜: 1번 슬롯을 keyword로 고정하면 levelMix[0]이 버려져
  // 전체 레벨 노출 비율(37/40/23, §12.2)이 무너진다. 같은 레벨을 하나 빼면 분포가 보존된다.
  var mix = c.menu.levelMix.slice();
  var ki = mix.indexOf(kw.level);
  mix.splice(ki >= 0 ? ki : 0, 1);              // 없으면(순대×L1 키워드) 첫 슬롯 제거

  // 손님 kind가 지정하는 소스 (§5.1)
  var sourceList = [];
  if(c.kind.id === 'leech'){
    sourceList = SG.save.wrongPool.slice().reverse()             // 최근 오답 우선
      .map(function(ko){ return SG.byKo[ko] || SG.sheetByKo[ko]; })
      .filter(Boolean);
  } else if(c.kind.id === 'regular'){
    // SRS due — 내장 연동 단어 + 학생 시트 단어 (시트 단어는 여기서만 출제됨)
    sourceList = SG.pool.filter(function(w){ return isDue(SG.linked[w.ko]); })
      .concat(SG.sheetPool.filter(function(w){ return isDue(w.live); }));
    sourceList = shuffleA(sourceList);
  }

  // 2~5번: keyword 소비 후 남은 levelMix 4칸을 먼저 만족시키고, 그 안에서 우선순위 적용
  for(var slot=0; slot<4; slot++){
    var lv = mix[slot];
    var w = pickWordForLevel(lv, sourceList, used);
    words.push(w); used[w.ko] = true;
  }
  return words;
}

function pickWordForLevel(lv, sourceList, used){
  function notUsed(w){ return !used[w.ko]; }
  // 1) kind 소스(단골=SRS due / 까다로운=최근 오답).
  //    슬롯 레벨과 같은 소스 단어를 먼저 쓰고, 없으면 레벨을 무시하고 소스를 쓴다.
  //    왜: 까다로운 손님의 존재 이유가 "내가 틀린 단어만 들고 온다"이므로 소스가 우선이지만,
  //    레벨 무시가 전면화되면 되먹임으로 레벨 노출 비율(37/40/23)이 어긋난다.
  var s = sourceList.filter(notUsed);
  var sLv = s.filter(function(w){ return w.level===lv || w.level===undefined; });
  if(sLv.length) return sLv[0];
  if(s.length) return s[0];
  var lvPool = SG.pool.filter(function(w){ return w.level===lv && notUsed(w); });
  // 2) 미노출 우선 (§7.3 — 커버리지 핵심 규칙)
  var unseen = lvPool.filter(function(w){ return !isExposed(w.ko); });
  if(unseen.length) return pick(unseen);
  // 2b) 이 레벨은 전부 노출됨 → 다른 레벨의 미노출 단어로 대체 (커버리지 가속)
  var unseenAny = SG.pool.filter(function(w){ return notUsed(w) && !isExposed(w.ko); });
  if(unseenAny.length) return pick(unseenAny);
  // 3) SRS due
  var due = lvPool.filter(function(w){ return isDue(SG.linked[w.ko]); });
  if(due.length) return pick(due);
  // 4) 최근 오답
  var wrongs = lvPool.filter(function(w){ return SG.save.wrongPool.indexOf(w.ko)>=0; });
  if(wrongs.length) return pick(wrongs);
  // 5) 랜덤 복습
  return pick(lvPool);
}

/* ---------- 4지선다 문제 생성 (§7.4) ---------- */
function meanOf(w, lang){
  if(w.live) return w.live.quizMean || w.live.mean;   // 학생 시트 단어는 이미 학생 언어
  return (lang==='fr' && w.mean_fr) ? w.mean_fr : w.mean;
}

function groupsOverlap(a, b){
  if(!a || !b) return false;
  for(var i=0;i<a.length;i++) if(b.indexOf(a[i])>=0) return true;
  return false;
}

function pickDistractors(word, pool, lang){
  function lenOk(cands, target){
    return cands.filter(function(w){
      return Math.abs(String(target).length - String(meanOf(w,lang)).length) <= 15;
    });
  }
  var target = meanOf(word, lang);
  var notSelf = pool.filter(function(w){
    return w.ko !== word.ko && meanOf(w,lang) !== target
      && !groupsOverlap(w.confusableGroups, word.confusableGroups);   // 금지 (§7.4)
  });
  var out = [], seenText = {};
  seenText[target] = true;
  // 표시 텍스트 중복 방지 — mean_fr이 겹치는 단어쌍(예: choisir, changer)이 있어
  // 같은 문제에 동일한 보기가 두 번 나올 수 있다
  function take(cands, n){
    var arr = shuffleA(lenOk(cands, target));
    for(var i=0;i<arr.length && out.length<n;i++){
      var t = meanOf(arr[i], lang);
      if(seenText[t]) continue;
      seenText[t] = true;
      out.push(arr[i]);
    }
  }
  // 1순위: 같은 pos + 같은 level + 다른 category
  take(notSelf.filter(function(w){
    return w.pos===word.pos && w.level===word.level && w.category!==word.category;
  }), 3);
  // 2순위: 같은 pos + 인접 level
  if(out.length < 3) take(notSelf.filter(function(w){
    return w.pos===word.pos && Math.abs((w.level||2)-(word.level||2))===1 && out.indexOf(w)<0;
  }), 3);
  // 최후: 같은 pos 아무 레벨 (시트 단어 등 — 길이 규칙만 유지)
  if(out.length < 3) take(notSelf.filter(function(w){
    return w.pos===word.pos && out.indexOf(w)<0;
  }), 3);
  return out;
}

function makeQuestion(word, direction, lang){
  var distractors = pickDistractors(word, SG.pool.concat(SG.sheetPool), lang);
  var opts, prompt, answer;
  if(direction === 'mean2ko'){
    prompt = meanOf(word, lang);
    answer = word.ko;
    opts = [word].concat(distractors).map(function(w){ return { text: w.ko, ko: w.ko, ok: w.ko===word.ko }; });
  } else {
    prompt = word.ko;
    answer = meanOf(word, lang);
    opts = [word].concat(distractors).map(function(w){ return { text: meanOf(w,lang), ko: w.ko, ok: w.ko===word.ko }; });
  }
  return { word: word, prompt: prompt, answer: answer, direction: direction, options: shuffleA(opts) };
}

/* =====================================================================
   2. SRS 연동 (§13.2) — 오답 100% / 정답은 게임 2회 = 퀴즈 1회
   ===================================================================== */

/* 버퍼 항목에 correctStreak 스냅샷을 같이 저장한다.
   왜: 기존 퀴즈가 이 단어를 건드리면(정답이든 오답이든) correctStreak이 변하므로,
   스냅샷 불일치 = 퀴즈 개입 → 버퍼 리셋(H7)을 app.js 수정 없이 구현할 수 있다. */
function bufferEntry(ko, w){
  var b = SG.save.buffer[ko];
  if(!b || typeof b !== 'object' || b.streak !== w.correctStreak){
    b = { n: 0, streak: w.correctStreak };
  }
  return b;
}

function srsCorrect(ko){
  addRecipe(ko);
  var w = SG.linked[ko] || (SG.sheetByKo[ko] && SG.sheetByKo[ko].live);
  if(!w) return;                      // 연동 대상 아님 → 게임 내부 기록만
  w.seen++; w.totalCorrect++;
  var b = bufferEntry(ko, w);
  b.n++;
  if(b.n >= 2){                       // 게임 정답 2회 = 퀴즈 정답 1회 (§13.2)
    b.n = 0;
    w.correctStreak++;
    // ⚠️ master 승급은 게임에서 절대 발생시키지 않는다 (퀴즈 전용)
    if(w.correctStreak >= KNOWN_STREAK && w.status !== 'master') w.status = 'known';
  }
  b.streak = w.correctStreak;
  SG.save.buffer[ko] = b;
  if(w.status === 'new') w.status = 'learning';
}

function srsWrong(ko){
  pushWrongPool(ko);
  var w = SG.linked[ko] || (SG.sheetByKo[ko] && SG.sheetByKo[ko].live);
  if(!w) return;
  w.seen++;
  w.correctStreak = 0;
  if(w.status === 'known') w.status = 'learning';   // 강등도 퀴즈와 동일 (§13.2)
  SG.save.buffer[ko] = { n: 0, streak: 0 };
}

function pushWrongPool(ko){
  var p = SG.save.wrongPool;
  var i = p.indexOf(ko);
  if(i >= 0) p.splice(i,1);
  p.push(ko);
  while(p.length > 30) p.shift();     // FIFO 최대 30 (§13.4)
}

function addRecipe(ko){
  var rb = SG.save.recipeBook;
  if(!rb[ko]){
    rb[ko] = { firstSeenAt: new Date().toISOString().slice(0,10), correctCount: 0, exampleUnlocked: false };
    if(SG.run) SG.run.newCards.push(ko);
  }
  rb[ko].correctCount++;
  if(rb[ko].correctCount >= 3) rb[ko].exampleUnlocked = true;   // F10
}

/* =====================================================================
   3. 저장 (§13.4) — localStorage 미러 + Firestore shopGame
   ===================================================================== */

function defaultSave(){
  return {
    stage: 'bunsik',
    buffer: {},
    recipeBook: {},
    wrongPool: [],
    employees: { cashier:false, hall:false, interpreter:false, kitchen:false, manager:false, promoter:false },
    affinity: { beast:0, human:0, alien:0 },
    served: 0,
    perfectServed: 0,
    gameWonEarned: 0,
    gameWonToday: 0,
    lastPlayDate: '',
    settings: { zenMode:false, reduceMotion:false, largeFont:false, skipTyping:false }
  };
}

function saveKey(){
  return 'shopgame_' + (typeof currentUserEmail!=='undefined' && currentUserEmail ? currentUserEmail : 'demo');
}

function loadLocalSave(){
  try{
    var raw = localStorage.getItem(saveKey());
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return null;
}

function mergeSave(base, data){
  if(!data) return base;
  for(var k in base){
    if(data[k] !== undefined){
      if(k==='employees'||k==='affinity'||k==='settings'){
        for(var k2 in base[k]) if(data[k] && data[k][k2]!==undefined) base[k][k2]=data[k][k2];
      } else base[k] = data[k];
    }
  }
  return base;
}

function persistShop(){
  // localStorage 미러는 항상 (오프라인/지연 대비)
  try{ localStorage.setItem(saveKey(), JSON.stringify(SG.save)); }catch(e){}
  // Firestore: progressLocked면 절대 쓰지 않는다 (절대 규칙 2)
  if(typeof currentUserEmail!=='undefined' && currentUserEmail
     && typeof progressLocked!=='undefined' && !progressLocked && window.fb){
    var ref = window.fb.doc(window.fb.db, 'students', currentUserEmail);
    window.fb.updateDoc(ref, { shopGame: SG.save, lastUpdated: window.fb.serverTimestamp() })
      .catch(function(e){ console.error('shopGame 저장 실패', e); });
  }
}

/* 손님 1명 완료 시점마다 저장 (A8): points+SRS는 기존 persistProgress()를 그대로 호출 */
function persistAll(){
  persistShop();
  if(typeof persistProgress === 'function') persistProgress();  // 내부에서 잠금·데모 자체 방어
}

/* =====================================================================
   4. 데이터 로드
   ===================================================================== */

function fetchJson(name){
  return fetch(DATA_BASE + name, {cache:'no-store'}).then(function(r){
    if(!r.ok) throw new Error(name+' HTTP '+r.status);
    return r.json();
  });
}

function loadData(){
  if(SG.data) return Promise.resolve(SG.data);
  return Promise.all([
    fetchJson('words-core-150.json'),
    fetchJson('menu-bunsik.json'),
    fetchJson('dialogue-templates-bunsik.json')
  ]).then(function(rs){
    SG.data = { words: rs[0].words, menu: rs[1], dial: rs[2] };
    setupPools();
    return SG.data;
  });
}

function setupPools(){
  SG.pool = SG.data.words.slice();
  SG.byKo = {};
  SG.pool.forEach(function(w){ SG.byKo[w.ko] = w; });
}

/* 학생 단어와 연동 — ko 텍스트로 매칭 (절대 규칙 1: 키는 단어 텍스트) */
function linkStudent(words){
  SG.linked = {}; SG.sheetPool = []; SG.sheetByKo = {};
  if(!words) return;
  words.forEach(function(w){
    if(!w.quizOk) return;             // quizOk 통과 단어만 (절대 규칙 3)
    if(SG.byKo[w.ko]){
      SG.linked[w.ko] = w;            // 내장 단어와 겹침 → SRS 연동
    } else {
      // 시트 전용 단어 — 출제 소스(단골/까다로운)로만 사용 (사용자 결정)
      var entry = { ko: w.quizKo || w.ko, mean: w.quizMean || w.mean,
                    pos: w.pos || '명사', category: w.category || '',
                    confusableGroups: [], live: w };
      SG.sheetPool.push(entry);
      SG.sheetByKo[entry.ko] = entry;
    }
  });
}

function loadImages(){
  ['bust','face'].forEach(function(key){
    var img = new Image();
    img.src = encodeURI(IMG_BASE + (key==='bust' ? 'bust_all_128x160.png' : 'faceset_all.png'));
    img.onload = function(){ SG.imgs[key] = img; SG.canvasDirty = true; drawPortrait(); };
    img.onerror = function(){ SG.imgs[key] = null; };
  });
}

/* =====================================================================
   5. CSS 주입 — index.html 수정을 script 태그 1줄로 유지하기 위함
   ===================================================================== */
function injectCss(){
  if(document.getElementById('sg-css')) return;
  var st = document.createElement('style');
  st.id = 'sg-css';
  st.textContent = [
  /* 레이아웃: HUD 10 / 캔버스 45 / 대화창 20 / 선택지 25 (§15.6) */
  '.sg-wrap{display:flex;flex-direction:column;height:calc(100dvh - 40px);max-height:860px;gap:8px;user-select:none;-webkit-user-select:none}',
  '.sg-hud{display:flex;align-items:center;gap:8px;flex:0 0 auto;flex-wrap:wrap}',
  '.sg-hud .sg-stat{background:var(--navy-3);border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:.78rem;font-weight:700;color:var(--gold);font-variant-numeric:tabular-nums;display:flex;align-items:center;gap:5px}',
  '.sg-hud .sg-stat small{color:var(--cream-dim);font-weight:600}',
  '.sg-hud .sg-tools{margin-left:auto;display:flex;gap:6px}',
  '.sg-hud .sg-tool{background:var(--navy-2);border:1px solid var(--line);border-radius:10px;color:var(--cream);padding:6px 9px;font-size:.85rem;cursor:pointer;font-family:inherit}',
  '.sg-hud .sg-tool:hover{border-color:var(--gold)}',
  '.sg-stage{position:relative;flex:1 1 42%;min-height:150px;display:flex;align-items:center;justify-content:center;background:#0D1120;border:1px solid var(--line);border-radius:16px;overflow:hidden}',
  '.sg-stage canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block}',
  '.sg-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .3s}',
  '.sg-fade.on{opacity:1;pointer-events:auto}',
  '.sg-reduce .sg-fade{transition:none}',
  /* 쯔꾸르 관습 1·2: 하단 고정, 높이 불변 3줄, 9-slice풍 이중 테두리 프레임 */
  '.sg-dialog{position:relative;flex:0 0 auto;min-height:96px;background:linear-gradient(180deg,#232A4C,#1B2140);border:3px solid #EAE2CC;outline:2px solid #2A3358;outline-offset:-7px;border-radius:10px;padding:12px 14px 12px 74px;box-shadow:0 10px 26px -14px rgba(0,0,0,.8);cursor:pointer}',
  '.sg-dialog.sg-large{font-size:1.15rem}',
  /* 관습 3: 이름표 — 좌상단에 겹친 작은 창 */
  '.sg-nametag{position:absolute;top:-13px;left:12px;background:#2A3358;border:2px solid #EAE2CC;border-radius:7px;padding:2px 12px;font-size:.72rem;font-weight:800;color:var(--gold);letter-spacing:.5px}',
  /* 관습 4: 초상화 창 */
  '.sg-portrait{position:absolute;left:12px;top:50%;transform:translateY(-50%);width:52px;height:52px;background:#141930;border:2px solid #EAE2CC;border-radius:8px;display:flex;align-items:center;justify-content:center;overflow:hidden}',
  '.sg-portrait canvas{width:48px;height:48px;image-rendering:pixelated}',
  '.sg-text{font-size:.95rem;line-height:1.55;min-height:63px;color:var(--cream);word-break:keep-all}',
  '.sg-large .sg-text{font-size:1.1rem}',
  '.sg-text b{color:var(--gold)}',
  '.sg-text .sg-tr{display:block;margin-top:4px;font-size:.78rem;color:var(--cream-dim)}',
  /* 관습 6: 진행 표시 ▼ */
  '.sg-adv{position:absolute;right:12px;bottom:6px;color:var(--gold);font-size:.8rem;opacity:0;animation:sgBlink 1s steps(1) infinite}',
  '.sg-adv.on{opacity:1}',
  '@keyframes sgBlink{0%,100%{opacity:1}50%{opacity:0}}',
  '.sg-reduce .sg-adv{animation:none;opacity:.9}',
  '.sg-choices{flex:0 0 auto;display:flex;flex-direction:column;gap:8px;min-height:170px}',
  '.sg-choice{min-height:48px;text-align:left;background:var(--navy-2);border:1px solid var(--line);border-radius:12px;color:var(--cream);padding:11px 14px 11px 30px;font-family:inherit;font-size:.92rem;cursor:pointer;position:relative;transition:border-color .15s;word-break:keep-all}',
  '.sg-large .sg-choice{font-size:1.05rem}',
  '.sg-choice:hover{border-color:var(--gold)}',
  '.sg-choice:before{content:"▶";position:absolute;left:10px;color:var(--gold);opacity:0;font-size:.7rem;top:50%;transform:translateY(-50%)}',
  '.sg-choice:hover:before{opacity:1}',
  '.sg-choice.good{border-color:var(--leaf-soft);background:rgba(79,190,108,.13)}',
  '.sg-choice.bad{border-color:var(--chili-soft);background:rgba(242,104,94,.13)}',
  '.sg-choice.reveal{border-color:var(--gold);background:rgba(232,176,75,.15)}',
  '.sg-choice:disabled{cursor:default}',
  '.sg-hintbar{display:flex;gap:8px;align-items:center;margin-top:2px}',
  '.sg-hintbtn{background:var(--navy-3);border:1px solid var(--gold);border-radius:10px;color:var(--gold);padding:8px 12px;font-size:.8rem;font-weight:700;cursor:pointer;font-family:inherit}',
  '.sg-hintnote{font-size:.75rem;color:var(--cream-dim)}',
  /* 제작 화면 */
  '.sg-craft{position:absolute;inset:0;background:linear-gradient(180deg,#1B2140,#141930);display:flex;flex-direction:column;padding:12px;gap:8px;transform:translateY(100%);transition:transform .35s}',
  '.sg-craft.on{transform:translateY(0)}',
  '.sg-reduce .sg-craft{transition:none}',
  '.sg-ing{display:flex;gap:6px;justify-content:center}',
  '.sg-ing .slot{width:44px;height:44px;border-radius:9px;border:2px dashed var(--line);display:flex;align-items:center;justify-content:center;font-size:.6rem;color:var(--cream-dim);text-align:center;padding:2px;word-break:keep-all}',
  '.sg-ing .slot.done{border:2px solid var(--leaf-soft);background:rgba(79,190,108,.15);color:var(--cream)}',
  '.sg-ing .slot.fail{border:2px solid var(--chili-soft);background:rgba(242,104,94,.12);color:var(--cream)}',
  '.sg-q{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:4px}',
  '.sg-q .dir{font-size:.75rem;color:var(--cream-dim)}',
  '.sg-q .prompt{font-size:1.35rem;font-weight:800;color:var(--cream)}',
  '.sg-large .sg-q .prompt{font-size:1.55rem}',
  '.sg-answer-flash{position:absolute;inset:0;background:rgba(13,17,32,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;z-index:5}',
  '.sg-answer-flash .a{font-size:1.3rem;font-weight:800;color:var(--leaf-soft)}',
  /* 결과/모달 */
  '.sg-result{position:absolute;inset:0;background:rgba(13,17,32,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;z-index:6;overflow:auto}',
  '.sg-result h3{color:var(--gold);font-size:1.1rem}',
  '.sg-result .row{display:flex;justify-content:space-between;width:100%;max-width:300px;font-size:.86rem;padding:3px 0;border-bottom:1px dashed var(--line)}',
  '.sg-result .attr{font-size:.82rem;width:100%;max-width:300px}',
  '.sg-result .big{font-size:1.7rem;font-weight:900;color:var(--gold);font-variant-numeric:tabular-nums}',
  '.sg-result .neg{color:var(--chili-soft)}',
  '.sg-perfect{color:var(--leaf-soft);font-weight:900;letter-spacing:2px}',
  '.sg-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px}',
  '.sg-modal .inner{background:var(--navy-2);border:2px solid #EAE2CC;border-radius:14px;max-width:420px;width:100%;max-height:80vh;overflow:auto;padding:18px}',
  '.sg-modal h3{color:var(--gold);margin-bottom:10px}',
  '.sg-emp{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line);font-size:.85rem}',
  '.sg-emp .nm{font-weight:800}',
  '.sg-emp .ef{color:var(--cream-dim);font-size:.76rem}',
  '.sg-emp button{margin-left:auto;background:var(--gold);border:none;border-radius:9px;padding:7px 11px;font-weight:800;cursor:pointer;font-family:inherit;color:var(--navy);white-space:nowrap}',
  '.sg-emp button:disabled{background:var(--navy-3);color:var(--cream-dim);cursor:default}',
  '.sg-card{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:7px;font-size:.83rem}',
  '.sg-card .ko{font-weight:800;font-size:1rem;color:var(--gold)}',
  '.sg-card .ex{margin-top:4px;color:var(--cream-dim);font-size:.78rem}',
  '.sg-toggle{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px dashed var(--line);cursor:pointer;font-size:.88rem}',
  '.sg-toggle input{width:18px;height:18px;accent-color:var(--gold)}',
  '.sg-aff{display:flex;gap:10px;font-size:.8rem;color:var(--cream-dim);margin:6px 0 2px}',
  '.sg-countup{font-variant-numeric:tabular-nums}'
  ].join('\n');
  document.head.appendChild(st);
}

/* =====================================================================
   6. 캔버스 렌더 — 배경 + 손님 + 감정 풍선. 대화 중 4fps (§15.1)
   ===================================================================== */

function setupCanvas(){
  var cv = SG.ui.canvas, box = SG.ui.stage;
  var scale = Math.max(1, Math.floor(Math.min(box.clientWidth / CANVAS_W, box.clientHeight / CANVAS_H)));
  cv.width = CANVAS_W; cv.height = CANVAS_H;
  cv.style.width = (CANVAS_W*scale)+'px';
  cv.style.height = (CANVAS_H*scale)+'px';
  var ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  SG.ctx = ctx;
  SG.canvasDirty = true;
}

function drawScene(){
  var ctx = SG.ctx;
  if(!ctx) return;
  // 배경 — 분식집 카운터 (Phase 1: 색 구획 플레이스홀더)
  ctx.fillStyle = '#2A2337'; ctx.fillRect(0,0,CANVAS_W,110);            // 뒷벽
  ctx.fillStyle = '#1E1B2E'; ctx.fillRect(0,0,CANVAS_W,18);             // 천장선
  ctx.fillStyle = '#3A3050'; ctx.fillRect(16,26,90,52);                 // 메뉴판
  ctx.fillStyle = '#E8B04B';
  for(var i=0;i<5;i++) ctx.fillRect(24, 34+i*9, 40+((i*17)%25), 3);     // 메뉴 글줄
  ctx.fillStyle = '#6A4A32'; ctx.fillRect(0,110,CANVAS_W,14);           // 카운터 상판
  ctx.fillStyle = '#54381F'; ctx.fillRect(0,124,CANVAS_W,68);           // 카운터 몸통
  ctx.fillStyle = '#4A3018';
  for(var x=8; x<CANVAS_W; x+=24) ctx.fillRect(x,132,12,52);            // 판재 느낌
  // 조리기구 실루엣
  ctx.fillStyle = '#C24034'; ctx.fillRect(196,92,44,18);                // 떡볶이 판
  ctx.fillStyle = '#E8B04B'; ctx.fillRect(200,96,8,4); ctx.fillRect(214,98,10,4);

  var c = SG.run && SG.run.customer;
  if(c){
    var col = FACE_COL[c.expression] || 0, row = RACE_ROW[c.race];
    if(SG.imgs.bust){
      // 상반신 128×160 — 카운터 뒤에 서 있는 구도
      ctx.drawImage(SG.imgs.bust, col*128, row*160, 128, 160, 64, -18, 128, 160);
    } else {
      // 이미지 로드 실패 시 색 사각형 플레이스홀더
      ctx.fillStyle = c.race==='beast' ? '#E07000' : c.race==='alien' ? '#50A060' : '#C0B8D8';
      ctx.fillRect(96, 20, 64, 90);
    }
  }
  // 감정 풍선 (관습 7): 튀어올랐다 사라짐 — 8프레임/0.6초
  if(SG.balloon){
    var t = SG.balloon.t;                       // 0..1
    var frame = Math.floor(t*8);
    var bounce = [0,-8,-13,-16,-16,-14,-13,-12][Math.min(7,frame)];
    var bx = 128, by = 4 + bounce + 14;
    ctx.fillStyle = '#F5EFE0';
    ctx.fillRect(bx-11, by-9, 22, 19);
    ctx.fillStyle = '#1E1B2E';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(SG.balloon.glyph, bx, by+1);
  }
}

function drawPortrait(){
  var c = SG.run && SG.run.customer;
  var cv = SG.ui && SG.ui.portrait;
  if(!cv || !c) return;
  var ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0,0,48,48);
  if(SG.imgs.face){
    var col = FACE_COL[c.expression] || 0, row = RACE_ROW[c.race];
    ctx.drawImage(SG.imgs.face, col*96, row*96, 96, 96, 0, 0, 48, 48);
  } else {
    ctx.fillStyle = c.race==='beast' ? '#E07000' : c.race==='alien' ? '#50A060' : '#C0B8D8';
    ctx.fillRect(6,6,36,36);
  }
}

function setExpression(expr){
  if(!SG.run || !SG.run.customer) return;
  SG.run.customer.expression = expr;
  SG.canvasDirty = true;
  drawPortrait();
}

function showBalloon(glyph){
  if(SG.save.settings.reduceMotion){ return; }
  SG.balloon = { glyph: glyph, t: 0 };
  SG.canvasDirty = true;
}

/* =====================================================================
   7. 메인 루프 — rAF 하나로 타이핑 + 캔버스 4fps + 풍선
   ===================================================================== */
function loop(ts){
  if(!SG.active) return;
  SG.raf = requestAnimationFrame(loop);
  var dt = SG.lastT ? (ts - SG.lastT) : 16;
  SG.lastT = ts;
  if(dt > 500) dt = 500;              // 탭 복귀 시 폭주 방지

  // 타이핑 연출 (관습 5) — setInterval 금지, 경과시간 누적 (§15.5)
  var ty = SG.typing;
  if(ty && !ty.done){
    ty.acc += dt;
    while(ty.acc >= TYPE_MS && ty.idx < ty.chars.length){ ty.acc -= TYPE_MS; ty.idx++; }
    renderTyping();
    if(ty.idx >= ty.chars.length) finishTyping();
  }

  // 감정 풍선 진행
  if(SG.balloon){
    SG.balloon.t += dt/600;
    if(SG.balloon.t >= 1) SG.balloon = null;
    SG.canvasDirty = true;
  }

  // 캔버스는 4fps로만 (배터리 — §15.1)
  SG.cAcc = (SG.cAcc||0) + dt;
  if(SG.canvasDirty && SG.cAcc >= 250){
    SG.cAcc = 0; SG.canvasDirty = !!SG.balloon;
    drawScene();
  }
}

/* ---------- 타이핑 엔진 ---------- */
function say(text, opts){
  opts = opts || {};
  return new Promise(function(resolve){
    var chars = Array.from(text.replace(/<[^>]*>/g,''));  // 완성 글자 단위 (§15.5)
    SG.typing = {
      raw: text, chars: chars, idx: 0, acc: 0, done: false,
      html: opts.html || null, tr: opts.tr || null,
      waitTap: opts.waitTap !== false,
      resolve: resolve
    };
    SG.ui.adv.classList.remove('on');
    if(SG.save.settings.skipTyping){ SG.typing.idx = chars.length; renderTyping(); finishTyping(); }
    else renderTyping();
  });
}

function renderTyping(){
  var ty = SG.typing;
  if(!ty) return;
  if(ty.idx >= ty.chars.length && ty.html){
    SG.ui.text.innerHTML = ty.html + (ty.tr ? '<span class="sg-tr">'+ty.tr+'</span>' : '');
  } else {
    SG.ui.text.textContent = ty.chars.slice(0, ty.idx).join('');
  }
}

function finishTyping(){
  var ty = SG.typing;
  if(!ty || ty.done) return;
  ty.done = true;
  renderTyping();
  if(ty.tr && !ty.html){
    SG.ui.text.innerHTML = escapeHtml(ty.raw) + '<span class="sg-tr">'+ty.tr+'</span>';
  }
  if(ty.waitTap){
    SG.ui.adv.classList.add('on');
  } else {
    var r = ty.resolve; SG.typing = null; r();
  }
}

function tapDialog(){
  var ty = SG.typing;
  if(!ty) return;
  if(!ty.done){ ty.idx = ty.chars.length; finishTyping(); return; }   // 탭 → 즉시 전체 표시
  SG.ui.adv.classList.remove('on');
  var r = ty.resolve; SG.typing = null; r();
}

function escapeHtml(s){
  return String(s).replace(/[&<>"]/g, function(m){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m];
  });
}

/* =====================================================================
   8. 화면 골격 / HUD
   ===================================================================== */

function buildScreen(){
  var lockedNote = (typeof progressLocked!=='undefined' && progressLocked)
    ? '<div class="save-warning">'+SG.L.saveOff+'</div>' : '';
  app.innerHTML = lockedNote +
    '<div class="sg-wrap'+(SG.save.settings.largeFont?' sg-large':'')+(SG.save.settings.reduceMotion?' sg-reduce':'')+'" id="sgWrap">' +
      '<div class="sg-hud">' +
        '<div class="sg-stat">💰 <span id="sgBank"></span></div>' +
        '<div class="sg-stat">👥 <span id="sgServed"></span> <small>'+SG.L.served+'</small></div>' +
        '<div class="sg-stat">♻️ <span id="sgRetry"></span> <small>'+SG.L.retry+'</small></div>' +
        '<div class="sg-tools">' +
          '<button class="sg-tool" id="sgRecipes" title="'+SG.L.recipes+'">📖</button>' +
          '<button class="sg-tool" id="sgShop" title="'+SG.L.shop+'">🛒</button>' +
          '<button class="sg-tool" id="sgSettings" title="'+SG.L.settings+'">⚙️</button>' +
          '<button class="sg-tool" id="sgExit" title="'+SG.L.exit+'">🚪</button>' +
        '</div>' +
      '</div>' +
      '<div class="sg-stage" id="sgStage">' +
        '<canvas id="sgCanvas"></canvas>' +
        '<div class="sg-craft" id="sgCraft"></div>' +
        '<div class="sg-result" id="sgResult" style="display:none"></div>' +
        '<div class="sg-fade" id="sgFade"></div>' +
      '</div>' +
      '<div class="sg-dialog" id="sgDialog">' +
        '<div class="sg-nametag" id="sgName"></div>' +
        '<div class="sg-portrait"><canvas id="sgPortrait" width="48" height="48"></canvas></div>' +
        '<div class="sg-text" id="sgText"></div>' +
        '<div class="sg-adv" id="sgAdv">▼</div>' +
      '</div>' +
      '<div class="sg-choices" id="sgChoices"></div>' +
    '</div>';
  SG.ui = {
    wrap: $('#sgWrap'), stage: $('#sgStage'), canvas: $('#sgCanvas'),
    craft: $('#sgCraft'), result: $('#sgResult'), fade: $('#sgFade'),
    dialog: $('#sgDialog'), name: $('#sgName'), portrait: $('#sgPortrait'),
    text: $('#sgText'), adv: $('#sgAdv'), choices: $('#sgChoices'),
    bank: $('#sgBank'), served: $('#sgServed'), retryEl: $('#sgRetry')
  };
  SG.ui.dialog.addEventListener('pointerdown', tapDialog);
  $('#sgExit').onclick = function(){ renderHome(); };
  $('#sgShop').onclick = openShop;
  $('#sgRecipes').onclick = openRecipes;
  $('#sgSettings').onclick = openSettings;
  setupCanvas();
  updateHud();
}

function updateHud(){
  if(!SG.ui) return;
  SG.ui.bank.textContent = wonFmt(bank);
  SG.ui.served.textContent = SG.save.served;
  var max = retryMax();
  var left = SG.run ? SG.run.retryLeft : max;
  SG.ui.retryEl.textContent = SG.save.settings.zenMode ? '∞' : (left+'/'+max);
}

function retryMax(){
  return SG.data.menu.retry.perCustomer + (SG.save.employees.manager ? 1 : 0);
}

function setChoices(list){
  var box = SG.ui.choices;
  box.innerHTML = '';
  list.forEach(function(ch){
    var b = document.createElement('button');
    b.className = 'sg-choice' + (ch.cls ? ' '+ch.cls : '');
    b.innerHTML = ch.html || escapeHtml(ch.text);
    b.onclick = function(){ ch.onpick(b); };
    box.appendChild(b);
  });
  return box;
}

function lockChoices(){
  SG.ui.choices.querySelectorAll('button').forEach(function(b){ b.disabled = true; });
}

function fade(on){
  return new Promise(function(res){
    if(SG.save.settings.reduceMotion){ SG.ui.fade.classList.toggle('on', on); res(); return; }
    SG.ui.fade.classList.toggle('on', on);
    setTimeout(res, 320);
  });
}

function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

/* =====================================================================
   9. 손님 세션 — 6단계 사이클 (§3)
   ===================================================================== */

function newRun(){
  var c = spawnCustomer();
  SG.run = {
    customer: c,
    retryLeft: retryMax(),
    retryUsed: 0,
    hintStep: 0,
    weights: [],            // 문항별 오답 가중치
    wrongWords: [],         // 이번 손님에게서 틀린 단어 (복습 미니게임용)
    tipEligible: false,
    orderMistakes: [],
    quiz: null,
    miniResult: 'none',
    newCards: [],
    greetDone: false
  };
  updateHud();
}

function nameOf(c){
  var kindTag = SG.L.kinds[c.kind.id];
  var base = c.race==='beast' ? SG.L.races.beast : c.race==='alien' ? SG.L.races.alien : SG.L.races.human;
  return (kindTag ? kindTag+' · ' : '') + base;
}

async function customerCycle(){
  if(!SG.active) return;
  newRun();
  var c = SG.run.customer;

  // ① 입장 — 페이드 인 (관습: 검은 화면 전환)
  await fade(true);
  SG.ui.name.textContent = nameOf(c);
  SG.ui.text.textContent = '';
  SG.ui.choices.innerHTML = '';
  setExpression('neutral');
  drawPortrait(); drawScene();
  await fade(false);
  if(!SG.active) return;
  showBalloon('!');
  if(c.kind.id === 'leech') showBalloon('💢');

  // ② 인사 (호감도만 — 찍기 방지 §6.2)
  await phaseGreet();
  if(!SG.active) return;

  // ③ 주문 (속성 벡터 §4)
  await phaseOrder();
  if(!SG.active) return;

  // ④ 제작 (단어 4지선다 5문제, 1번 = 주문 keyword §7.2)
  await phaseCraft();
  if(!SG.active) return;

  // ⑤ 결과 (복습 미니게임 포함) + ⑥ 퇴장
  await phaseResult();
  if(!SG.active) return;

  // 다음 손님 — 홍보 직원이 있으면 간격 단축
  await wait(SG.save.employees.promoter ? 150 : 550);
  customerCycle();
}

/* ---------- ② 인사 ---------- */
async function phaseGreet(){
  var c = SG.run.customer, g = c.greet;
  var hall = SG.save.employees.hall;
  var line = g.line, first = true, wrongCnt = 0;
  for(;;){
    // 번역은 2회 오답부터 노출 — 처음부터 보여주면 문장 이해 단계가 무의미해진다
    var trText = wrongCnt >= 2 && g.tr ? g.tr[SG.lang] : null;
    await say(line, { tr: trText, waitTap: false });
    if(!SG.active) return;
    var pickResult = await new Promise(function(res){
      var opts = shuffleA([{t:g.correct, ok:true}].concat(g.wrong.map(function(w){ return {t:w, ok:false}; })));
      setChoices(opts.map(function(o){
        return { text: o.t, onpick: function(btn){
          lockChoices();
          btn.classList.add(o.ok?'good':'bad');
          res(o.ok);
        }};
      }));
    });
    if(!SG.active) return;
    if(pickResult){
      SG.save.affinity[c.race] = (SG.save.affinity[c.race]||0) + 1;
      setExpression('happy'); showBalloon('♥');
      await wait(hall ? 250 : 550);
      SG.ui.choices.innerHTML = '';
      return;
    }
    // 오답: 호감도 -1(하한 0), 다른 표현으로 재시도 — 게임은 끊기지 않는다 (B4)
    SG.save.affinity[c.race] = Math.max(0, (SG.save.affinity[c.race]||0) - 1);
    wrongCnt++;
    setExpression('sad'); showBalloon('?');
    await wait(500);
    line = first ? g.retryLine : g.line;   // 재요청 → 원문을 번갈아 (더 쉬운 표현 먼저)
    first = !first;
  }
}

/* ---------- ③ 주문 ---------- */
async function phaseOrder(){
  var c = SG.run.customer, r = SG.run;
  var kw = c.tmpl.keyword;
  var inBook = !!SG.save.recipeBook[kw];       // F11: 레시피북 단어는 자동 굵게
  var attempt = 0;

  function lineHtml(bold){
    var txt = fillLine(attempt===0 ? c.tmpl.line : c.tmpl.retryLine, c);
    if(attempt>0 && rnd()<0.5) txt = fillLine(c.tmpl.line, c);
    var esc = escapeHtml(txt);
    if(bold){
      // 핵심 단어 굵게 — 불규칙 활용(맵다→매운 등)은 데이터의 keywordSurface로 지정
      var surface = c.tmpl.keywordSurface || kw.replace(/다$/,'');
      var re = new RegExp('('+surface.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[가-힣]*)');
      esc = esc.replace(re, '<b>$1</b>');
    }
    return { txt: txt, esc: esc };
  }

  for(;;){
    var bold = r.hintStep >= 1 || inBook;
    var lh = lineHtml(bold);
    setExpression(attempt===0 ? 'neutral' : 'sad');
    // 힌트 3단계 = 문장 전체 번역 + 핵심어 해설 (§8.3)
    var trText = r.hintStep >= 3
      ? fillTr(c.tmpl.tr, c, SG.lang) + ' — ' + (c.tmpl.keywordHint3[SG.lang] || c.tmpl.keywordHint3.en)
      : null;
    await say(lh.txt, { html: lh.esc, tr: trText, waitTap: false });
    if(!SG.active) return;

    var choices = buildOrderChoices(c);
    var res = await new Promise(function(resolve){
      var list = choices.map(function(ch){
        return { text: ch.text, onpick: function(btn){
          lockChoices();
          btn.classList.add(ch.ok?'good':'bad');
          resolve(ch);
        }};
      });
      setChoices(list);
      // 힌트 바 (§8.3) — 순차 강제, 판매가에서만 차감
      if(r.hintStep < 3){
        var bar = document.createElement('div');
        bar.className = 'sg-hintbar';
        var btn = document.createElement('button');
        btn.className = 'sg-hintbtn';
        var nextStep = r.hintStep + 1;
        var costTxt = nextStep===1 ? SG.L.balloonHintFree
                    : nextStep===2 ? (SG.save.employees.interpreter ? SG.L.balloonHintFree : '-10%')
                    : '-30%';
        btn.textContent = '💡 ' + SG.L.hint + ' ' + nextStep + '/3 (' + costTxt + ')';
        var note = document.createElement('span');
        note.className = 'sg-hintnote';
        if(r.hintStep >= 2) note.textContent = c.tmpl.keywordHint2;
        btn.onclick = function(){
          r.hintStep = nextStep;
          resolve({ hint: true });
        };
        bar.appendChild(btn); bar.appendChild(note);
        SG.ui.choices.appendChild(bar);
      } else {
        var note2 = document.createElement('div');
        note2.className = 'sg-hintnote';
        note2.textContent = c.tmpl.keywordHint2;
        SG.ui.choices.appendChild(note2);
      }
    });
    if(!SG.active) return;

    if(res.hint){ continue; }                    // 힌트 구매 → 같은 문장 다시 (굵게/번역 반영)
    if(res.ok){
      if(attempt === 0){ r.tipEligible = true; showBalloon('♪'); }   // 팁은 첫 시도 정답만
      setExpression('happy');
      await wait(450);
      SG.ui.choices.innerHTML = '';
      return;
    }
    // 오답 전용 대사 (§6.3) — 오답을 콘텐츠로
    r.tipEligible = false;
    r.orderMistakes.push(res.branch);            // §4.3 결과 화면 축 분리용
    var reactSrc = SG.data.dial.wrongReactions[res.branch] || SG.data.dial.wrongReactions.menuWrong;
    var react = fillLine(reactSrc[c.race], c);
    setExpression('sad'); showBalloon('?');
    await say(react, { waitTap: true });
    if(!SG.active) return;
    attempt++;
  }
}

/* ---------- ④ 제작 ---------- */
async function phaseCraft(){
  var c = SG.run.customer, r = SG.run;
  // "만들기" 버튼 한 번 — 서사 전환점
  await new Promise(function(res){
    SG.ui.text.textContent = '';
    setChoices([{ text: '🍳 ' + SG.L.craftBtn(c.menu.ko), onpick: function(){ res(); } }]);
  });
  if(!SG.active) return;
  SG.ui.choices.innerHTML = '';

  var words = pickQuizWords(c);
  r.quiz = { words: words, idx: 0 };
  var craftEl = SG.ui.craft;
  craftEl.innerHTML =
    '<div class="sg-ing" id="sgIng">' +
      c.menu.ingredients.map(function(ing){ return '<div class="slot">'+escapeHtml(ing)+'</div>'; }).join('') +
    '</div>' +
    '<div class="sg-q" id="sgQ"></div>';
  // 주방 보조: 진입 애니메이션 제거 (§11)
  if(SG.save.employees.kitchen || SG.save.settings.reduceMotion){
    craftEl.style.transition = 'none'; craftEl.classList.add('on');
    craftEl.offsetHeight; craftEl.style.transition = '';
  } else {
    craftEl.classList.add('on');
    await wait(380);
  }
  SG.ui.name.textContent = SG.L.craftTitle + ' — ' + c.menu.ko;

  for(var i=0;i<5;i++){
    if(!SG.active) return;
    r.quiz.idx = i;
    var w = words[i];
    var result = await askQuestion(w, c.raceInfo.quizDirection, false);
    if(!SG.active) return;
    var slot = SG.ui.craft.querySelectorAll('.slot')[i];
    if(result.finalOk) slot.classList.add('done'); else slot.classList.add('fail');
    r.weights.push(result.weight);
    // SRS 반영 (§13.2): 첫 시도 기준. 재도전 회복 정답은 버퍼를 올리지 않는다
    if(result.firstOk) srsCorrect(w.ko);
    else { srsWrong(w.ko); r.wrongWords.push(w); }
    updateHud();
  }
  craftEl.classList.remove('on');
  craftEl.innerHTML = '';
  SG.ui.choices.innerHTML = '';
}

/* 문제 1개 출제. isMini=복습 미니게임 (힌트 없음, 재도전 없음, SRS 미반영) */
function askQuestion(word, direction, isMini){
  return new Promise(async function(resolve){
    var r = SG.run;
    var q = makeQuestion(word, direction, SG.lang);
    var firstOk = null, weight = 0, finalOk = false;

    for(var attempt=0;;attempt++){
      if(!SG.active){ resolve({firstOk:false, weight:1, finalOk:false}); return; }
      var qEl = SG.ui.craft.querySelector('#sgQ');
      if(!qEl) { resolve({firstOk:false, weight:1, finalOk:false}); return; }
      qEl.innerHTML =
        '<div class="dir">'+(q.direction==='mean2ko'?SG.L.q_mean2ko:SG.L.q_ko2mean)+'</div>' +
        '<div class="prompt">'+escapeHtml(q.prompt)+'</div>';
      var picked = await new Promise(function(res2){
        setChoices(q.options.map(function(o){
          return { text: o.text, onpick: function(btn){
            lockChoices();
            btn.classList.add(o.ok?'good':'bad');
            res2(o);
          }};
        }));
      });
      if(!SG.active){ resolve({firstOk:false, weight:1, finalOk:false}); return; }

      if(attempt===0) firstOk = picked.ok;
      if(picked.ok){
        finalOk = true;
        if(attempt>0) weight = 0.5;              // 재도전 회복 → 0.5 (§8.2)
        showBalloon('♥');
        await wait(350);
        break;
      }
      // 오답 — 정답을 반드시 노출 (§6.1 필수 안전장치, 건너뛰기 경로 없음)
      showBalloon('💦');
      var revealBtns = SG.ui.choices.querySelectorAll('.sg-choice');
      q.options.forEach(function(o, oi){ if(o.ok) revealBtns[oi] && revealBtns[oi].classList.add('reveal'); });
      var flash = document.createElement('div');
      flash.className = 'sg-answer-flash';
      flash.innerHTML = '<div>'+SG.L.answerWas+'</div><div class="a">'+escapeHtml(q.answer)+'</div>';
      SG.ui.stage.appendChild(flash);
      await wait(ANSWER_SHOW_MS);
      flash.remove();
      if(!SG.active){ resolve({firstOk:false, weight:1, finalOk:false}); return; }

      var zen = SG.save.settings.zenMode;
      var canRetry = !isMini && (zen || r.retryLeft > 0);
      if(attempt===0 && canRetry){
        if(!zen){ r.retryLeft--; r.retryUsed++; }
        updateHud();
        q = makeQuestion(word, direction, SG.lang);   // 같은 단어, 보기 재구성
        continue;
      }
      weight = 1.0;
      break;
    }
    resolve({ firstOk: firstOk, weight: weight, finalOk: finalOk });
  });
}

/* ---------- ⑤ 결과 + 복습 미니게임 + ⑥ 퇴장 ---------- */
async function phaseResult(){
  var c = SG.run.customer, r = SG.run;
  var tier = computeTier(r.weights);
  SG.ui.choices.innerHTML = '';        // 제작 단계 잔여 선택지 정리

  // 복습 미니게임 (§8.4) — 벌이 아니라 만회 기회. Zen에서도 유지(J2)
  if(tier >= 3 && r.wrongWords.length){
    var go = await new Promise(function(res){
      SG.ui.name.textContent = SG.L.reviewTitle;
      var qEl = SG.ui.craft;
      qEl.classList.add('on');
      qEl.innerHTML = '<div class="sg-q"><div class="prompt" style="font-size:1rem">'+SG.L.reviewAsk+'</div></div>';
      setChoices([
        { text: '💪 ' + SG.L.reviewGo, onpick: function(){ SG.ui.choices.innerHTML=''; res(true); } },
        { text: SG.L.reviewSkip, onpick: function(){ SG.ui.choices.innerHTML=''; res(false); } }
      ]);
    });
    if(!SG.active) return;
    if(go){
      SG.ui.craft.innerHTML = '<div class="sg-ing" id="sgIng">' +
        r.wrongWords.map(function(w){ return '<div class="slot">?</div>'; }).join('') + '</div>' +
        '<div class="sg-q" id="sgQ"></div>';
      var allOk = true;
      for(var i=0;i<r.wrongWords.length;i++){
        // 보기 순서 변경, 힌트 없음. 결과는 SRS에 반영하지 않는다 (§8.4)
        var res2 = await askQuestion(r.wrongWords[i], c.raceInfo.quizDirection, true);
        if(!SG.active) return;
        var slot = SG.ui.craft.querySelectorAll('.slot')[i];
        slot.classList.add(res2.finalOk ? 'done' : 'fail');
        if(!res2.finalOk){ allOk = false; }
      }
      r.miniResult = allOk ? 'success' : 'fail';
      SG.ui.text.textContent = allOk ? SG.L.reviewOk : SG.L.reviewFail;
      await wait(700);
    } else {
      r.miniResult = 'skip';
    }
    SG.ui.craft.classList.remove('on');
    SG.ui.craft.innerHTML = '';
    SG.ui.choices.innerHTML = '';
  }

  // 정산 (§8)
  var s = settleCustomer({
    price: c.menu.price, qty: c.order.qty,
    weights: r.weights, hintStep: r.hintStep, retryUsed: r.retryUsed,
    miniResult: r.miniResult,
    tipEligible: r.tipEligible,
    tipBase: SG.data.menu.tips.orderUnderstoodBase,
    raceTipMult: c.raceInfo.tipMult, kindPayMult: c.kind.payMult,
    hasInterpreter: SG.save.employees.interpreter,
    zen: SG.save.settings.zenMode,
    coef: SG.data.menu.settlementCoefficient.value,
    payoutTable: SG.data.menu.payoutTable
  });

  // 결과 화면 — 속성별 ✅❌ 명시 (§4.3 불투명성 방지)
  var attrRows = attrBreakdown(c, r);
  var payoutLabel = SG.data.menu.payoutTable.filter(function(p){ return p.wrongTier===s.tier; })[0].label;
  var resEl = SG.ui.result;
  resEl.style.display = 'flex';
  resEl.innerHTML =
    '<h3>'+SG.L.resultTitle+' — '+escapeHtml(c.menu.ko)+' ×'+c.order.qty+'</h3>' +
    '<div class="attr">'+attrRows+'</div>' +
    '<div class="row"><span>'+SG.L.taste+'</span><b>'+escapeHtml(payoutLabel)+' ('+Math.round(s.finalRate*100)+'%)</b></div>' +
    (s.hintPen>0 ? '<div class="row"><span>'+SG.L.hintCost+'</span><b>-'+Math.round(s.hintPen*100)+'%p</b></div>' : '') +
    (s.tip>0 ? '<div class="row"><span>'+SG.L.tip+'</span><b>+'+wonFmt(s.tip)+(s.perfect?' <span class="sg-perfect">×2</span>':'')+'</b></div>' : '') +
    (s.perfect ? '<div class="sg-perfect">✨ '+SG.L.perfect+' ✨</div>' : '') +
    '<div class="big sg-countup'+(s.total<0?' neg':'')+'" id="sgPayout">₩0</div>' +
    '<button class="btn" id="sgNext" style="max-width:240px">'+SG.L.next+'</button>';

  // 카운트업 연출 (0.5초)
  await countUp($('#sgPayout'), s.total, SG.save.settings.reduceMotion ? 0 : 500);

  // 반영 — 잔고 하한 0은 updateBank가 보장. 게임 화면엔 자체 HUD가 있으므로 직접 갱신
  bank = Math.max(0, bank + s.total);
  SG.save.served++;
  if(s.perfect) SG.save.perfectServed++;
  SG.save.gameWonEarned += s.totalRaw;
  var today = new Date().toISOString().slice(0,10);
  if(SG.save.lastPlayDate !== today){ SG.save.gameWonToday = 0; SG.save.lastPlayDate = today; }
  SG.save.gameWonToday += s.totalRaw;
  updateHud();

  // ⑥ 퇴장 — 기분별 대사 + 호감도
  var fwPool = SG.data.dial.farewell[s.mood];
  var fwLine = fwPool.variants ? pick(fwPool.variants) : fwPool.line;
  var aff = fwPool.affinity || 0;
  SG.save.affinity[c.race] = Math.max(0, (SG.save.affinity[c.race]||0) + aff);

  persistAll();   // 손님 1명 완료 시점마다 저장 (A8)

  await new Promise(function(res){
    var btn = $('#sgNext');
    btn.onclick = res;
    // 계산원: 정산 확인 클릭 자동 (§11)
    if(SG.save.employees.cashier) setTimeout(res, 900);
  });
  if(!SG.active) return;
  resEl.style.display = 'none';
  resEl.innerHTML = '';   // 숨은 버튼이 DOM에 남지 않게 비운다

  setExpression(s.mood==='delighted'||s.mood==='satisfied' ? 'happy' : s.mood==='neutral' ? 'neutral' : 'sad');
  if(s.mood==='delighted') showBalloon('♥');
  if(s.mood==='angry') showBalloon('💢');
  var hall = SG.save.employees.hall;
  if(hall){
    SG.ui.text.textContent = fwLine;   // 홀 직원: 퇴장 대사 자동 스킵
    await wait(400);
  } else {
    await say(fwLine, { waitTap: true });
  }
  if(!SG.active) return;
  await fade(true);
}

function attrBreakdown(c, r){
  // 속성별 ✅/🔁 명시 (§4.3) — 주문은 정답까지 반복되므로 최종은 전부 맞음.
  // 오답을 거친 속성은 🔁 + "~로 들으셨어요"를 붙여 무엇이 헷갈렸는지 알려준다 (R1-11)
  var o = c.order, rows = [];
  function mark(branch){ return r.orderMistakes.indexOf(branch)>=0 ? '🔁' : '✅'; }
  rows.push(mark('menuWrong')+' '+SG.L.menuL+' ('+escapeHtml(c.menu.ko)+')');
  if(c.tmpl.attrs.indexOf('qty')>=0) rows.push(mark('qtyWrong')+' '+SG.L.qtyL+' ('+o.qty+c.menu.attributes.portionUnit+')');
  if(o.takeout!==null) rows.push(mark('modifierWrong')+' '+SG.L.modeL+' ('+MODE_WORD.owner[o.takeout?'t':'f']+')');
  if(o.spicy) rows.push(mark('modifierWrong')+' '+SG.L.spicyL+' ('+SPICY_WORD.owner[o.spicy]+')');
  var out = rows.join(' &nbsp; ');
  if(r.orderMistakes.length) out += '<div style="color:var(--cream-dim);margin-top:3px">🔁 = '+SG.L.heardAs+'</div>';
  return out;
}

function countUp(el, target, dur){
  return new Promise(function(res){
    if(!dur){ el.textContent = wonFmt(target); res(); return; }
    var t0 = performance.now();
    (function step(t){
      var p = Math.min(1, (t-t0)/dur);
      el.textContent = wonFmt(Math.round(target*p));
      if(p<1) requestAnimationFrame(step); else res();
    })(t0);
  });
}

/* =====================================================================
   10. 모달 — 상점 / 레시피북 / 설정
   ===================================================================== */

function modal(html){
  var m = document.createElement('div');
  m.className = 'sg-modal';
  m.innerHTML = '<div class="inner">'+html+'</div>';
  m.addEventListener('pointerdown', function(e){ if(e.target===m) m.remove(); });
  document.body.appendChild(m);
  return m;
}

function openShop(){
  var emps = SG.data.menu.employees;
  var rows = emps.map(function(e){
    var owned = SG.save.employees[e.id];
    return '<div class="sg-emp"><div><div class="nm">'+escapeHtml(e.ko)+'</div>' +
      '<div class="ef">'+escapeHtml(e.effect)+'</div></div>' +
      '<button data-emp="'+e.id+'" '+(owned||bank<e.price?'disabled':'')+'>' +
      (owned ? SG.L.owned : wonFmt(e.price)) + '</button></div>';
  }).join('');
  var aff = SG.save.affinity;
  var m = modal('<h3>🛒 '+SG.L.shop+'</h3>' +
    '<div class="sg-aff">'+SG.L.affinity+' — 🐻 '+(aff.beast||0)+' · 🧑 '+(aff.human||0)+' · 👽 '+(aff.alien||0)+
    ' <small>('+SG.L.unlockAt+')</small></div>' + rows);
  m.querySelectorAll('[data-emp]').forEach(function(b){
    b.onclick = function(){
      var e = emps.filter(function(x){ return x.id===b.dataset.emp; })[0];
      if(SG.save.employees[e.id] || bank < e.price) return;
      bank = Math.max(0, bank - e.price);       // 1회 구매 영구 (§11)
      SG.save.employees[e.id] = true;
      updateHud(); persistAll();
      m.remove(); openShop();
    };
  });
}

function openRecipes(){
  var rb = SG.save.recipeBook;
  var kos = Object.keys(rb);
  var total = SG.pool.length;
  var cards = kos.slice().reverse().map(function(ko){
    var w = SG.byKo[ko] || SG.sheetByKo[ko];
    if(!w) return '';
    var live = SG.linked[ko] || (w.live);
    var ex = live && live.example;
    var exHtml = rb[ko].exampleUnlocked
      ? (ex ? '<div class="ex">'+escapeHtml(ex)+(live.exampleMean?'<br>'+escapeHtml(live.exampleMean):'')+'</div>'
            : '<div class="ex">'+escapeHtml(w.category||'')+' · '+escapeHtml(w.topik||'')+'</div>')
      : '<div class="ex">🔒 '+SG.L.exampleLocked+'</div>';
    return '<div class="sg-card"><span class="ko">'+escapeHtml(ko)+'</span>' +
      (w.pron?' <small>'+escapeHtml(w.pron)+'</small>':'') +
      ' — '+escapeHtml(meanOf(w, SG.lang))+' <small>('+escapeHtml(w.pos||'')+')</small>' +
      ' <small style="float:right">✔'+rb[ko].correctCount+'</small>' + exHtml + '</div>';
  }).join('');
  modal('<h3>📖 '+SG.L.recipes+' ('+kos.length+'/'+total+')</h3>' +
    (kos.length ? cards : '<p style="font-size:.85rem;color:var(--cream-dim)">'+SG.L.emptyRecipes+'</p>'));
}

function openSettings(){
  var s = SG.save.settings;
  function row(key, label){
    return '<label class="sg-toggle"><input type="checkbox" data-set="'+key+'" '+(s[key]?'checked':'')+'>'+label+'</label>';
  }
  var m = modal('<h3>⚙️ '+SG.L.settings+'</h3>' +
    row('zenMode','🧘 '+SG.L.zen) +
    row('skipTyping','⏩ '+SG.L.skipTyping) +
    row('reduceMotion','🎞️ '+SG.L.reduceMotion) +
    row('largeFont','🔍 '+SG.L.largeFont));
  m.querySelectorAll('[data-set]').forEach(function(inp){
    inp.onchange = function(){
      s[inp.dataset.set] = inp.checked;
      SG.ui.wrap.classList.toggle('sg-large', s.largeFont);
      SG.ui.wrap.classList.toggle('sg-reduce', s.reduceMotion);
      updateHud(); persistShop();
    };
  });
}

/* =====================================================================
   11. 시작 / 종료 (전역 진입점)
   ===================================================================== */

if(typeof window !== 'undefined'){

window.startShopGame = function(words){
  injectCss();
  SG.lang = (typeof student!=='undefined' && student && student.lang==='en') ? 'en' : 'fr';
  SG.L = GL[SG.lang];
  botnav.classList.add('hidden');
  app.innerHTML = '<div class="login"><p style="margin-top:40px">🍢 …</p></div>';

  loadData().then(function(){
    linkStudent(words);
    // 저장 복원: Firestore 우선, 없으면 localStorage (오프라인 미러)
    var base = defaultSave();
    var local = loadLocalSave();
    function begin(saved){
      SG.save = mergeSave(base, saved || local);
      SG.active = true;
      loadImages();
      buildScreen();
      SG.lastT = 0;
      SG.raf = requestAnimationFrame(loop);
      customerCycle();
    }
    if(typeof currentUserEmail!=='undefined' && currentUserEmail && window.fb){
      var ref = window.fb.doc(window.fb.db, 'students', currentUserEmail);
      window.fb.getDoc(ref).then(function(snap){
        begin(snap.exists() ? snap.data().shopGame : null);
      }).catch(function(){ begin(null); });
    } else begin(null);
  }).catch(function(e){
    console.error('떡볶이 게임 데이터 로딩 실패', e);
    app.innerHTML = '<div class="login"><p>⚠️ '+escapeHtml(String(e))+'</p>' +
      '<button class="btn secondary" style="max-width:200px;margin-top:16px" onclick="renderHome()">←</button></div>';
  });
};

window.stopShopGame = function(){
  if(!SG.active && !SG.raf) return;
  SG.active = false;
  if(SG.raf) cancelAnimationFrame(SG.raf);
  SG.raf = 0;
  SG.typing = null; SG.run = null; SG.balloon = null;
  document.querySelectorAll('.sg-modal').forEach(function(m){ m.remove(); });
};

}

/* 탭 비활성 시 rAF는 브라우저가 자동 정지 — 복귀 시 dt 상한(500ms)으로 폭주 방지 */

/* ---------- Node 테스트용 내보내기 (브라우저에서는 무시됨) ---------- */
if(typeof module !== 'undefined' && module.exports){
  module.exports = {
    SG: SG,
    computeTier: computeTier,
    hintPenalty: hintPenalty,
    settleCustomer: settleCustomer,
    spawnCustomer: spawnCustomer,
    fillLine: fillLine,
    buildOrderChoices: buildOrderChoices,
    pickQuizWords: pickQuizWords,
    pickDistractors: pickDistractors,
    makeQuestion: makeQuestion,
    srsCorrect: srsCorrect,
    srsWrong: srsWrong,
    defaultSave: defaultSave,
    isExposed: isExposed,
    _init: function(data, save, linked){
      SG.data = data; setupPools();
      SG.save = save || defaultSave();
      SG.linked = linked || {};
      SG.sheetPool = []; SG.sheetByKo = {};
      SG.run = { newCards: [] };
    }
  };
}

})();
