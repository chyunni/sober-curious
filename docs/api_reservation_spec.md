# 소버 큐리어스 예약 API v1

Next.js 예약 API의 요청 및 응답 규격이다. 예시 ID와 일정은 설명용이다. 모든 POST는 Content-Type application/json을 사용한다.

## 공통 규칙

- JSON, 금액은 원, 인원은 명 단위 정수. ID와 금액은 JSON 안전 정수 범위에서 사용한다. DB 계산 결과가 이 범위를 넘지 않도록 등록 시 단가 × 정원을 검사한다.
- 일정은 한국 시간 기준 ISO 8601(시간대 필수). 한 상품은 한 회차다. 날짜별로 회차를 따로 등록한다. 시작 시각부터 접수를 마감한다.
- 잔여 인원은 capacity − reserved_count. 프로그램 status는 개설 여부이며 접수 가능 여부와 구별한다. 시작 전이고 잔여석이 있으면 confirmed 상태에도 예약 가능하다. 시작 후 최소 인원 미달이면 ‘모집 종료 · 미확정’으로 표시한다.
- 로그인 없이 시연 사용자 1명을 가정한다. 이름, 전화번호, 카드 정보는 보내지 않는다. 브라우저는 공개 목록과 상세만 직접 읽을 수 있다. 예약 요청은 Next.js 서버를 통한다.

## 상품 조회

| GET | 결과 |
|---|---|
| /api/programs | 200, 아래 프로그램 객체의 배열을 items에 담는다 |
| /api/programs/{id} | 200, 프로그램 객체 하나 |
| /api/deals | 200, 아래 할인 상품 객체의 배열을 items에 담는다 |
| /api/deals/{id} | 200, 할인 상품 객체 하나 |

목록은 선택 쿼리 place_id(양의 정수), date(한국 기준 시작일 YYYY-MM-DD)를 지원한다. starts_at, id 오름차순. 빈 결과는 `{"items":[]}`. place_name은 places.name을 조인한다. remaining과 can_reserve는 서버에서 계산한다.

### 프로그램 상세 예시

```json
{
  "id": 1, "place_id": 13, "place_name": "예시 공연장",
  "title": "소버 나이트 LP 감상회", "description": "음악과 대화",
  "merchant_name": "예시 상점", "crew_name": "청년 음악 크루",
  "sponsor_name": null, "registered_by": "crew",
  "starts_at": "2027-01-15T20:00:00+09:00", "ends_at": "2027-01-15T22:00:00+09:00",
  "price_per_person": 12000, "min_participants": 5, "capacity": 10,
  "reserved_count": 3, "remaining": 7, "status": "recruiting", "can_reserve": true
}
```

### 할인 상품 상세 예시

```json
{
  "id": 2, "place_id": 13, "place_name": "예시 공연장",
  "title": "평일 저녁 할인", "description": "지정 시간 이용",
  "registered_by": "merchant", "operator_name": "예시 상점",
  "starts_at": "2027-01-15T19:00:00+09:00", "ends_at": "2027-01-15T20:00:00+09:00",
  "original_price": 10000, "discount_percent": 20, "sale_price": 8000,
  "capacity": 6, "reserved_count": 1, "remaining": 5, "can_reserve": true
}
```

할인가는 1인 정상가 × (100 − 할인율) ÷ 100을 원 단위 올림한다. 화면에는 서버의 sale_price를 사용한다.

## 예약 공통 처리

모든 요청 필수 필드는 아래 예시와 같다. party_size는 1~2147483647 사이 정수다. request_id는 버튼 클릭 시 만든 UUID다. 통신 실패 재시도에는 같은 UUID와 같은 본문을 유지하고 새 예약에는 새 UUID를 사용한다. 같은 종류의 예약에서 동일 요청 재전송은 기존 결과를 반환한다. 제출 중에는 버튼을 비활성화한다.

서버는 타입, 정수 범위와 UUID를 검증하고 추가 필드를 거부한다. 금액, 상태, 누적 인원은 클라이언트에서 받지 않는다. RPC는 본문 필드에 p_ 접두어를 붙여 호출한다. DB가 반환한 예약 행에서 created_at을 빼고 응답한다. 성공 후 상품 상세를 다시 조회하여 최신 개설 상태와 잔여석을 표시한다.

