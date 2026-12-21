// 2차 코스 생성 알고리즘
// 입력·출력 형식은 docs/api_course_spec.md 기준
//
// 흐름: 후보 필터링 → 점수 높은 순으로 후보 풀 만들기
//       → 2~3곳 조합을 전부 시도 (영업시간·예산·막차 확인)
//       → 점수 매겨서 서로 다른 코스 최대 3개 반환

import placesData from "@/data/processed/places.json";
import stationsData from "@/data/processed/stations.json";

// ---------- 타입 ----------

export type Place = {
  id: number;
  name: string;
  category: string;
  tags: string[];
  lat: number;
  lng: number;
  open_min: number;
  close_min: number;
  duration_min: number;
  price_per_person: number;
  alcohol_free_ok: boolean;
  has_na_menu: boolean;
  solo_ok: boolean;
  requires_reservation: boolean;
  source: string;
};

type Station = {
  name: string;
  line: string;
  lat: number;
  lng: number;
  last_train_weekday: string;
  last_train_sat: string;
  last_train_holiday: string;
};

type LatLng = { lat: number; lng: number };

export type CourseRequest = {
  location: LatLng;
  start_time: string; // "21:00"
  party_size: number;
  budget_per_person: number;
  tags?: string[];
  alcohol_free_only?: boolean;
  return_station?: string; // "성수" | "뚝섬" | "서울숲"
  max_stops?: number; // 기본 3
  day?: "weekday" | "sat" | "holiday"; // 기본 weekday (금요일도 평일 시간표)
};

export type CourseStop = {
  order: number;
  place_id: number;
  name: string;
  category: string;
  lat: number;
  lng: number;
  arrive: string;
  leave: string;
  travel_min_from_prev: number;
  price_per_person: number;
  alcohol_free_ok: boolean;
  has_na_menu: boolean;
  requires_reservation: boolean;
  deal_id: number | null;
};

export type Course = {
  id: string;
  total_price_per_person: number;
  total_duration_min: number;
  reason: string;
  stops: CourseStop[];
  // 막차 역을 지정했을 때만: 마지막 장소에서 역까지
  return_trip: { station: string; walk_min: number; arrive: string } | null;
};

export type CourseResponse = {
  end_by: string; // 역 도착 마감 시각 (막차 - 여유 5분). 역 미지정이면 탐색 종료 시각
  last_train: { station: string; line: string; time: string } | null;
  courses: Course[];
};

export type CourseError = { error: string; message: string };

// ---------- 설정값 (발표 전에 조정해도 됨) ----------

const WALK_M_PER_MIN = 75; // 도보 속도 (4.5km/h)
const DETOUR = 1.3; // 직선거리 → 실제 도보거리 보정
const BUFFER_MIN = 5; // 막차 전 여유
const MAX_WAIT_MIN = 20; // 영업 시작까지 기다릴 수 있는 최대 시간
const MAX_LEG_MIN = 15; // 장소 간 도보 최대
const POOL_SIZE = 14; // 조합을 시도할 후보 수
const DEFAULT_SPAN_MIN = 300; // 역 미지정 시 시작 후 5시간까지만 탐색
const MERCHANT_BONUS = 3; // 골목상권 가게(상인 등록) 가산 - 서비스 목적이 상권 연결이라서

const TAG_LABEL: Record<string, string> = {
  active: "활동적",
  calm: "차분",
  music: "음악",
  art: "아트",
  talk: "대화",
  new: "이색체험",
};

const PLACES = placesData as Place[];
const STATIONS = stationsData as Station[];

// ---------- 시간·거리 유틸 ----------

// "21:00" → 1260. 06시 전은 다음 날로 보고 +1440 ("00:30" → 1470)
export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  const t = h * 60 + m;
  return t < 360 ? t + 1440 : t;
}

export function toHHMM(min: number): string {
  const t = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// 직선거리 × 1.3 ÷ 75m/분
export function walkMin(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  const meters = 2 * R * Math.asin(Math.sqrt(h));
  return Math.ceil((meters * DETOUR) / WALK_M_PER_MIN);
}

// ---------- 점수 ----------

function tagMatch(p: Place, tags: string[]): number {
  return p.tags.filter((t) => tags.includes(t)).length;
}

function placeScore(p: Place, tags: string[]): number {
  return tagMatch(p, tags) * 10 + (p.has_na_menu ? 2 : 0) + (p.source === "merchant" ? MERCHANT_BONUS : 0);
}

type Stop = { place: Place; arrive: number; leave: number; travel: number };

function courseScore(stops: Stop[], tags: string[]): number {
  let s = 0;
  for (const st of stops) s += placeScore(st.place, tags);
  const categories = new Set(stops.map((st) => st.place.category));
  s += categories.size * 4; // 다양한 활동일수록 가산
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].place.category === stops[i - 1].place.category) s -= 6; // 같은 종류 연속 감점
  }
  s -= stops.reduce((acc, st) => acc + st.travel, 0) * 0.4; // 많이 걸으면 감점
  if (stops[stops.length - 1].place.category === "night_view") s += 8; // 야경으로 마무리 가산
  if (stops[0].place.category === "night_view" && stops.length > 1) s -= 6; // 야경으로 시작은 감점
  s += stops.length * 3;
  return s;
}

