# 레퍼런스 조사 보고서 — 접객형 상점 게임 8종 + 학습게임 연구

조사일: 2026-08-15 | 목적: 우리 설계에 이식할 검증된 장치 추출 및 설계 결함 발견

---

## 요약 — 조사로 뒤집힌 것 3가지

조사 전 우리 설계에는 세 개의 큰 구멍이 있었다. 전부 이미 다른 게임이 풀어둔 문제였다.

| # | 우리 설계의 문제 | 조사로 찾은 해법 | 출처 |
|---|---|---|---|
| 1 | **대화 노드 300개를 손으로 써야 함** (§10 최대 리스크) | 주문을 "속성 조합"으로 표현하면 노드 수가 조합적으로 폭발하지 않는다 | VA-11 HALL-A |
| 2 | **오답이 그냥 손해다** (재미 없음) | 오답도 고유한 대사 분기를 갖는다. 틀린 주문이 오히려 좋은 반응을 낳는 손님도 있다 | VA-11 HALL-A |
| 3 | **틀린 단어가 방치된다** (v1에 있던 VIP 손님이 v2에서 사라짐) | 계속 틀리는 항목(leech)을 잡는 장치가 SRS의 최대 약점. 별도 회수 경로 필수 | WaniKani |

그리고 **하나는 학술 연구가 우리 제1원칙을 정면으로 지지**했다 (§9 참조).

---

## 1. VA-11 HALL-A (Sukeban Games, 2016) — 가장 가까운 레퍼런스

**구조**: 사이버펑크 바텐더. 플레이어는 대사를 고르지 않는다. **술을 어떻게 섞느냐가 대사 선택을 대신한다.**

### 1.1 핵심 발견 — 속성 매칭 (Property Matching)
개발자 Fernando Damas의 표현: *"본질적으로 믹싱 시스템은 아주 단순합니다. 선택지가 몇 개인지 모르는 대화 선택 메뉴예요."*

각 음료는 속성 묶음을 갖는다: 이름 / ID / 맛(달다·쓰다·시다·맵다·톡쏘다) / 종류(girly·manly·classic·classy·promo) / 알코올 여부 / 큰 잔 여부 / 가격.

손님이 "달고 알코올 있는 것"을 주문하면, 게임은 **정확한 음료 ID를 비교하지 않고 속성을 검사**한다:

```
if (flavor == "sweet") {
  if (alcoholic) { /* 정답 반응 */ }
  else           { /* 달지만 논알콜 반응 */ }
} else {
  if (alcoholic) { /* 알콜인데 안 단 반응 */ }
  else           { /* 둘 다 아닌 반응 */ }
}
```

**우리에게 주는 의미**: 대화 노드를 손님×메뉴×수량 조합마다 하나씩 쓰면 폭발한다.
대신 **주문을 속성 벡터로 표현**하면(`{menu, qty, takeout, spicy}`) 응답 분기는 속성별로 몇 개만 쓰면 된다.
§10에서 "노드 300개를 사람이 써야 한다"고 적었던 게 최대 리스크였는데, 이 구조를 쓰면 **핵심 문장은 메뉴당 3~5개, 반응은 속성별 4개**로 줄어든다.

### 1.2 핵심 발견 — 오답도 콘텐츠다
*"Ingram은 첫날 나오는 재수 없는 손님인데, 맞는 술을 주든 안 주든 늘 같은 얘기를 하고 떠납니다 — 단 단 술을 주면 다릅니다. 모든 단 술마다 다른 반응이 나옵니다."*

즉 **"틀린 답"이 그 손님의 마음을 여는 유일한 길**인 경우가 있다.
또한 각 응답은 플래그로 저장되어 이후 분기에 쓰인다 (`dorothy1 = "right" | "sweet" | "alcohol" | "else"`).

**우리에게 주는 의미**: 우리 설계에서 오답은 "팁 없음 + 재시도"뿐이다. 순수 손실이라 재미가 없다.
오답에도 고유 대사를 주고, 특정 오답은 오히려 호감도를 올리는 **"츤데레 손님"**을 넣을 수 있다.

### 1.3 주의점 — 불투명성
평론가 지적: 시스템이 어떻게 작동하는지 명시적으로 설명되지 않아, 게임이 실제보다 덜 인터랙티브해 보인다.
**우리에게**: 학습 앱이므로 불투명성은 독이다. 속성 매칭을 쓰되 **결과 화면에서 "무엇이 맞고 무엇이 틀렸는지" 명시**해야 한다.

