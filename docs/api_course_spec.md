# 소버 큐리어스 데이터·API 명세 (v1)

D1 저녁에 데이터 담당이랑 서비스 담당이 이 문서로 확정한다. 바꿀 일이 생기면 둘 다 동의하고 이 문서부터 고친다.

## 1. places 테이블

스키마는 `schema.sql`, CSV 양식은 `places_template.csv`에 있다. CSV 헤더는 `id`를 뺀 컬럼명과 같아서 Supabase import 때 그대로 매칭된다. `tags`는 CSV에 `{active,music}` 형식으로 적는다.

### 고정값

| 필드 | 값 |
|---|---|
| category | `sports` 스포츠 · `show` 공연 · `exhibition` 전시 · `hobby` 취미체험 · `night_view` 야경 · `cafe` 카페 |
| tags | `active` 활동적 · `calm` 차분 · `music` 음악 · `art` 아트 · `talk` 대화 · `new` 이색체험 |
| source | `culture_event` · `night_view` · `public_reservation` · `license` · `merchant` |

### 영업시간
- `open_min`, `close_min`: 00:00부터 센 분 단위 정수
- 다음 날로 넘어가면 +1440 (예: 21:00 = 1260, 새벽 2시 = 1560)
- 모든 장소가 금요일에 영업한다고 가정한다 (요일별 영업은 MVP에서 제외)

## 2. POST /api/course

### 요청

```json
{
  "location": { "lat": 37.5446, "lng": 127.0557 },
  "start_time": "21:00",
  "party_size": 2,
  "budget_per_person": 30000,
  "tags": ["active", "music"],
  "alcohol_free_only": true,
  "return_station": "성수",
  "max_stops": 3
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| location | O | 현재 위치 |
| start_time | O | 출발 시각 "HH:MM" |
| party_size | O | 인원 |
| budget_per_person | O | 1인 예산(원) |
| tags | X | 취향 태그, 비면 전체 |
| alcohol_free_only | X | true면 `alcohol_free_ok = true`인 곳만 |
| return_station | X | 있으면 막차 시간에서 역산 |
| max_stops | X | 기본 3 (2~3) |
| day | X | `weekday`(기본, 금요일 포함) · `sat` · `holiday` - 막차 시간표 선택 |

### 응답 (200)

```json
{
  "end_by": "23:55",
  "last_train": { "station": "성수", "line": "2호선", "time": "00:10" },
  "courses": [
    {
      "id": "c1",
      "total_price_per_person": 25000,
      "total_duration_min": 150,
      "reason": "활동적·음악 취향, 예산 내, 막차 전 종료",
      "stops": [
        {
          "order": 1,
          "place_id": 12,
          "name": "성수 클라이밍짐",
          "category": "sports",
          "lat": 37.5441,
          "lng": 127.0563,
          "arrive": "21:10",
          "leave": "22:20",
          "travel_min_from_prev": 10,
          "price_per_person": 20000,
          "alcohol_free_ok": true,
          "has_na_menu": false,
          "requires_reservation": true,
          "deal_id": 3
        }
      ],
      "return_trip": { "station": "성수", "walk_min": 8, "arrive": "23:18" }
    }
  ]
}
```

- `end_by`: 역에 도착해야 하는 마감 시각 (막차 − 5분). 역을 안 정하면 탐색 종료 시각
- `last_train`: `return_station`이 없으면 `null`
- `return_trip`: 마지막 장소에서 역까지 걸어가는 시간과 역 도착 시각. 역을 안 정하면 `null`
- `deal_id`: 할인 상품이 없으면 `null`. 값이 있으면 코스 결과에서 바로 예약 화면으로 넘어간다 (deals 테이블 연결 전까지는 항상 `null`)
- `courses`: 1~3개. 시연에서는 첫 번째 코스를 쓴다
- 시각은 "HH:MM"(00~23시)으로 쓰고, 순서는 `order`를 따른다

### 응답 (에러)

| 상태 코드 | error | 언제 |
|---|---|---|
| 404 | `NO_COURSE` | 조건에 맞는 코스가 없음 |
| 400 | `UNKNOWN_STATION` | `return_station`이 성수·뚝섬·서울숲이 아님 |
| 400 | `BAD_REQUEST` | 필수 값 누락, 시각 형식 오류 |

```json
{ "error": "NO_COURSE", "message": "조건에 맞는 코스가 없어요. 예산이나 시간을 조정해보세요." }
```

## 3. 코스 생성 규칙

- **이동시간:** 직선거리 × 1.3 ÷ 75m/분 (도보 기준 추정)
- **종료 시각:** 마지막 장소를 나와서 역까지 걸어간 시각이 `end_by`(막차 − 5분) 안이어야 한다
- **기다림:** 영업 시작까지 20분 넘게 기다려야 하면 제외
- **도보:** 장소 사이 25분 넘게 걸리면 제외
- **장소마다 확인:** 도착 시각 ≥ `open_min`, 떠나는 시각 ≤ `close_min`, 누적 가격 ≤ 예산
- **우선순위:** 태그가 많이 겹치는 곳 → 가까운 곳. 무알콜 메뉴 있는 곳, 상인 등록 가게(골목상권) 가산. 활동 종류가 다양할수록, 야경으로 끝날수록 가산. 많이 걸을수록 감점
- **결과:** 첫 장소가 서로 다른 코스 최대 3개

## 4. stations.json (막차)

테이블 없이 JSON 상수로 관리한다. 금요일은 평일 시간표를 쓴다.

```json
[
  { "name": "성수", "line": "2호선", "lat": 37.5446, "lng": 127.0557,
    "last_train_weekday": "23:31", "last_train_sat": "22:33", "last_train_holiday": "22:33",
    "note": "전 구간 순환 막차 기준" }
]
```

막차는 전 구간을 갈 수 있는 마지막 열차 기준이다. 그보다 늦은 열차는 일부 구간만 운행한다.
