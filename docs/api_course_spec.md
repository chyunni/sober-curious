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
| max_stops | X | 기본 3 |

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
      ]
    }
  ]
}
```

- `last_train`: `return_station`이 없으면 `null`
- `deal_id`: 할인 상품이 없으면 `null`. 값이 있으면 코스 결과에서 바로 예약 화면으로 넘어간다
- `courses`: 1~3개. 시연에서는 첫 번째 코스를 쓴다
- 시각은 "HH:MM"(00~23시)으로 쓰고, 순서는 `order`를 따른다

### 응답 (코스 없음)

```json
{ "error": "NO_COURSE", "message": "조건에 맞는 코스가 없어요. 예산이나 시간을 조정해보세요." }
```

## 3. 코스 생성 규칙

- **이동시간:** 직선거리 × 1.3 ÷ 75m/분 (도보 기준 추정)
- **종료 시각:** `end_by` = 막차 시각 − 마지막 장소에서 역까지 이동시간 − 여유 5분
- **장소마다 확인:** 도착 시각 ≥ `open_min`, 떠나는 시각 ≤ `close_min`, 누적 가격 ≤ 예산
- **우선순위:** 태그가 많이 겹치는 곳 → 가까운 곳. 마지막 장소가 `night_view`면 가산점

## 4. stations.json (막차)

테이블 없이 JSON 상수로 관리한다.

```json
[
  { "name": "성수", "line": "2호선", "lat": 0, "lng": 0, "last_train_weekday": "00:00", "last_train_fri": "00:00" },
  { "name": "뚝섬", "line": "2호선", "lat": 0, "lng": 0, "last_train_weekday": "00:00", "last_train_fri": "00:00" },
  { "name": "서울숲", "line": "수인분당선", "lat": 0, "lng": 0, "last_train_weekday": "00:00", "last_train_fri": "00:00" }
]
```

좌표와 막차 시각은 지하철 첫차·막차 정보(OA-15492)에서 채운다.
