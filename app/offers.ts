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

export const dateLabel = (item: Product) =>
  item.starts_at.slice(5, 10).replace("-", "/") +
  " · " +
  item.starts_at.slice(11, 16) +
  "–" +
  item.ends_at.slice(11, 16);
export const disclaimer = "발표용 가상 상품 · 실제 제휴, 이용 및 결제는 없습니다.";