### POST /api/program-reservations

요청

```json
{"program_id":1,"party_size":2,"request_id":"6090900d-3dba-42c3-832c-43bd258839a0"}
```

200 · reserve_program 결과

```json
{"id":"e016fc0c-969a-4fc4-b82b-a9bf79cb3c79","request_id":"6090900d-3dba-42c3-832c-43bd258839a0","program_id":1,"party_size":2,"total_amount":24000}
```

total_amount는 예정 금액이다. 예시에서는 3명에서 5명으로 늘어 status가 recruiting에서 confirmed로 바뀐다. 기존 신청자도 같은 프로그램의 상태를 참조한다.

### POST /api/deal-reservations

요청 · mock_success는 시연용 boolean이다.

```json
{"deal_id":2,"party_size":2,"request_id":"8a9097ad-f7ab-4449-86ce-143ef5f93501","mock_success":true}
```

200 · reserve_deal 결과

```json
{"id":"f52063db-706d-4242-a2b2-6d8717d09c98","request_id":"8a9097ad-f7ab-4449-86ce-143ef5f93501","deal_id":2,"party_size":2,"payment_status":"mock_paid","payment_amount":16000}
```

mock_success가 false이면 동일한 200 응답 형식에서 payment_status는 mock_failed, payment_amount는 0이다. 실패 기록만 남고 좌석은 차감되지 않는다. UI는 mock_paid일 때만 예약 완료를 표시한다. 실패 후 새 결제 시도에는 새 UUID를 쓴다.

## 등록 화면용 계약

POST /api/programs 및 POST /api/deals는 운영자 전용이다. 신뢰하는 운영 도구에서만 `Authorization: Bearer <DEMO_ADMIN_TOKEN>` 헤더를 보낸다. 토큰 미설정, 32자 미만 또는 불일치 시 403을 반환한다. 브라우저 코드에 토큰을 넣지 않는다. registered_by는 merchant 또는 crew로 표시하는 분류다.

상세 예시에서 아래 필드만 본문으로 보낸다. 성공 시 201과 생성된 상세 객체를 반환한다.

| 구분 | 필수 필드 |
|---|---|
| 공통 | place_id, title, registered_by, starts_at, ends_at, capacity |
| 프로그램 | merchant_name, crew_name, price_per_person, min_participants |
| 할인 상품 | operator_name, original_price, discount_percent |

description은 선택이며 기본값은 빈 문자열이다. sponsor_name은 프로그램에서만 선택하며 기본값은 null이다. 제목과 이름은 공백만 입력할 수 없다. 장소는 기존 places에 있어야 한다. 종료는 시작보다 늦어야 한다. 정원은 양수, 최소 모집 인원은 1~정원, 프로그램 단가는 0 이상, 정상가는 양수, 할인율은 1~99의 정수다. 할인가는 정상가보다 낮아야 한다.

## 오류와 화면 처리

```json
{"error":"INSUFFICIENT_CAPACITY","message":"남은 인원이 부족해요. 인원을 다시 선택해 주세요."}
```

| HTTP | error | UI 동작 |
|---|---|---|
| 400 | BAD_REQUEST | 입력값 확인. 등록 시 제약 위반도 포함 |
| 403 | FORBIDDEN | 등록 권한 안내 |
| 404 | NOT_FOUND | 없는 상품 또는 장소. 목록으로 이동 |
| 409 | CLOSED | 접수 마감 표시 |
| 409 | INSUFFICIENT_CAPACITY | 상세 새로고침 후 인원 재선택 |
| 409 | REQUEST_CONFLICT | 같은 UUID에 다른 요청 사용. 기존 요청 확인 |
| 500 | INTERNAL_ERROR | 내부 오류 원문을 숨기고 동일 요청 재시도 안내 |

서버는 RPC 예외 메시지의 알려진 코드만 매핑한다. 서로 다른 상품이 같은 UUID를 동시에 사용할 때의 request_id 유일성 위반(23505)도 REQUEST_CONFLICT로 처리한다. 예약 내역 전체를 공개하는 API는 제공하지 않는다.
