-- 소버 큐리어스 places 테이블 (Supabase / PostgreSQL)
-- category: sports, show, exhibition, hobby, night_view, cafe
-- tags: active, calm, music, art, talk, new
-- open_min / close_min: 00:00부터 분 단위, 익일은 +1440 (새벽 2시 = 1560)

create table places (
  id                   bigint generated always as identity primary key,
  name                 text not null,
  category             text not null check (category in ('sports','show','exhibition','hobby','night_view','cafe')),
  tags                 text[] default '{}',
  description          text,
  address              text,
  lat                  double precision not null,
  lng                  double precision not null,
  dong_code            text,                  -- 행정동 코드 (생활인구·추정매출 결합용)
  dong_name            text,                  -- 성수1가1동, 성수1가2동, 성수2가1동, 성수2가3동
  open_min             int,
  close_min            int,
  duration_min         int default 60,        -- 평균 체류시간(분)
  price_per_person     int default 0,         -- 1인 기준 원, 무료면 0
  alcohol_free_ok      boolean default true,  -- 술 없이도 즐길 거리 있음
  has_na_menu          boolean default false, -- 무알콜 메뉴 있음
  solo_ok              boolean default true,
  requires_reservation boolean default false,
  reservation_url      text,                  -- 공공시설 공식 예약 페이지
  image_url            text,
  source               text check (source in ('culture_event','night_view','public_reservation','license','merchant'))
);