---

## 2. Papers, Please (Lucas Pope, 2013) — 규칙 누적과 손님 생성기

### 2.1 핵심 발견 — 부분 지정 + 나머지 랜덤 생성
*"각 입국자에 대해 원하는 만큼만 정보를 지정할 수 있는 시스템을 만들었습니다. 지정하지 않은 것은 현재 게임 규칙에 따라 랜덤 데이터로 채워집니다."*

그래서 스크립트 손님과 랜덤 손님을 자연스럽게 섞을 수 있고, 스크립트 손님도 재플레이 때 얼굴·이름이 바뀐다.

**우리에게 주는 의미**: 우리 손님 생성기를 정확히 이 구조로 만들어야 한다.
```
customer = { race: "alien", menu: "sundae" }   // 지정한 것만
→ 나머지(초상화, 표정, 수량, 포장 여부, 퀴즈 단어)는 현재 스테이지 규칙에 따라 자동 생성
```
이러면 대화 노드 하나가 여러 손님에게 재사용되고, 같은 노드도 매번 다르게 느껴진다.

### 2.2 핵심 발견 — 규칙 누적(rule accretion)
매일 아침 회보로 새 규칙이 추가되어 검문 조건이 점점 엄격해진다. 난이도가 서서히 올라가되 손을 잡아주지는 않는다.

**우리에게**: 지금 우리 설계는 난이도 축이 "손님 종족" 하나뿐이다. 정적이다.
**영업일 개념 + 아침 공지로 규칙을 하나씩 추가**하면 축이 하나 더 생긴다.
예) 3일차 "이제 손님이 수량을 말합니다" / 7일차 "포장 여부를 확인하세요" / 12일차 "매운맛 조절 요청이 들어옵니다"

### 2.3 핵심 발견 — 페이싱의 함정
*"아침에 누가 말을 걸어오는 날에는 새 규칙을 회보로 도입하지 않으려고 무척 애썼습니다. 테스트해보니 말 걸 사람이 있으면 회보가 사실상 무시되고, 그게 의도치 않은 혼란을 만들더군요."*

**우리에게**: 신규 규칙 안내와 신규 손님 등장을 **같은 세션에 겹치지 마라.** 하나는 반드시 무시된다.

---

## 3. Good Pizza, Great Pizza (TapBlaze, 2014) — 되묻기의 비용

### 3.1 핵심 발견 — 되묻기가 공짜가 아니다
*"손님에게 되물으면 만족도 미터가 조금 내려갑니다."* 그리고 시간을 끌거나, 재료를 틀리거나, 토핑을 고르게 안 뿌리면 손님이 화나고 하루 끝 정산에서 돈이 깎인다. 기분 좋은 손님은 팁을 준다.

**우리에게**: 우리 힌트 시스템(판매가에서 차감)과 **정확히 같은 철학이다.** 상업적으로 검증된 구조라는 뜻이다.
다만 이 게임은 되묻기 비용을 **만족도**로 받고 우리는 **금액**으로 받는다. 우리 쪽이 더 직관적이다.

### 3.2 핵심 발견 — 주문이 수수께끼
*"괴짜 손님들의 주문은 종종 수수께끼라, 매 상호작용이 작은 퍼즐이 됩니다."*

**우리에게**: 우리 외계인 손님이 정확히 이것이다. 이 게임의 최대 호평 포인트가 여기라는 건,
**외계인 손님을 후반 보너스가 아니라 초반부터 섞어야 한다**는 뜻이다. 다만 초반 외계인은 쉬운 수수께끼로.

---

## 4. Recettear: An Item Shop's Tale (EasyGameStation, 2007) — 정밀도 보상

### 4.1 핵심 발견 — Pin Price와 근접 보너스
각 거래에는 손님이 기대하는 **Pin 가격**이 있다.
- Pin 가격의 **0.5% 이내**로 부르면 Pin Bonus (+30 MXP)
- **5% 이내**면 Near Pin (+15 MXP)

손님마다 price factor(협상 없이 받아들이는 상한 %)와 randomness factor(변동폭)를 갖는다.
Rep Level이 오르면 손님 예산이 최대치의 10%씩 늘고, 더 희귀한 물건을 가져온다.

