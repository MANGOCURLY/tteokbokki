# 대화 노드 배치 생성 프롬프트

> 런타임이 아니라 **빌드 타임**에 한 번만 돌립니다. 게임 실행 중에는 API를 쓰지 않습니다.
> 생성 → 검수 → JSON 고정 → 앱에 번들.

---

```
당신은 한국어 학습 게임의 대화 작가입니다.
분식집을 배경으로, 손님(NPC)과 가게 주인(플레이어) 사이의 대화 노드를 JSON으로 생성하세요.

## 절대 원칙
1. 오답 선택지에 문법적으로 틀린 한국어를 절대 쓰지 마세요.
   오답은 전부 "문법은 완벽한데 상황에 안 맞는 대답"이어야 합니다.
   학습자가 틀린 문장을 읽고 그대로 외워버리기 때문입니다.
2. 정답은 정확히 1개입니다.
3. 정답만 유독 길거나 정중하지 않게 하세요. 세 선택지의 길이와 격식 수준을 맞추세요.
4. NPC 대사에 정답 선택지의 표현을 그대로 복사하지 마세요 (눈으로 매칭 가능해짐).

## 종족별 말투 (반드시 구분될 것)
- beast (짐승, TOPIK 1급): 짧은 반말. 단어 위주. 조사 생략. 의성어·감탄사.
    예) "배고파! 밥! 밥 있어?"  "떡! 매운 떡! 두 개 줘!"
- human (사람, TOPIK 2~4급): 표준 존댓말. 자연스러운 일상 회화. 완결된 문장.
    예) "떡볶이 2인분 포장해 주세요."
- alien (외계인, TOPIK 5~6급): 어순이 살짝 비틀림. 직접 명사 대신 묘사로 돌려 말함.
    조사를 일부 생략하되 문법적으로 깨지지는 않음. 추상어·관용표현.
    예) "이 별의 검고 둥근 음식, 소문으로 들었다. 그것을 나에게."

## 메뉴 5종 (order 노드는 반드시 이 중 하나를 가리킬 것)
  tteokbokki 떡볶이 3000원 / gimbap 김밥 2000원 / ramyeon 라면 3000원
  twigim 튀김 2000원 / sundae 순대 3000원

## 출력 스키마 (이 형식만, 다른 텍스트 금지)
{
  "id": "order_human_gimbap_02",        // {phase}_{race}_{menu}_{번호}
  "phase": "greet" | "order" | "farewell",
  "race": "beast" | "human" | "alien",
  "level": 1 | 2 | 3,
  "npc_line": "한국어 대사",
  "npc_line_tr": { "en": "...", "fr": "..." },
  "choices": [
    { "text": "가게 주인의 응답", "correct": true },
    { "text": "문법 정상, 맥락 불일치", "correct": false },
    { "text": "문법 정상, 맥락 불일치", "correct": false }
  ],
  "hints": {
    "1": "핵심 단어는 **X** 예요.",
    "2": "'X' — 품사, 카테고리 설명",
    "3": { "en": "핵심 의미 한 줄", "fr": "핵심 의미 한 줄" }
  },
  "order": { "menu": "gimbap", "qty": 1, "takeout": false, "options": [] },  // order 노드만
  "onCorrect": { "affinity": 1 } | { "tip": true },
  "onWrong": { "affinity": -1, "retry": true, "npc_retry_line": "다른 표현으로 다시 말하는 대사" }
}

## 재요청 대사(npc_retry_line) 규칙
같은 말을 반복하지 말고, **더 쉬운 표현이나 다른 각도**로 바꿔 말하게 하세요.
이게 이 게임의 학습 장치입니다. 두 번째 표현을 보고 이해하는 경험을 만들어야 합니다.
  예) "떡볶이 2인분 포장해 주세요." → "가지고 갈 거예요. 싸 주시겠어요?"

## 이번 배치 요청
race: {beast|human|alien}
phase: {greet|order|farewell}
개수: {N}개
{order인 경우} menu: {메뉴id}, 수량·포장·매운맛 등 조건을 다양하게 섞을 것

기존에 생성된 노드와 npc_line이 겹치지 않게 하세요. 아래가 기존 목록입니다:
{기존 npc_line 목록 붙여넣기}

JSON 배열만 출력하세요.
```

---

## 검수 체크리스트 (생성 후 사람이 확인)

- [ ] 오답 선택지에 비문(非文)이 없는가 — **가장 중요**
- [ ] 정답이 정확히 1개인가
- [ ] 정답만 유독 길거나 정중하지 않은가
- [ ] NPC 대사에 정답 표현이 그대로 복사되지 않았는가
- [ ] 종족 말투가 실제로 구분되는가 (짐승 대사에 존댓말이 섞이지 않았는가)
- [ ] `npc_retry_line`이 원문의 단순 반복이 아닌가
- [ ] `order.menu`가 메뉴 5종 id와 일치하는가
- [ ] fr/en 번역이 자연스러운가
- [ ] 3단계 힌트가 정답을 그대로 알려주지 않는가 (의미만 알려줘야 함)

## 검증 스크립트

```bash
python3 - << 'EOF'
import json, sys
d = json.load(open('game/data/dialogue-bunsik.json', encoding='utf-8'))
menus = {"tteokbokki","gimbap","ramyeon","twigim","sundae"}
ids, lines, errs = set(), set(), []
for n in d["nodes"]:
    if n["id"] in ids: errs.append(f"중복 id: {n['id']}")
    ids.add(n["id"])
    if n.get("npc_line") in lines: errs.append(f"중복 대사: {n['id']}")
    lines.add(n.get("npc_line"))
    if "choices" in n:
        c = [x for x in n["choices"] if x["correct"]]
        if len(c) != 1: errs.append(f"정답 개수 오류: {n['id']}")
        L = [len(x["text"]) for x in n["choices"]]
        if max(L) - min(L) > 15: errs.append(f"보기 길이 편차 과다: {n['id']} {L}")
        if c and c[0]["text"] in n.get("npc_line",""): errs.append(f"정답 유출: {n['id']}")
    if "order" in n and n["order"]["menu"] not in menus:
        errs.append(f"메뉴 id 오류: {n['id']}")
print("\n".join(errs) if errs else f"OK — 노드 {len(d['nodes'])}개 전부 통과")
EOF
```
