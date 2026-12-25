import { useEffect, useState } from "react";

export type Product = {
  id: number;
  place_id: number;
  place_name: string;
  title: string;
  description: string;
  capacity: number;
  reserved_count: number;
  remaining: number;
  can_reserve: boolean;
  starts_at: string;
  ends_at: string;
};
export type Program = Product & {
  merchant_name: string;
  crew_name: string;
  sponsor_name: string | null;
  min_participants: number;
  price_per_person: number;
  status: "confirmed" | "recruiting";
};
export type Deal = Product & {
  original_price: number;
  sale_price: number;
  discount_percent: number;
};

export function useResource<T>(path: string) {
  const [result, setResult] = useState<{ path: string; data?: T; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetch("/api/" + path, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ path, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ path, failed: true });
      });
    return () => controller.abort();
  }, [path, attempt]);
  return {
    ...(result?.path === path ? result : {}),
    retry: () => {
      setResult(undefined);
      setAttempt((n) => n + 1);
    },
  };
}

// 예약 API는 한국 시간(+09:00)으로 반환한다. 기기 시간대로 재변환하지 않는다.
type Schedule = Pick<Product, "starts_at" | "ends_at">;
export const dayLabel = (date: string) => date.slice(0, 10).replaceAll("-", ".");
export function timeLabel({ starts_at: start, ends_at: end }: Schedule) {
  const next = start.slice(0, 10) === end.slice(0, 10) ? "" : dayLabel(end) + " ";
  return start.slice(11, 16) + "–" + next + end.slice(11, 16);
}
export const dateLabel = (item: Schedule) => dayLabel(item.starts_at) + " · " + timeLabel(item);

export const disclaimer = "가상 상품 · 실제 제휴 및 결제 없음";