**우리에게 주는 의미 두 가지**:
1. **정밀도 티어링**. 우리 정산표는 오답 개수로만 끊긴다(100/80/60/0/-20). 여기에 "속도" 같은 2차 축을 더하면 숙련자에게 천장이 생긴다. 단, 시간 압박 없음 원칙에 걸리므로 **"힌트 0회 달성"** 같은 비시간 축으로 대체할 것.
2. **호감도 → 예산 증가**가 검증된 구조다. 우리 종족 호감도 → 팁 배수와 같다.

### 4.2 스테이지 5(시장)를 위한 아이디어
Recettear의 흥정은 그 자체로 숫자·수량·비교 표현 학습에 완벽하다.
`3,000원이요 → 좀 비싼데요 → 2,500원에 드릴게요` 같은 대화가 곧 어휘 연습이 된다.
**시장 스테이지의 핵심 메커닉으로 예약해둘 것.**

---

## 5. Strange Horticulture (Bad Viking, 2022) — 실패 처리의 모범 사례

### 5.1 핵심 발견 — 정답이 참고서를 확장한다
플레이어는 불완전한 『이상한 식물도감』을 갖고 시작한다. 손님에게 맞는 식물을 주면 **도감의 새 페이지가 열리고**, 그러면 다음 식물을 식별할 능력이 커진다.

**우리에게**: 우리 설계에 **없던 장치**다. 이게 학습 앱에 가장 강력하다.
정답을 맞히면 **가게 레시피북 / 단어장 페이지가 채워지고**, 그 페이지가 이후 힌트의 재료가 된다.
"공부가 곧 도구가 된다"는 감각은 원 보상보다 훨씬 오래간다.

### 5.2 핵심 발견 — Rising Dread: 게임오버를 다른 과제로 치환
- 데모 초기에는 dread가 차면 **즉시 게임오버**였다. 플레이어 항의로 변경됐다.
- 현재: 하루 3회 오답 → 게임오버 대신 **접시 조각 맞추기 퍼즐**을 풀면 dread가 0으로 리셋되고 원래 지점으로 복귀
- 3회 미만이면 다음 날 아침에 자동 리셋

**우리에게**: 우리의 4~5오답 손실(-20%)이 정확히 초기 데모의 게임오버와 같은 위치에 있다.
**돈을 빼앗는 대신 "복습 미니게임을 풀면 손실 면제"**로 바꾸면:
- 학습적으로: 가장 못 외운 순간에 복습이 강제된다 (최적의 타이밍)
- 심리적으로: 벌이 아니라 만회 기회가 된다
- 그리고 이건 상용 게임에서 실제로 **항의를 받고 고친** 부분이다

---

## 6. Coffee Talk (Toge Productions, 2020) — 조합과 절차적 생성

### 6.1 핵심 발견
- 재료 **최대 3개** 조합, **넣는 순서가 결과에 영향**
- 손님은 정보를 충분히 주지 않는다 → 모호한 힌트에서 음료를 연역
- 신작에서는 **음료의 이름·비주얼·스탯을 자동 생성**하게 만들었고, 이것이 분기 메커니즘의 핵심이 됐다
- 라떼 아트는 **무엇을 그리든 게임에 영향이 없다** — 순수 창작 도구

**우리에게 주는 의미 두 가지**:
1. 절차적 생성으로 분기 비용을 줄이는 건 VA-11 HALL-A와 같은 결론이다. 두 게임이 독립적으로 같은 답에 도달했다는 건 신뢰도가 높다는 뜻.
2. **게임에 영향을 주지 않는 자기표현 요소**가 애착을 만든다. 우리의 "인테리어"가 그 역할인데, 지금은 원 싱크대(인플레 방지)로만 취급하고 있다. **가게 꾸미기를 학습 성과의 전시장**으로 재정의하면 가치가 커진다.

---

## 7. Cook, Serve, Delicious! (Vertigo Gaming, 2012~) — Zen 모드의 교훈

개발자 David Galindo는 "요리 게임계의 다크소울"을 표방했고 난이도를 마케팅 포인트로 삼았다.
2편 출시가 불안정하자 커뮤니티 요구로 **Zen 모드**(손님 이탈 없음, 러시아워 없음)를 넣었다.