function buildReason(stops: Stop[], tags: string[], total: number, budget: number, lastTrain: string | null): string {
  const matched = [...new Set(stops.flatMap((st) => st.place.tags.filter((t) => tags.includes(t))))];
  const parts: string[] = [];
  if (matched.length) parts.push(`${matched.map((t) => TAG_LABEL[t] ?? t).join("·")} 취향`);
  parts.push(total === 0 ? "무료 코스" : `1인 ${total.toLocaleString("ko-KR")}원으로 예산 ${budget.toLocaleString("ko-KR")}원 안`);
  if (lastTrain) parts.push(`막차 ${lastTrain} 전에 끝나요`);
  if (stops.some((st) => st.place.has_na_menu)) parts.push("무알콜 메뉴 있는 곳 포함");
  return parts.join(", ");
}

// ---------- 메인 ----------

export function planCourses(req: CourseRequest): CourseResponse | CourseError {
  const tags = req.tags ?? [];
  const maxStops = Math.min(Math.max(req.max_stops ?? 3, 2), 3);
  const startMin = toMin(req.start_time);
  const budget = req.budget_per_person;

  // 1) 막차 → 역 도착 마감 시각
  let station: Station | null = null;
  let endBy = startMin + DEFAULT_SPAN_MIN;
  let lastTrain: CourseResponse["last_train"] = null;
  if (req.return_station) {
    station = STATIONS.find((s) => s.name === req.return_station) ?? null;
    if (!station) {
      return { error: "UNKNOWN_STATION", message: `${req.return_station}역 정보가 없어요. 성수·뚝섬·서울숲 중에서 골라주세요.` };
    }
    const day = req.day ?? "weekday";
    const time =
      day === "sat" ? station.last_train_sat : day === "holiday" ? station.last_train_holiday : station.last_train_weekday;
    endBy = toMin(time) - BUFFER_MIN;
    lastTrain = { station: station.name, line: station.line, time };
  }

  // 2) 후보 필터링 → 점수 순으로 풀 만들기
  const pool = PLACES.filter((p) => {
    if (req.alcohol_free_only && !p.alcohol_free_ok) return false;
    if (req.party_size === 1 && !p.solo_ok) return false;
    if (p.price_per_person > budget) return false;
    if (p.close_min < startMin + 30) return false; // 곧 닫는 곳 제외
    if (walkMin(req.location, p) > MAX_LEG_MIN) return false;
    return true;
  })
    .sort(
      (a, b) =>
        placeScore(b, tags) - placeScore(a, tags) || walkMin(req.location, a) - walkMin(req.location, b),
    )
    .slice(0, POOL_SIZE);

  // 3) 2~3곳 조합 전부 시도
  const found: { stops: Stop[]; score: number; total: number; back: number }[] = [];

  function dfs(stops: Stop[], time: number, pos: LatLng, cost: number) {
    if (stops.length >= 2) {
      const last = stops[stops.length - 1];
      const back = station ? walkMin(last.place, station) : 0;
      if (!station || last.leave + back <= endBy) {
        found.push({ stops, score: courseScore(stops, tags), total: cost, back });
      }
    }
    if (stops.length === maxStops) return;

    for (const p of pool) {
      if (stops.some((st) => st.place.id === p.id)) continue;
      const travel = walkMin(pos, p);
      if (travel > MAX_LEG_MIN) continue;
      const arrive = time + travel;
      const begin = Math.max(arrive, p.open_min);
      if (begin - arrive > MAX_WAIT_MIN) continue; // 너무 오래 기다려야 함
      const leave = begin + p.duration_min;
      if (leave > p.close_min) continue; // 영업 끝나기 전에 못 나옴
      if (leave > endBy) continue; // 막차 마감 넘김
      const newCost = cost + p.price_per_person;
      if (newCost > budget) continue;
      dfs([...stops, { place: p, arrive: begin, leave, travel }], leave, p, newCost);
    }
  }
  dfs([], startMin, req.location, 0);

  if (found.length === 0) {
    return { error: "NO_COURSE", message: "조건에 맞는 코스가 없어요. 예산이나 시간을 조정해보세요." };
  }

  // 4) 점수 순 정렬 → 첫 장소가 겹치지 않게 최대 3개
  found.sort((a, b) => b.score - a.score);
  const picked: typeof found = [];
  const usedFirst = new Set<number>();
  for (const c of found) {
    if (usedFirst.has(c.stops[0].place.id)) continue;
    picked.push(c);
    usedFirst.add(c.stops[0].place.id);
    if (picked.length === 3) break;
  }

  const courses: Course[] = picked.map((c, i) => {
    const last = c.stops[c.stops.length - 1];
    return {
      id: `c${i + 1}`,
      total_price_per_person: c.total,
      total_duration_min: last.leave - startMin,
      reason: buildReason(c.stops, tags, c.total, budget, lastTrain?.time ?? null),
      stops: c.stops.map((st, j) => ({
        order: j + 1,
        place_id: st.place.id,
        name: st.place.name,
        category: st.place.category,
        lat: st.place.lat,
        lng: st.place.lng,
        arrive: toHHMM(st.arrive),
        leave: toHHMM(st.leave),
        travel_min_from_prev: st.travel,
        price_per_person: st.place.price_per_person,
        alcohol_free_ok: st.place.alcohol_free_ok,
        has_na_menu: st.place.has_na_menu,
        requires_reservation: st.place.requires_reservation,
        deal_id: null, // TODO: deals 테이블 생기면 place_id로 조회해서 연결
      })),
      return_trip: station
        ? { station: station.name, walk_min: c.back, arrive: toHHMM(last.leave + c.back) }
        : null,
    };
  });

  return { end_by: toHHMM(endBy), last_train: lastTrain, courses };
}
