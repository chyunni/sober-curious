# Supabase 예약 DB 적용 순서

1. 팀 프로젝트의 SQL Editor에서 public.places가 있는지 확인한다. 기존 프로젝트에서는 schema.sql을 다시 실행하지 않는다.
2. supabase/01_places_read.sql 전체를 새 쿼리에 붙여 넣고 Run을 누른다. 기존 동일 이름의 공개 조회 정책을 교체한다. 다른 이름의 정책은 유지한다. 이미 같은 권한과 정책이 적용됐다면 생략 가능하다.
3. supabase/02_reservations.sql 전체를 별도 쿼리로 한 번 실행한다. 네 테이블과 두 RPC를 한 트랜잭션으로 생성한다. 기존에 같은 이름의 객체가 있으면 삭제하지 말고 오류를 확인한다. 중단된 트랜잭션이 남아 있다면 ROLLBACK을 실행한다.
4. 아래 쿼리로 결과를 확인한다. 데이터 삽입은 필요 없다.

```sql
select c.relname, c.relrowsecurity as rls,
       has_table_privilege('anon', c.oid, 'SELECT') as public_read,
       has_any_column_privilege('anon', c.oid, 'INSERT') as public_insert
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('places','programs','program_reservations','deals','deal_reservations');

select p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') as public_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as server_execute
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('reserve_program','reserve_deal');
```

첫 결과는 5행이다. rls는 모두 true, public_read는 places, programs, deals만 true, public_insert는 모두 false여야 한다. 두 번째 결과는 2행이며 public_execute는 false, server_execute는 true여야 한다.

## 운영 메모

- 상품 1행은 장소 1개의 이용 시간대 1개다. 장소를 import한 뒤 places.id를 확인하고 상품을 등록한다. 자정이 넘어가면 종료일을 다음 날로 입력한다.
- 등록은 service_role의 허용 컬럼 INSERT로 처리한다. 예약은 서버에서만 reserve_program 또는 reserve_deal을 한 번 호출한다. 서버 전용 키는 향후 서버 환경변수로만 관리한다. 브라우저용 Publishable Key로 쓰기 요청을 보내지 않는다.
- 두 함수는 SQL Editor의 소유자 권한으로 실행하므로 EXECUTE 권한을 공개하지 않는다. 같은 상품 행을 잠근 뒤 잔여석 확인, 인원 갱신, 예약 저장을 처리한다. 예약에 실패하면 전체 변경이 취소된다. 실패한 모의 결제는 금액 0으로 기록한다.
- 개설 여부는 프로그램 한 곳에서 계산한다. 정원 도달 및 시작 시각 경과는 API에서 별도로 판정한다. 취소, 환불, 일정 변경은 이번 범위에서 제외한다.
- 관리자 SQL로 예약 행이나 누적 인원을 직접 수정하면 집계가 어긋날 수 있다. 등록 및 예약 API의 계약은 api_reservation_spec.md를 따른다.