### 7.1 실제 데이터
- 캠페인 플레이어의 **14%가 Zen Shift를 선택**했다
- 장애가 있는 게이머들에게서 감사 메일이 왔다. 개발자: *"특정 관객만 겨냥해서 만들면서, 잘못이라곤 없는 한 무리의 사람들을 통째로 배제하고 있었다는 걸 전혀 몰랐습니다."*
- 스트로브 효과 완화, 벌레·설치류 이미지 숨기기(공포증), 큰 글꼴, 번쩍이는 UI 끄기 등이 패치로 추가됨
- 최종 평: *"타협한 것은 없고 얻은 것만 있었다(Nothing was compromised and everything was gained)."*

**우리에게**: 우리는 학습 앱이다. 난이도를 자랑할 이유가 전혀 없다.
**손실 구간(-20%)을 끄는 모드**를 옵션으로 넣어야 한다. 난이도를 정체성으로 삼은 게임조차 결국 넣었다.
그리고 이건 접근성 문제이기도 하다 — 큰 글꼴, 애니메이션 끄기, 타이핑 연출 끄기.

---

## 8. Duolingo — 통화 희소성과 손실 회피

### 8.1 경제 설계
Streak Freeze 200젬 / Heart Refill 650젬 / League Repair 2,000젬.
*"통화는 쓰는 데 희생이 필요할 때만 흥미롭다. 젬이 흔했다면 어떤 구매도 의미 없었을 것이다."*

스트릭은 손실 회피(loss aversion)에 기댄다 — 사람은 손실을 같은 크기 이득의 약 2배로 느낀다.
*"500일 스트릭을 잃는 건 500점을 잃는 게 아니라 정체성의 일부를 잃는 느낌이다."*

**우리에게**: 이것이 §7.4(원 지갑 통합)에서 우려한 지점의 이론적 근거다.
게임에서 원이 쏟아지면 기존 상점의 모든 구매가 무의미해진다. **통화 희소성이 곧 상점의 존재 이유다.**

### 8.2 비판점도 함께
Heart 시스템은 학습을 막는 pay-gate라는 비판을 받는다. 틀리면 하트가 줄고, 하트가 없으면 **학습을 못 한다.**
**우리 설계는 이 실수를 이미 피했다** — 잔고 0이어도 계속 플레이 가능. 이 원칙을 절대 깨지 말 것.

---

## 9. 학술 연구 — 우리 제1원칙의 검증과 새 위험 하나

### 9.1 우리 제1원칙을 지지하는 증거
Roediger & Marsh 등의 연구: **4지선다는 오답 선택지에 대한 정보까지 인출하게 만들고, 그 결과 오답 선택지를 나중에 "정답"으로 오기억하는 일이 생긴다** (negative suggestion effect).

→ 우리의 "오답 선택지에 비문(非文)을 쓰지 않는다" 원칙은 **직관이 아니라 실험으로 뒷받침된다.**
틀린 한국어를 보기로 쓰면 학습자가 그걸 정답으로 기억할 실질적 위험이 있다.

### 9.2 반대편 증거 — 잘 만든 4지선다는 오히려 좋다
Little, Bjork, Bjork & Angello (2012): **경쟁력 있는 오답**을 가진 4지선다는 단순 재인이 아니라 생산적 인출 과정을 유발하고, 심지어 시험에 나오지 않은 관련 정보의 회상까지 돕는다. 통념과 반대되는 결과다.

조건이 있다: **피드백이 필수다.** 정답 확인 없이 넘어가면 오답이 각인된다.
→ 우리 설계의 "오답 시 정답을 0.8초 노출"은 필수 안전장치다. 옵션이 아니다.

### 9.3 새로 발견한 위험 — 우리 게임에는 진짜 인출이 없다
연구: **장기 재인(recognition)은 회상(recall)보다 항상 점수가 높다.** 그리고 **회상은 사전 재인 시험에서 큰 이득을 보지만, 순서를 뒤집으면 효과가 거의 없다.**

우리 게임은 전부 4지선다다. 외계인 손님의 `뜻→한국어`도 여전히 재인이다.
즉 **우리 게임은 "재인 단계"까지만 커버하고, 그 다음 단계인 인출을 기존 퀴즈에 떠넘기고 있다.**

