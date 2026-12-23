# AGENTS.md

AI 코딩 도구(Codex, Claude 등)와 팀원이 이 레포에서 작업할 때 지키는 규칙이다. 작업을 시작하기 전에 끝까지 읽는다.

## 프로젝트

**소버 큐리어스 (알콜프리 근데 난 취해)**: 성수에서 술 없이 즐기는 2차 코스를 추천하고, 소버 나이트 프로그램과 한산한 시간 할인 예약을 연결하는 서비스. 학회 발표용 MVP이고, 발표 시연 시나리오 한 경로가 확실히 돌아가는 것이 목표다.

- 스택: Next.js (App Router, TypeScript, Tailwind), Supabase, 카카오맵
- 대상 지역: 성수 4개 동 (성수1가1동, 성수1가2동, 성수2가1동, 성수2가3동)

## 담당

| 담당 | 영역 | 파일 |
|---|---|---|
| 채현 (데이터·추천) | 장소 데이터, 코스 알고리즘, 상권 분석 화면 | `data/`, `scripts/`, `lib/course.ts`, `app/api/course/` |
| 서비스 담당 | 셋업·배포, 지도·필터, 프로그램·할인 예약 | 그 외 화면, Supabase 연동, 예약 API |
| UI 담당 | 화면 디자인 (Figma) | 코드 수정 시 스타일만 |

**다른 담당 영역의 파일은 고치기 전에 담당자에게 먼저 말한다.** 특히 `lib/course.ts`와 `data/processed/`는 채현 담당이다.

## 폴더 구조

```
app/                  Next.js 화면
app/api/course/       POST /api/course (코스 생성)
lib/course.ts         코스 생성 알고리즘
data/processed/       places.csv, places.json, stations.json (커밋함)
data/raw/             공공데이터 원본 (커밋 안 함)
scripts/              데이터 처리 스크립트 (Python)
supabase/schema.sql   DB 스키마
docs/api_course_spec.md  데이터·API 명세 (기준 문서)
```

## API·데이터 규칙

- **`docs/api_course_spec.md`가 기준이다.** `places` 컬럼, `/api/course` 요청·응답 형식을 바꾸려면 팀원과 먼저 합의하고 이 문서부터 고친다.
- `category` 값: `sports`, `show`, `exhibition`, `hobby`, `night_view`, `cafe`
- `tags` 값: `active`, `calm`, `music`, `art`, `talk`, `new`
- 영업시간은 00:00부터 센 분 단위 정수. 다음 날은 +1440 (새벽 2시 = 1560)
- `places.json`은 `places.csv`에서 만든다. 직접 고치지 말고 CSV를 고친 뒤 `python3 scripts/build_places_json.py`를 실행한다.
- `places.id`는 CSV 행 순서(1부터)와 같다. Supabase에 import할 때도 같은 순서를 유지한다.
- 코스 API의 `deal_id`는 deals 테이블을 연결하기 전까지 항상 `null`이다.

## 비밀값

- 카카오 키, Supabase URL·키는 **`.env.local`에만** 둔다. 절대 커밋하지 않는다. 코드, 로그, 문서에 키 값을 적지 않는다.
- 사용하는 이름:
  - `KAKAO_REST_KEY` (서버·스크립트 전용)
  - `NEXT_PUBLIC_KAKAO_JS_KEY` (지도)
  - `NEXT_PUBLIC_SUPABASE_URL` (Supabase 프로젝트 URL)
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase 공개 키)
  - `SUPABASE_SECRET_KEY` (서버 전용 등록 및 예약)
  - `DEMO_ADMIN_TOKEN` (서버 전용 시연 등록 권한, DB 키와 별도)

## 브랜치

- `main`: 시연 가능한 상태만 둔다.
- 각자 브랜치에서 작업하고 하루 한 번 이상 `main`에 머지한다. 채현은 `feat/data`, 서비스 담당은 `feat/service`.
- 커밋 메시지는 `feat:`, `fix:`, `data:`, `docs:` 접두어를 붙인다.

## 실행

```bash
npm install
npm run dev                          # localhost:3000
python3 scripts/build_places_json.py # places.csv → places.json
```

Python 스크립트는 `pip3 install requests pandas python-dotenv`가 필요하다.

## 시연 기준

아래 요청이 항상 코스를 돌려줘야 한다. 코스 알고리즘이나 데이터를 바꾸면 이 요청으로 확인한다.

```bash
curl -s -X POST localhost:3000/api/course -H "Content-Type: application/json" \
  -d '{"location":{"lat":37.5446,"lng":127.0557},"start_time":"20:30","party_size":2,"budget_per_person":30000,"tags":["music","calm"],"alcohol_free_only":true,"return_station":"성수"}'
```

기대 결과: 하우스오브바이닐 성수점 → 밀리언코인노래연습장 → 성수역 막차(23:31) 전 도착

## MVP 범위

- 만든다: 코스 생성, 지도와 "안 마셔도 OK" 필터, 소버 나이트 프로그램 사전예약(최소 인원 충족 시 개설 확정), 할인 상품 예약과 모의 결제, 야간 상권 분석 화면
- 안 만든다: 로그인(유저 1명 하드코딩), 실제 결제, LLM 자연어 입력, 레벨업, 공공데이터 API 실시간 연동
- 새 패키지를 추가하거나 위 범위 밖 기능을 만들기 전에 팀원에게 먼저 묻는다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
