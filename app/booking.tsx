import { useRef, useState } from "react";
import type { Course } from "@/lib/course";
import { Icon, price, stay } from "./ui";
import {
  type Deal,
  type Program,
  type Product,
  dateLabel,
  timeLabel,
  dayLabel,
  disclaimer,
  useResource,
} from "./offers";

export type Receipt = {
  id: string;
  kind: "program" | "deal";
  product: Product;
  party: number;
  amount: number;
};
type Save = (receipt: Receipt) => void;

function Back({ to, title }: { to: string; title: string }) {
  return (
    <header>
      <a
        className="flex items-center gap-2"
        aria-label={"뒤로 · " + title}
        href={to === "partner" ? "/partner#status" : "#" + to}
      >
        <Icon name="back" />
        {title}
      </a>
    </header>
  );
}

function Waiting({ failed, retry }: { failed?: boolean; retry: () => void }) {
  return failed ? (
    <div role="alert">
      정보를 불러오지 못했어요.{" "}
      <button className="chip" onClick={retry}>
        다시 시도
      </button>
    </div>
  ) : (
    <p role="status">불러오는 중…</p>
  );
}

function Progress({ item }: { item: Program }) {
  const confirmed = item.status === "confirmed";
  const label = confirmed
    ? "개설 확정"
    : item.can_reserve
      ? item.min_participants - item.reserved_count + "명 더 모이면 확정"
      : "미확정";
  return (
    <div className="stack !gap-2">
      <div className="flex items-center justify-between gap-2">
        <small>
          {item.reserved_count} / 최소 {item.min_participants}명
        </small>
        <span className={"badge " + (confirmed ? "mint" : "amber")}>{label}</span>
      </div>
      <progress
        aria-label="개설 인원 달성률"
        className={confirmed ? "confirmed" : ""}
        value={Math.min(item.reserved_count, item.min_participants)}
        max={item.min_participants}
      />
    </div>
  );
}