연구가 알려주는 좋은 소식: **순서가 맞다.** 재인 먼저, 인출 나중이 최적이다.
그러니 게임은 재인 훈련기로 명확히 포지셔닝하고, **게임에서 잘하는 단어를 기존 퀴즈로 넘기는 파이프라인**을 만들어야 한다.
지금 SRS 반영 설계(게임 정답 2회 = 퀴즈 1회, master 승급은 퀴즈 전용)가 우연히 이 구조와 일치한다. **의도적으로 이렇게 설명해야 한다.**

### 9.4 게이미피케이션의 함정
- **과잉정당화 효과(over-justification)**: 원래 하던 일에 보상을 붙이면 내적 동기가 외적 동기로 바뀐다. 이미 공부에 동기가 있는 학습자에게는 오히려 해가 될 수 있다.
- 짧은 세션 + 불규칙한 학습 → 금방 잊는다
- *"게이미피케이션 앱의 매력이 만족감이다 보니, 연습 문제가 별로 도전적이지 않게 만들어지는 경우가 많다"*

**우리에게**: 원 보상이 학습 자체의 흥미를 대체하지 않게 해야 한다.
§5.1(정답이 도감을 연다)이 이 문제의 해법이다 — **보상이 통화가 아니라 능력이면 과잉정당화가 약해진다.**

---

## 10. WaniKani — leech 문제

- SRS 9단계: Apprentice → Guru → Master → Enlightened → Burned. 처음부터 Burned까지 기본 5개월 24일
- Enlightened → Burned는 120일 간격 (4개월 이상 기억하면 장기기억이라는 이론)
- 비판 1: **고정 간격 테이블이라 개인에게 적응하지 않는다.** 목표 정답률조차 공개하지 않는다
- 비판 2: **leech(계속 틀리는 항목) 탐지 기능이 내장돼 있지 않다.** 서드파티 스크립트로만 가능

**우리에게**: 두 번째가 결정적이다.
v1 설계에는 **"VIP 손님 = 이전에 틀린 단어를 2.5배로 사감"**이 있었는데, v2로 오면서 사라졌다.
이건 leech 회수 장치였고, 상용 SRS의 최대 약점을 정면으로 푸는 기능이었다. **반드시 되살려야 한다.**

---

## 11. 추출한 장치 — 우선순위별

### 즉시 반영 (Phase 1~2)
| 장치 | 출처 | 왜 |
|---|---|---|
| **속성 기반 주문 매칭** | VA-11 HALL-A, Coffee Talk | 콘텐츠 물량 문제를 구조적으로 해결 |
| **부분 지정 + 랜덤 생성 손님 팩토리** | Papers, Please | 노드 재사용, 반복감 제거 |
| **오답 전용 대사 분기** | VA-11 HALL-A | 오답이 손실이 아니라 콘텐츠가 됨 |
| **손실 대신 복습 미니게임** | Strange Horticulture | 벌 → 만회 기회. 실제로 항의받고 고쳐진 설계 |
| **정답이 레시피북/단어장을 연다** | Strange Horticulture | 보상이 통화가 아니라 능력 → 과잉정당화 회피 |
| **Zen 모드 (손실 구간 off)** | Cook Serve Delicious | 14%가 실제로 쓴다. 접근성 문제이기도 함 |
| **leech 손님 (틀린 단어 회수)** | WaniKani 비판 | SRS 최대 약점. v1에 있었는데 v2에서 유실됨 |

### 다음 단계 (Phase 3~5)
| 장치 | 출처 | 왜 |
|---|---|---|
| **영업일 + 아침 공지로 규칙 누적** | Papers, Please | 난이도 축이 종족 하나뿐인 문제 해결 |
| **가격 흥정 = 숫자·비교 표현 학습** | Recettear | 시장 스테이지의 핵심 메커닉 |
| **꾸미기를 학습 성과 전시장으로** | Coffee Talk 라떼아트 | 비기능적 자기표현이 애착을 만듦 |
| **정밀도 티어 (힌트 0회 보너스)** | Recettear Pin Bonus | 숙련자 천장. 시간 압박 없이 구현 |

