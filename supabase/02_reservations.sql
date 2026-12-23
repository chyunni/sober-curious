-- 기존 public.places 생성 후 SQL Editor에서 한 번 실행
begin;

create table public.programs (
  id bigint generated always as identity primary key,
  place_id bigint not null references public.places(id),
  title text not null check (btrim(title) <> ''),
  description text not null default '',
  merchant_name text not null check (btrim(merchant_name) <> ''),
  crew_name text not null check (btrim(crew_name) <> ''),
  sponsor_name text check (btrim(sponsor_name) <> ''),
  registered_by text not null check (registered_by in ('merchant','crew')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (isfinite(starts_at) and isfinite(ends_at) and ends_at > starts_at),
  price_per_person integer not null check (price_per_person >= 0),
  min_participants integer not null check (min_participants > 0),
  capacity integer not null check (capacity >= min_participants),
  reserved_count integer not null default 0 check (reserved_count between 0 and capacity),
  status text generated always as (
    case when reserved_count >= min_participants then 'confirmed' else 'recruiting' end
  ) stored,
  created_at timestamptz not null default now()
);

create table public.deals (
  id bigint generated always as identity primary key,
  place_id bigint not null references public.places(id),
  title text not null check (btrim(title) <> ''),
  description text not null default '',
  registered_by text not null check (registered_by in ('merchant','crew')),
  operator_name text not null check (btrim(operator_name) <> ''),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (isfinite(starts_at) and isfinite(ends_at) and ends_at > starts_at),
  original_price integer not null check (original_price > 0),
  discount_percent integer not null check (discount_percent between 1 and 99),
  -- 1인 할인가는 원 단위 올림
  sale_price integer generated always as (
    (original_price::bigint * (100 - discount_percent) + 99) / 100
  ) stored,
  check (sale_price < original_price),
  capacity integer not null check (capacity > 0),
  reserved_count integer not null default 0 check (reserved_count between 0 and capacity),
  created_at timestamptz not null default now()
);

create index programs_place_time on public.programs(place_id, starts_at);
create index deals_place_time on public.deals(place_id, starts_at);

-- MVP는 고정 사용자 1명. request_id는 재전송 중복 방지용이며 사용자 ID가 아니다.
create table public.program_reservations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  program_id bigint not null references public.programs(id),
  party_size integer not null check (party_size > 0),
  total_amount bigint not null check (total_amount >= 0),
  created_at timestamptz not null default now()
);
create index program_reservations_program on public.program_reservations(program_id);

create table public.deal_reservations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  deal_id bigint not null references public.deals(id),
  party_size integer not null check (party_size > 0),
  payment_status text not null check (payment_status in ('mock_paid','mock_failed')),
  payment_amount bigint not null,
  check ((payment_status = 'mock_paid' and payment_amount > 0)
      or (payment_status = 'mock_failed' and payment_amount = 0)),
  created_at timestamptz not null default now()
);
create index deal_reservations_deal on public.deal_reservations(deal_id);

alter table public.programs enable row level security;
alter table public.deals enable row level security;
alter table public.program_reservations enable row level security;
alter table public.deal_reservations enable row level security;

revoke all on public.programs, public.deals, public.program_reservations,
  public.deal_reservations from public, anon, authenticated, service_role;
grant select on public.programs, public.deals to anon, service_role;
create policy programs_read on public.programs for select to anon using (true);
create policy deals_read on public.deals for select to anon using (true);

-- 서버 등록 시 집계와 계산 필드를 직접 지정할 수 없다.
grant insert (place_id,title,description,merchant_name,crew_name,sponsor_name,
  registered_by,starts_at,ends_at,price_per_person,min_participants,capacity)
  on public.programs to service_role;
grant insert (place_id,title,description,registered_by,operator_name,starts_at,
  ends_at,original_price,discount_percent,capacity) on public.deals to service_role;
grant select on public.program_reservations, public.deal_reservations to service_role;

-- 같은 상품의 요청을 직렬화한다. 예외 발생 시 집계 및 예약 모두 롤백된다.
create function public.reserve_program(p_program_id bigint, p_party_size integer, p_request_id uuid)
returns public.program_reservations
language plpgsql security definer set search_path = ''
as $$
declare
  item public.programs;
  booking public.program_reservations;
begin
  if p_party_size is null or p_party_size <= 0 or p_request_id is null then
    raise exception 'BAD_REQUEST';
  end if;
  select * into item from public.programs where id = p_program_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  select * into booking from public.program_reservations where request_id = p_request_id;
  if found then
    if booking.program_id <> item.id or booking.party_size <> p_party_size then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return booking;
  end if;

  if item.starts_at <= clock_timestamp() then raise exception 'CLOSED'; end if;
  if p_party_size > item.capacity - item.reserved_count then raise exception 'INSUFFICIENT_CAPACITY'; end if;

  update public.programs set reserved_count = reserved_count + p_party_size where id = item.id;
  insert into public.program_reservations(request_id, program_id, party_size, total_amount)
    values (p_request_id, item.id, p_party_size, item.price_per_person::bigint * p_party_size)
    returning * into booking;
  return booking;
end;
$$;

create function public.reserve_deal(p_deal_id bigint, p_party_size integer, p_request_id uuid,
  p_mock_success boolean)
returns public.deal_reservations
language plpgsql security definer set search_path = ''
as $$
declare
  item public.deals;
  booking public.deal_reservations;
begin
  if p_party_size is null or p_party_size <= 0 or p_request_id is null or p_mock_success is null then
    raise exception 'BAD_REQUEST';
  end if;
  select * into item from public.deals where id = p_deal_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  select * into booking from public.deal_reservations where request_id = p_request_id;
  if found then
    if booking.deal_id <> item.id or booking.party_size <> p_party_size
      or (booking.payment_status = 'mock_paid') <> p_mock_success then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return booking;
  end if;

  if item.starts_at <= clock_timestamp() then raise exception 'CLOSED'; end if;
  if p_party_size > item.capacity - item.reserved_count then raise exception 'INSUFFICIENT_CAPACITY'; end if;

  if p_mock_success then
    update public.deals set reserved_count = reserved_count + p_party_size where id = item.id;
  end if;
  insert into public.deal_reservations(request_id, deal_id, party_size, payment_status, payment_amount)
    values (p_request_id, item.id, p_party_size,
      case when p_mock_success then 'mock_paid' else 'mock_failed' end,
      case when p_mock_success then item.sale_price::bigint * p_party_size else 0 end)
    returning * into booking;
  return booking;
end;
$$;

revoke all on function public.reserve_program(bigint,integer,uuid),
  public.reserve_deal(bigint,integer,uuid,boolean) from public, anon, authenticated;
grant execute on function public.reserve_program(bigint,integer,uuid),
  public.reserve_deal(bigint,integer,uuid,boolean) to service_role;

commit;
