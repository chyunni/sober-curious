import type { Place } from "@/lib/course";

export type Venue = Place & {
  address: string;
  description: string;
  image_url?: string;
  reservation_url?: string | null;
};
export const categories: Record<string, string> = {
  sports: "스포츠",
  hobby: "취미",
  exhibition: "전시",
  night_view: "야경",
  show: "공연",
  cafe: "카페",
};
export const price = (n: number) =>
  n === 0 ? "무료" : n == null ? "가격 미등록" : n.toLocaleString("ko-KR") + "원";
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function clock(m: number) {
  return [Math.floor(m / 60) % 24, m % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
export function hours(p: Venue) {
  if (p.open_min == null || p.close_min == null) return "시간 미등록";
  return clock(p.open_min) + " – " + (p.close_min >= 1440 ? "익일 " : "") + clock(p.close_min);
}

export function alcoholLabel(p: Pick<Place, "has_na_menu" | "alcohol_free_ok">) {
  if (p.has_na_menu) return "무알콜 메뉴 제공";
  return p.alcohol_free_ok ? "술 없이 즐기는 활동" : "메뉴 확인 필요";
}

export function stay(arrive: string, leave: string) {
  const duration = (minutes(leave) - minutes(arrive) + 1440) % 1440;
  return arrive + "–" + (leave < arrive ? "익일 " : "") + leave + " · " + duration + "분";
}

const paths = {
  home: "M3 11 12 3l9 8M5 10v11h14V10",
  pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  moon: "M21 15A9 9 0 0 1 9 3a9 9 0 1 0 12 12Z",
  ticket: "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4Z",
  my: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 8 0 0 1 16 0",
  train: "M5 6Q5 3 8 3h8q3 0 3 3v9q0 2-3 2H8q-3 0-3-2ZM5 11h14M9 17l-2 4m8-4 2 4",
  back: "M15 6l-6 6 6 6",
  share: "M12 15V2m-5 5 5-5 5 5M5 13v8h14v-8",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
};
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