### 명시적으로 거부 — 가져오지 않을 것
| 장치 | 출처 | 거부 이유 |
|---|---|---|
| 하트/생명 시스템 | Duolingo | 학습을 막는 pay-gate. 우리 원칙(게임오버 없음) 위반 |
| 시간 압박 / 러시아워 | CSD, Good Pizza | 사용자 요구사항 정면 위반 ("내 페이스대로") |
| 불투명한 시스템 | VA-11 HALL-A | 학습 앱에서 불투명성은 독. 결과를 명시해야 함 |
| 리그/순위 경쟁 | Duolingo | 학생 1:1 앱이라 모집단이 없음. 경쟁은 내적 동기를 해침 |
| 스트릭 리셋 압박 | Duolingo | 손실 회피는 강력하지만 죄책감 기반. 학습 앱에 부적절 |

---

## 출처

- [A breakdown of the drink choice mechanic in Sukeban games' VA-11 HALL-A — Game Developer](https://www.gamedeveloper.com/design/a-breakdown-of-the-drink-choice-mechanic-in-sukeban-games-i-va-11-hall-a-i-)
- [VA-11 Hall-A and the Gamification of Labor — ACM Studio (UCLA)](https://studio.uclaacm.com/articles/VA-11-Hall-A)
- [Designing the bleak genius of Papers, Please — Game Developer](https://www.gamedeveloper.com/design/designing-the-bleak-genius-of-i-papers-please-i-)
- [Glory to Arstotzka: Morality, Rationality, and the Iron Cage of Bureaucracy in Papers, Please — Game Studies](https://gamestudies.org/1701/articles/morrissette)
- [Good Pizza, Great Pizza — Wikipedia](https://en.wikipedia.org/wiki/Good_Pizza,_Great_Pizza)
- [Cozy Game Review: Good Pizza, Great Pizza — Cozyshiro](https://www.cozyshiro.com/post/cozy-game-review-good-pizza-great-pizza)
- [Pricing Mechanics — Recettear Wiki](https://recettear.fandom.com/wiki/Pricing_Mechanics)
- [Haggling — Recettear Wiki](https://recettear.fandom.com/wiki/Haggling)
- [Strange Horticulture: How We Accidentally Made a Detective Game About Plants — Xbox Wire](https://news.xbox.com/en-us/2023/08/04/strange-horticulture-a-detective-game-about-plants/)
- [Rising Dread — Strange Horticulture Wiki](https://strange-horticulture.fandom.com/wiki/Rising_Dread)
- [Coffee Talk Devlog #4: Brewing the Gameplay Mechanics and Latte Art Feature — Steam News](https://store.steampowered.com/news/app/914800/view/5317018637400598645)
- [How I Made Cook, Serve, Delicious! Difficult But Accessible — GameMaker](https://gamemaker.io/en/blog/csd-difficult-games-for-everyone)
- [Deep Dive: Evolving UI and difficulty levels in Cook Serve Forever — Game Developer](https://www.gamedeveloper.com/design/deep-dive-cook-serve-forever-and-difficulty-levels)
- [The Psychology of Gamification: A Deep Dive Into Duolingo — Ludaxis](https://www.ludaxis.io/blog/gamification-in-apps-duolingo-case-study-2026)
- [Duolingo — Streak System Detailed Breakdown & Design](https://medium.com/@salamprem49/duolingo-streak-system-detailed-breakdown-design-flow-886f591c953f)
- [WaniKani's SRS Stages — WaniKani Knowledge](https://knowledge.wanikani.com/wanikani/srs-stages/)
- [How WaniKani SRS works (and why 4h, 8h, 23h, 47h) — Wanilog](https://wanilog.com/guides/wanikani-srs-explained)
- [Multiple-Choice Tests Exonerated, at Least of Some Charges — Little, E. Bjork, R. Bjork & Angello (2012), UCLA Bjork Lab](https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/07/Little_EBjork_RBjork_Angello_2012.pdf)
- [The memorial consequences of multiple-choice testing — Marsh, Roediger, Bjork & Bjork (2007)](https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/07/Marsh_Roediger_BjorkBjork2007PBR.pdf)
- [The role of retrieval in answering multiple-choice questions — PubMed](https://pubmed.ncbi.nlm.nih.gov/30113206/)
- [When Gamification Spoils Your Learning: A Qualitative Case Study of Gamification Misuse in a Language-Learning App — ACM L@S](https://dl.acm.org/doi/abs/10.1145/3491140.3528274)
- [Gamification in mobile-assisted language learning: a systematic review of Duolingo literature — Computer Assisted Language Learning](https://www.tandfonline.com/doi/full/10.1080/09588221.2021.1933540)
