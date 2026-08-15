# Vocab Bank — 프로젝트 컨텍스트

Claude Code는 이 저장소에서 작업할 때 아래 내용을 항상 지킨다.

## 프로젝트
프랑스어/영어권 학생을 위한 한국어 단어 학습 웹앱. Firebase/Firestore 기반 바닐라 JS SPA.

```
index.html          SPA 셸 + 하단 네비 (home/words/learned/known/help)
app.js              전체 로직 약 2000줄, 단일 파일
firebase-init.js    window.fb 에 Firebase SDK 노출
firestore.rules.txt 본인 이메일 문서만 read/write
images/             피드백 일러스트 PNG
game/               신규 미니게임 설계 문서 + 데이터  ← 현재 작업 대상
```

## Firestore 스키마
```
students/{email}
  points        : number
  srsProgress   : { [한국어단어]: { correctStreak, totalCorrect, seen, status } }
  customWords   : [...]
  lastUpdated   : serverTimestamp
```
status: `new` → `learning` → `known`(연속3) → `master`(연속6)
상수: `REWARD=100` `PENALTY=50` `KNOWN_STREAK=3`

## 절대 규칙 — 위반하면 학생 데이터가 손상된다

1. **`srsProgress`의 키는 단어 텍스트다.** ID로 바꾸지 마라.
2. **`progressLocked === true`면 Firestore에 절대 쓰지 마라.** 로딩 실패 시 덮어쓰기 방지 장치다.
3. **`srsProgress`에 새 필드를 추가하지 마라.** `persistProgress()`가 매번 4개 필드로 통째로 새로 만들어
   덮어쓰기 때문에, 추가한 필드는 다음 퀴즈 정답 한 번에 사라진다.
   게임 전용 데이터는 `shopGame` 최상위 객체에 둔다.
4. **`attachQuizFields()`의 `quizOk` 필터를 통과한 단어만 출제한다.** (`type=sentence`, `pos=문법` 제외)
5. **기존 기차 게임(`renderGame`, `rg*` 함수군)은 건드리지 마라.**
6. **오답 선택지에 문법적으로 틀린 한국어를 절대 쓰지 마라.** 학습자가 그걸 정답으로 기억한다.
   오답은 전부 "문법은 완벽한데 상황에 안 맞는 대답"이어야 한다.
7. **오답 시 정답을 반드시 노출한 뒤 넘어가라.** 건너뛰는 경로를 만들지 마라.

## 현재 작업 — 분식집 접객 RPG (game/)

착수 전 반드시 `game/GAME_SPEC_FINAL.md` 전체를 읽는다.

| 문서 | 역할 |
|---|---|
| `game/GAME_SPEC_FINAL.md` | 마스터 스펙. 충돌 시 이 문서가 우선 |
| `game/CLAUDE_CODE_PROMPT.md` | 착수 프롬프트 |
| `game/DECISIONS_CHECKLIST.md` | 확정된 결정 사항 |
| `game/RESEARCH_REFERENCES.md` | 각 설계 판단의 근거 |
| `game/data/*.json` | 단어·메뉴·대화 템플릿 (검증 완료, 임의 수정 금지) |

신규 코드는 `shopgame.js` 단일 파일에 작성한다.
`app.js`는 `renderHome()`에 버튼 1개 추가와 `stopShopGame()` 호출만 수정한다.

## 검증
데이터나 밸런스를 건드렸으면 **반드시** 아래를 실행하고 결과를 보고한다.
```bash
python3 game/verify.py
```
12개 항목이 전부 통과해야 한다. 하나라도 실패하면 커밋하지 말고 보고한다.

## 스타일
- 주석은 한국어로. "무엇을"이 아니라 "왜"를 쓴다
- 기존 코드 스타일(2칸 들여쓰기, 세미콜론, `const`/`let`)을 따른다
- 불확실하면 추측하지 말고 질문한다. 특히 `app.js` 구조를 바꿔야 할 것 같으면 바꾸기 전에 먼저 묻는다
