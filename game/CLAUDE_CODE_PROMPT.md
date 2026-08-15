# Claude Code 인계 프롬프트 v3

> 아래 코드블록을 **통째로 복사해서 Claude Code에 붙여넣으면** 됩니다.
> `GAME_SPEC_FINAL.md`와 `data/` 폴더가 같은 저장소에 있어야 합니다.

## 붙여넣기 전 체크
- [ ] `DECISIONS_CHECKLIST.md`의 **★9개**에 답했는가 (나머지는 기본값 진행 가능)
- [ ] 기본값과 다르게 정한 항목이 있으면 아래 프롬프트에 반영했는가
- [ ] `game/data/` 4개 JSON이 저장소에 있는가
- [ ] Claude Code가 `app.js`를 읽을 수 있는 위치에서 실행하는가

---

```
# 작업: Vocab Bank 앱에 "떡볶이 게임" 미니게임 추가 (Phase 1)
# 게임 탭 이름은 "떡볶이 게임"(fr/en: Jeu de Tteokbokki / Tteokbokki Game)

## 먼저 할 일
game/GAME_SPEC_FINAL.md 전체를 읽어라. 아래는 그 요약이며, 충돌하면 스펙 문서가 우선이다.

## 프로젝트 컨텍스트
기존 코드베이스는 Firebase/Firestore 기반 바닐라 JS SPA다.
신규 프로젝트가 아니라 기존 앱 홈 화면에 메뉴 버튼 하나를 추가하는 작업이다.

  index.html          SPA 셸 + 하단 네비 (home/words/learned/known/help)
  app.js              전체 로직 약 2000줄, 단일 파일
  firebase-init.js    window.fb 에 Firebase SDK 노출
  images/             피드백 일러스트 PNG

Firestore (students/{email}):
  points        : number
  srsProgress   : { [한국어단어]: { correctStreak, totalCorrect, seen, status } }
  customWords   : [...]

status: new → learning → known(연속3) → master(연속6)
퀴즈 상수: REWARD=100, PENALTY=50, KNOWN_STREAK=3

## 절대 규칙 (위반 시 기존 학생 데이터 손상)
1. srsProgress의 키는 단어 텍스트다. ID로 바꾸지 마라.
2. progressLocked === true 이면 Firestore에 절대 쓰지 마라.
3. attachQuizFields()의 quizOk 필터를 통과한 단어만 출제하라.
4. 기존 기차 게임(renderGame, rg* 함수군)은 건드리지 마라. 별도로 공존한다.
5. 새 코드는 shopgame.js 신규 파일. app.js에는 진입 버튼과 stopShopGame() 호출만 추가.
6. ⚠️ srsProgress에 새 필드를 추가하지 마라. persistProgress()가 srsProgress를 매번
   통째로 새로 만들어 덮어쓰기 때문에, 넣어둔 필드는 다음 퀴즈 정답 한 번에 사라진다.
   게임 전용 데이터는 전부 shopGame 최상위 객체에 둘 것.
   구체적으로 게임 정답 버퍼는 shopGame.buffer[단어] 에 저장한다 (Phase 4에서 사용).

## 진입점
renderHome() 안의 `<div class="section-title">${L.sectionPlay}</div>` 아래에
기존 .menu-btn과 같은 형식으로 버튼 1개를 추가하고 startShopGame(student.words)를 호출한다.
renderHome() 첫머리에서 stopGame()을 부르는 것처럼 stopShopGame()도 부르게 한다.

## 이 게임이 무엇인가
경영 시뮬이 아니라 대화형 접객 RPG다. 플레이어는 분식집 카운터 뒤에 고정,
손님이 한 명씩 와서 대화를 건다. 이동·드래그·타이머·게임오버가 전부 없다.

손님 1명 = 1세션, 6단계:
  ① 입장  손님 팩토리가 손님 생성 → 도트 초상화 + 하단 대화창
  ② 인사  손님 대사 → 선택지 3개 → 정답이면 호감도 +1
  ③ 주문  손님이 문장으로 주문 → 선택지 3개 → 정답이면 팁
          못 알아들으면 힌트 1~3단계 (판매가에서 차감, 현금 차감 아님)
  ④ 제작  "떡볶이 만들기" → 재료 5칸 = 단어 4지선다 5문제
          오답 시 재도전권 (손님당 2회)
  ⑤ 결과  맛 % 판정 → tier3 이상이면 복습 미니게임 → 정산
  ⑥ 퇴장  호감도 반영 → 다음 손님

## 반드시 지켜야 할 핵심 구조 3가지

### (1) 주문 = 속성 벡터
손님×메뉴×수량 조합마다 대화 노드를 쓰면 물량이 폭발한다.
주문을 { menu, qty, takeout, spicy } 벡터로 표현하고,
선택지 3개는 아래 4개 분기에서 뽑아 런타임에 조합하라.

  allCorrect     전부 맞음
  menuWrong      메뉴를 잘못 들음
  qtyWrong       수량이 틀림
  modifierWrong  포장/매운맛이 틀림

문장 템플릿은 data/dialogue-templates-bunsik.json에 이미 있다.
{qty} {unit} {menu} {mode} 같은 플레이스홀더를 손님 팩토리가 채운다.

결과 화면에서는 속성별로 무엇이 맞고 틀렸는지 반드시 명시하라:
  ✅ 메뉴(떡볶이)  ✅ 수량(2인분)  ❌ 포장 → 매장으로 들으셨어요

### (2) 제작 퀴즈 1번 문항 = 주문 문장의 핵심 단어 (강제)
orderTemplate의 keyword 필드가 그 단어다. 힌트 1단계에서 굵게 표시하는 단어와 동일하다.
2~5번은 levelMix[1..4]에 따라 출제 우선순위대로 뽑는다.
이게 있어야 대화 단계와 퀴즈 단계가 하나의 학습 사건이 된다.

### (3) 손님 kind가 출제 단어 소스를 결정한다
  normal  (60%) → 아직 한 번도 안 나온 단어 우선 (seen == 0)
  regular (25%) → SRS due 단어,      지불 ×1.3, 종족 호감도 10에 해금
  leech   (15%) → 최근 오답 단어,    지불 ×2.0, 오답 3개 이상 쌓이면 해금

## 손님 팩토리
부분 지정 + 나머지 자동 생성 구조로 만들어라.
  spawnCustomer({ race:"alien", menu:"sundae" })
  → kind, 초상화, 표정, qty, takeout, spicy, 인사 노드, 주문 문장,
    제작 퀴즈 5문제를 현재 규칙에 따라 자동으로 채운다
지정하지 않은 항목만 랜덤으로 채우는 것이 핵심이다.

## 정산 로직 (정확히 이대로)
wrongWeight 합계:
  첫 시도 오답 → 재도전으로 회복 → 0.5
  재도전까지 실패하거나 재도전권 소진 → 1.0
wrongTier = Math.floor(합계)

wrongTier → 지급률:  0→1.0  1→0.8  2→0.6  3→0.0  4이상→-0.2

복습 미니게임: wrongTier >= 3 이면 발동
  내용: 이번 손님에게서 틀린 단어만 재출제 (보기 순서 변경, 힌트 없음)
  성공: tier3 → 0.6 으로 상향 / tier4이상 → 0.0 으로 상향(손실 면제)
  실패 또는 스킵: 원래 값 유지
  이 미니게임 결과는 SRS에 반영하지 않는다 (직전에 정답을 봤으므로)

힌트 차감: 1단계 0, 2단계 -0.1, 3단계 -0.3 (누적, 순차 강제)
최종지급률 = 정산표값 >= 0 ? Math.max(0, 정산표값 - 힌트차감) : 정산표값

완벽 접객 보너스: wrongTier==0 && 힌트<=1단계 && 재도전 0회 → 팁 ×2

획득원 = Math.round((메뉴가격 × 수량 × 최종지급률 + 팁) × 0.25)
         ※ 0.25는 정산 계수. 없으면 기존 퀴즈 경제의 5배가 되어 상점이 무너진다
잔고 하한 0.

## 오답 보기 생성 규칙
1순위: 같은 pos + 같은 level + 다른 category
2순위: 같은 pos + 인접 level
금지:  confusableGroups 배열이 하나라도 겹치는 단어 (words JSON에 이미 있음)
길이:  보기 간 문자 길이 편차 15 이내
출제 방향: 짐승·사람 = ko→mean / 외계인 = mean→ko

## 오답 시 정답 노출 (필수 안전장치)
4지선다는 오답 선택지를 나중에 정답으로 오기억하게 만들 수 있다는 연구가 있다.
오답이 나오면 반드시 정답을 0.8초 이상 노출한 뒤 다음으로 넘어가라.
정답 확인을 건너뛰는 경로를 만들지 마라.

## Phase 1 범위
포함: 대화 UI, 손님 팩토리, 속성 기반 주문, 6단계 사이클, 내장 175단어,
      메뉴 5종, 제작 퀴즈 5문제(1번 슬롯 연동), 재도전권, 정산표,
      복습 미니게임, 힌트 3단계, localStorage 저장
제외: Firestore 연동, 직원/자동화, 호감도 누적, 단골, 레시피북, Zen 모드, 사운드

## 데이터 파일 (준비 완료, 그대로 로드)
  game/data/words-core-150.json            175개 (core 150 + 분식집 접객 어휘 25), 검증 완료
  game/data/menu-bunsik.json               메뉴5종·정산표·힌트·종족·손님종류·직원·시뮬결과
  game/data/dialogue-templates-bunsik.json  v3 속성 기반 템플릿 (이걸 쓸 것)
  game/data/dialogue-bunsik-sample.json     v2 구식 노드 나열. 참고용, 사용 금지

## 렌더링 (하이브리드)
- <canvas> 2D 1장: 손님 초상화 + 배경만. 내부 해상도 256×192, 정수 배율 확대
  ctx.imageSmoothingEnabled = false, CSS image-rendering: pixelated
  대화 중에는 4fps로만 갱신, 탭 비활성 시 rAF 정지
- DOM: 대화창, 선택지 버튼, HUD, 힌트 패널 (한글 줄바꿈·기존 CSS 재사용)
- pointerdown 단일 핸들러, 선택지 버튼 최소 높이 48px
- 스프라이트가 아직 없으므로 Phase 1은 색 사각형 + 텍스트 플레이스홀더로 대체
  (필요 에셋 목록은 game/ASSET_MANIFEST.md 참조. Phase 1은 에셋 0장으로 완성 가능)

## 쯔꾸르(RPG Maker) 스타일 UI — 반드시 구현할 7가지
1. 하단 고정 대화창 (대사가 짧아도 창 높이가 변하지 않는다)
2. 9-slice 프레임 (CSS border-image로 구현. 에셋 없으면 CSS border로 임시 대체)
3. 이름표 — 대화창 좌상단에 겹친 작은 창
4. 초상화 창 — 대화창 왼쪽 48x48, 표정이 대사에 따라 바뀜
5. 타이핑 연출 — 글자당 30ms. 탭하면 즉시 전체 표시
   setInterval 쓰지 말고 rAF 경과시간 누적으로 구현할 것 (탭 비활성 시 멈춤 방지)
   한글은 Array.from(text)로 완성 글자 단위 출력
6. 진행 표시 ▼ — 출력 완료 시 우하단에서 0.5초 주기 깜빡임
7. 감정 풍선 — 머리 위에서 튀어오름 (!, ?, 하트, 화남, 땀, 음표, 말줄임)

전환: 손님 교체 시 검은 화면 페이드 아웃 0.3초 → 인 0.3초
      정산 시 숫자 0부터 카운트업 0.5초

레이아웃 (모바일 세로): 상단 HUD 10% / 캔버스 45% / 대화창 20% / 선택지 25%

## 완료 판정 — 기술 5개
1. 손님 10명 연속 접객 중 프레임 드랍 없음
2. 정산 금액이 위 로직과 100% 일치 (오답0~5 × 힌트0~3 × 재도전0~2 전 조합)
3. confusableGroups가 겹치는 보기가 절대 등장하지 않음
4. 잔고가 음수가 되는 경로 없음
5. 새로고침 후 localStorage에서 상태 복원

## 완료 판정 — 학습 5개
6. 손님 70명 접객 시 175단어 전부가 최소 1회 출제된다 (미노출 우선 규칙 동작)
   ※ 이론 하한 43명. 40명에서는 96.5%에 그치므로 70명 기준을 쓸 것
7. 제작 퀴즈 1번 문항이 항상 주문 문장의 keyword와 일치한다
8. 오답 단어가 wrongPool에 들어가고 이후 손님에게 재출제된다
9. 레벨별 출제 비율이 37% / 40% / 23%에 수렴한다 (±3%p)
10. 오답 시 정답이 반드시 노출된다 (건너뛰기 경로 없음)

## 작업 순서
1. GAME_SPEC_FINAL.md 전체 읽기
2. app.js에서 renderHome / setNav / stopGame 구조 파악해 진입점 확정
3. shopgame.js 스켈레톤 (상태 머신 6단계)
4. 순수 함수부터: 데이터 로더 / 손님 팩토리 / 문제 생성기 / 정산 계산기
   → 각각 단위 테스트를 먼저 통과시킬 것 (특히 정산 계산기는 전수 테스트)
5. UI 붙이기
6. 완료 판정 10개를 실제로 돌려서 결과 보고

불확실한 부분은 추측하지 말고 질문하라.
특히 기존 app.js의 구조를 바꿔야 할 것 같으면 바꾸기 전에 먼저 물어라.
```
