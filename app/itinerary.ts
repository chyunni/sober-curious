import type { Course, CourseResponse } from "@/lib/course";
import type { Deal, Product } from "./offers";
import { minutes } from "./ui";

export type Schedule = {
  date: string;
  paid?: PaidDeal[];
  visit?: { course: Course; start: string; party: number };
};

type PaidDeal = { product: Deal; party: number; amount: number };

// 입력 화면에서 조건을 바꿔도 이미 추천받은 코스의 날짜와 인원은 유지한다.
export type Plan = {
  response: CourseResponse;
  index: number;
  date: string;
  start: string;
  party: number;
  summary: string;
  paid: (PaidDeal & { id: string })[];
};

export function timetable(date: string) {
  const day = new Date(date).getUTCDay();
  if (day === 6) return { key: "sat", label: "토요일" } as const;
  if (day === 0) return { key: "holiday", label: "일요일" } as const;
  return { key: "weekday", label: "평일" } as const;
}

export const trainNote =
  "보유한 요일별 시간표 기준이에요. 공휴일·임시 변경과 실시간 운행은 반영하지 않아요.";

export function elapsed(from: string, to: string) {
  return (minutes(to) - minutes(from) + 1440) % 1440;
}

export function courseSchedule(plan: Plan): Schedule {
  const { date, start, party, response, index, paid } = plan;
  return { date, visit: { course: response.courses[index], start, party }, paid };
}

export function chronological(a: Product, b: Product) {
  return Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id - b.id;
}

export function prioritize<T extends Product>(items: T[], { date }: Schedule) {
  return [...items].sort(
    (a, b) =>
      Number(b.starts_at.startsWith(date)) - Number(a.starts_at.startsWith(date)) ||
      Number(b.can_reserve) - Number(a.can_reserve) ||
      chronological(a, b),
  );
}

// 결제 후 잔여석이 변해도 적용 금액은 유지되므로 시간·단가와 판매 상태를 따로 확인한다.
function matchesStop(product: Deal, { date, visit }: Schedule) {
  const stop = visit?.course.stops.find((s) => s.place_id === product.place_id);
  if (!visit || !stop || stop.price_per_person !== product.original_price) return false;
  const departure = Date.parse(date + "T" + visit.start + ":00+09:00");
  const arrival = departure + elapsed(visit.start, stop.arrive) * 60000;
  const leave = arrival + elapsed(stop.arrive, stop.leave) * 60000;
  return Date.parse(product.starts_at) === arrival && Date.parse(product.ends_at) === leave;
}

// 이전 링크로 다시 들어와도 현재 코스의 회차와 이미 적용한 할인을 확인한다.
export function courseOfferIssue(product: Deal, schedule: Schedule) {
  if (!schedule.visit) return;
  if (!matchesStop(product, schedule)) return "현재 코스의 일정이나 가격과 맞지 않는 상품이에요.";
  if (schedule.paid?.some((p) => p.product.place_id === product.place_id && saving(p, schedule) > 0))
    return "이 장소의 할인은 이미 코스에 반영됐어요.";
}

export function courseDeals(items: Deal[], schedule: Schedule) {
  const { visit } = schedule;
  if (!visit) return [];
  return items
    .filter((d) => d.can_reserve && d.remaining >= visit.party && !courseOfferIssue(d, schedule))
    .sort((a, b) => a.sale_price - b.sale_price || b.remaining - a.remaining || a.id - b.id);
}

// 체류 전체를 대체하고 단가와 인원이 일치하는 결제만 장소당 한 번 반영한다.
export function saving({ product, party, amount }: PaidDeal, schedule: Schedule) {
  const visit = schedule.visit;
  if (
    !visit ||
    party !== visit.party ||
    amount !== party * product.sale_price ||
    !matchesStop(product, schedule)
  )
    return 0;
  return product.original_price * party - amount;
}

export function estimate(plan: Plan) {
  const course = plan.response.courses[plan.index];
  const schedule = courseSchedule(plan);
  const savings = new Map<number, number>();
  for (const booking of plan.paid) {
    const discount = saving(booking, schedule);
    if (discount > 0) savings.set(booking.product.place_id, discount);
  }
  const before = course.total_price_per_person * plan.party;
  const discount = [...savings.values()].reduce((sum, n) => sum + n, 0);
  return { before, discount, after: before - discount };
}