function Programs() {
  const state = useResource<{ items: Program[] }>("programs");
  const [tag, setTag] = useState("전체");
  const filters: Record<string, (item: Program) => boolean> = {
    전체: () => true,
    "모집 중": (p) => p.status === "recruiting" && p.can_reserve,
    "개설 확정": (p) => p.status === "confirmed",
    "기업 후원": (p) => !!p.sponsor_name,
  };
  const list = state.data?.items.filter(filters[tag]);
  return (
    <div className="stack">
      <header>소버 나이트</header>
      <section>
        <p>최소 인원이 모이면 개설이 확정돼요.</p>
        <small>{disclaimer}</small>
      </section>
      <div className="chips">
        {Object.keys(filters).map((t) => (
          <button key={t} aria-pressed={tag === t} onClick={() => setTag(t)}>
            {t}
          </button>
        ))}
      </div>
      {!list ? (
        <Waiting {...state} />
      ) : !list.length ? (
        <p>조건에 맞는 프로그램이 없어요.</p>
      ) : (
        <div className="program-list grid gap-4 md:grid-cols-2">
          {list.map((p) => (
            <a className="stack card !gap-3" key={p.id} href={"#program/" + p.id}>
              {list.length === 1 && /LP/i.test(p.title) && (
                <div aria-hidden className="album">
                  <div className="record" />
                </div>
              )}
              <div className="stack !gap-2">
                <small>
                  청년 크루 {p.crew_name}
                  {p.sponsor_name && " · " + p.sponsor_name + " 후원"}
                </small>
                <b>{p.title}</b>
                <div className="text-sm text-[#a3a9b8]">
                  {dateLabel(p)} · {p.place_name}
                </div>
              </div>
              <div className="stack">
                <Progress item={p} />
                <div className="flex items-center justify-between">
                  1인 {price(p.price_per_person)}
                  <span className="primary !flex-none !min-h-9 px-3 text-sm">
                    {p.can_reserve ? "사전예약" : "마감 · 상세"}
                  </span>
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-right text-sm">
      <span className="shrink-0 text-[#a3a9b8]">{label}</span>
      {children}
    </div>
  );
}

function Checkout({ item, save, reload }: { item: Deal | Program; save: Save; reload: () => void }) {
  const [party, setParty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const deal = "sale_price" in item;
  const kind = deal ? "deal" : "program";
  const amount = (deal ? item.sale_price : item.price_per_person) * party;

  async function reserve() {
    if (lock.current) return;
    const source = location.hash;
    lock.current = true;
    setBusy(true);
    setError("");
    // 네트워크 재시도와 새로고침 시 같은 신청 ID를 사용한다.
    const key = ["pending", kind, item.id, party].join(":");
    try {
      const request_id = sessionStorage.getItem(key) ?? crypto.randomUUID();
      sessionStorage.setItem(key, request_id);
      const res = await fetch("/api/" + kind + "-reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id,
          party_size: party,
          ...(deal ? { deal_id: item.id, mock_success: true } : { program_id: item.id }),
        }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status < 500) sessionStorage.removeItem(key);
        setError(data.message || "예약할 수 없어요.");
        return;
      }
      if (deal && data.payment_status !== "mock_paid") {
        sessionStorage.removeItem(key);
        setError("모의 결제가 실패했어요.");
        return;
      }
      const receipt: Receipt = {
        id: data.id,
        kind,
        product: item,
        party: data.party_size,
        amount: deal ? data.payment_amount : data.total_amount,
      };
      save(receipt);
      sessionStorage.setItem("receipt:" + data.id, JSON.stringify(receipt));
      sessionStorage.removeItem(key);
      if (location.hash === source) location.replace("#complete/" + data.id + "/" + kind);
    } catch {
      setError("예약 결과를 확인하지 못했어요. 같은 인원으로 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <div className="stack">
      <div className="card flex items-center justify-between">
        인원
        <div className="flex items-center gap-3">
          <button
            className="step"
            aria-label="예약 인원 줄이기"
            disabled={busy || party <= 1}
            onClick={() => setParty(party - 1)}
          >
            −
          </button>
          {party}명
          <button
            className="step"
            aria-label="예약 인원 늘리기"
            disabled={busy || party >= item.remaining}
            onClick={() => setParty(party + 1)}
          >
            ＋
          </button>
        </div>
      </div>
      {deal && (
        <section className="card stack !gap-3">
          <Info label={price(item.original_price) + " × " + party + "명"}>
            {price(item.original_price * party)}
          </Info>
          <Info label={item.discount_percent + "% 할인"}>
            <strong>−{price(item.original_price * party - amount)}</strong>
          </Info>
          <div className="flex justify-between border-t border-white/10 pt-3">
            <b>모의 결제</b>
            <b className="font-mono">{price(amount)}</b>
          </div>
        </section>
      )}
      {(deal || !item.description.includes("발표용 가상 상품")) && <small>{disclaimer}</small>}
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="chip" onClick={reload}>
            잔여석 확인
          </button>
        </p>
      )}
      <button
        className="primary"
        disabled={busy || !item.can_reserve || party > item.remaining}
        onClick={reserve}
      >
        {busy
          ? "예약 처리 중…"
          : !item.can_reserve
            ? "예약 마감"
            : price(amount) + (deal ? " 모의 결제" : " 사전예약")}
      </button>
    </div>
  );
}

function ProgramDetail({ id, save, origin }: { id: string; save: Save; origin: string }) {
  const state = useResource<Program>("programs/" + id);
  const p = state.data;
  return (
    <div className="stack">
      <Back to={origin || "programs"} title="소버 나이트" />
      {!p ? (
        <Waiting {...state} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="stack">
            <div className="hero max-md:!aspect-[2.7]">
              <div className="record" aria-hidden />
            </div>
            <div>
              <small>청년 크루 {p.crew_name}</small>
              <h1 className="!text-[22px]">{p.title}</h1>
            </div>
            <div className="stack card !gap-2">
              <Info label="일시">{dateLabel(p)}</Info>
              <Info label="장소">{p.place_name}</Info>
              <Info label="1인 참가비">{price(p.price_per_person)}</Info>
              <Info label="정원">
                최소 {p.min_participants}명 · 최대 {p.capacity}명
              </Info>
            </div>
          </div>
          <div className="stack">
            <div className="card">
              <Progress item={p} />
              <small>잔여 {p.remaining}자리 · 최소 인원을 채우면 자동으로 개설돼요.</small>
            </div>
            <p>{p.description}</p>
            <Checkout item={p} save={save} reload={state.retry} />
          </div>
        </div>
      )}
    </div>
  );
}

function Deals({
  id,
  save,
  origin,
  course,
}: {
  id: string;
  save: Save;
  origin: string;
  course?: Course;
}) {
  const list = useResource<{ items: Deal[] }>("deals");
  const [choice, setChoice] = useState(Number(id));
  const items = list.data?.items;
  // 개별 회차 링크는 목록 필터와 관계없이 상세 API로 검증한다.
  const direct = useResource<Deal>(
    id && items && !items.some((d) => d.id === Number(id)) ? "deals/" + id : "",
  );
  const item =
    items?.find((d) => d.id === choice) ??
    (id ? direct.data : (items?.find((d) => d.can_reserve) ?? items?.[0]));
  const stop = course?.stops.find((s) => s.place_id === item?.place_id);
  const group = items?.filter((d) => d.title === item?.title && d.place_id === item?.place_id) ?? [];
  const slots = group.length ? group : item ? [item] : [];
  const days = Array.from(new Set(slots.map((d) => d.starts_at.slice(0, 10))));
  const day = item?.starts_at.slice(0, 10) ?? "";
  return (
    <div className="stack">
      <Back to={origin || (id ? "deals" : "home")} title="할인 예약" />
      {!items ? (
        <Waiting {...list} />
      ) : !item ? (
        id ? (
          <Waiting {...direct} />
        ) : (
          <p>등록된 할인 상품이 없어요.</p>
        )
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="stack">
            <div className="card">
              <b>{item.place_name}</b>
              <p>{item.title}</p>
              {items.length > 1 && (
                <select
                  className="mt-2 w-full"
                  aria-label="할인 상품"
                  value={item.id}
                  onChange={(e) => setChoice(Number(e.target.value))}
                >
                  {(!items.some((d) => d.id === item.id) ? [item, ...items] : items).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} · {d.place_name} · {dateLabel(d)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <section>
              <h2>날짜</h2>
              <div className="chips">
                {days.map((date) => (
                  <button
                    key={date}
                    aria-pressed={day === date}
                    onClick={() =>
                      setChoice(group.find((d) => d.starts_at.startsWith(date))?.id ?? item.id)
                    }
                  >
                    {dayLabel(date)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h2>할인 상품 이용 시간</h2>
              <div className="chips">
                {slots
                  .filter((d) => d.starts_at.startsWith(day))
                  .map((d) => (
                    <button
                      className="!flex-col !py-3"
                      key={d.id}
                      aria-pressed={item.id === d.id}
                      onClick={() => setChoice(d.id)}
                    >
                      <span className="font-mono">{timeLabel(d)}</span>
                      {d.discount_percent}%<small>{d.can_reserve ? d.remaining + "자리" : "마감"}</small>
                    </button>
                  ))}
              </div>
            </section>
          </div>
          <div className="stack">
            {stop && (
              <div className="card">
                <b>추천 코스 체류 {stay(stop.arrive, stop.leave)}</b>
                <p>
                  할인은 선택한 상품 시간에만 적용돼요. 예약해도 코스 일정과 예상 비용은 바뀌지 않아요.
                </p>
              </div>
            )}
            <Checkout
              key={item.id}
              item={item}
              save={save}
              reload={() => {
                list.retry();
                direct.retry();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Complete({ receipt: r, course }: { receipt: Receipt; course?: Course }) {
  const program = r.kind === "program";
  const state = useResource<Program | Deal>(r.kind + "s/" + r.product.id);
  const updated = state.data;
  const stop = course?.stops.find((s) => s.place_id === r.product.place_id);
  const next = !program && stop && course?.stops[stop.order];
  return (
    <section className="stack mx-auto max-w-md pt-12">
      <div className="num !size-16 !text-3xl">✓</div>
      <h1>{program ? "사전예약했어요" : "예약했어요"}</h1>
      <div>
        {r.product.title}
        <p>
          {r.product.place_name} · {dateLabel(r.product)} · {r.party}명
        </p>
      </div>
      <div className="stack card">
        <Info label={program ? "참가 예정 금액" : "모의 결제 금액"}>{price(r.amount)}</Info>
        {updated ? (
          <>
            {"status" in updated && <Progress item={updated} />}
            <Info label="잔여 인원">{updated.remaining}명</Info>
          </>
        ) : (
          <Waiting {...state} />
        )}
      </div>
      {next && (
        <div className="card">
          <small>원래 추천 코스의 다음 장소 · 예약과 별도</small>
          {next.name} · {next.arrive}
        </div>
      )}
      <small>{disclaimer}</small>
      <div className="flex gap-2">
        <a className="secondary" href={program ? "#programs" : "#deals"}>
          {program ? "프로그램" : "할인 상품"}
        </a>
        <a className="primary" href={course ? "#result" : "#home"}>
          {course ? "코스 보기" : "2차 찾기"}
        </a>
      </div>
    </section>
  );
}

function readReceipt(id: string): Receipt | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem("receipt:" + id) ?? "null");
    return saved?.id === id && saved.product?.starts_at && saved.product.ends_at ? saved : null;
  } catch {
    return null;
  }
}

export function Booking({
  origin,
  route,
  id,
  receipt,
  save,
  course,
}: {
  origin: string;
  route: string;
  id: string;
  receipt?: Receipt;
  save: Save;
  course?: Course;
}) {
  if (route === "programs") return <Programs />;
  if (route === "complete") {
    const saved = receipt?.id === id ? receipt : readReceipt(id);
    return saved ? (
      <Complete receipt={saved} course={course} />
    ) : (
      <Back to="home" title="이 탭에 예약 내역이 없어요" />
    );
  }
  if (id && !/^[1-9]\d*$/.test(id)) return <Back to="home" title="잘못된 상품 번호예요" />;
  if (route === "program")
    return id ? <ProgramDetail id={id} origin={origin} save={save} /> : <Programs />;
  return <Deals id={id} origin={origin} course={course} save={save} />;
}
