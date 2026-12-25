import { useRef, useState } from "react";
import {
  chronological,
  courseDeals,
  courseOfferIssue,
  prioritize,
  saving,
  type Schedule,
  type Plan,
} from "./itinerary";
import CourseCost from "./course-cost";
import { DealPrice } from "./deal-card";
import { Icon, price } from "./ui";
import {
  type Deal,
  type Program,
  dateLabel,
  timeLabel,
  dayLabel,
  disclaimer,
  useResource,
} from "./offers";

export type Receipt = {
  id: string;
  kind: "program" | "deal";
  product: Program | Deal;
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

function ProgramPoster({ item }: { item: Program }) {
  const subject = item.title + " " + item.description;
  const theme = /LP|음악|바이닐/i.test(subject)
    ? "music"
    : /드로잉|창작|그림/.test(subject)
      ? "art"
      : /러닝|운동|달리기/.test(subject)
        ? "run"
        : "night";
  return (
    <div className={"poster " + theme}>
      <div className="poster-art" aria-hidden>
        {theme === "music" ? (
          <div className="record" />
        ) : theme === "art" ? (
          <svg viewBox="0 0 120 100">
            <circle cx="70" cy="38" r="33" fill="#ffa987" />
            <path d="M9 90Q38 18 59 68L84 45 113 90Z" fill="#b49ddf" />
            <path d="M5 78Q29 12 59 59T112 24" fill="none" stroke="#ffefd6" strokeWidth="5" />
          </svg>
        ) : theme === "run" ? (
          <svg viewBox="0 0 120 100">
            <circle cx="82" cy="40" r="29" fill="#d3f182" />
            <path
              d="M-8 92Q104 64 48 10M23 97Q118 60 55 10M56 101Q132 57 62 10"
              fill="none"
              stroke="#69ccc3"
              strokeWidth="4"
            />
          </svg>
        ) : (
          <Icon name="moon" size={80} />
        )}
      </div>
      <span>프로그램 일러스트</span>
    </div>
  );
}

function Hosts({ item }: { item: Program }) {
  return (
    <div>
      <small>운영 상인 · {item.merchant_name}</small>
      <small>청년 크루 · {item.crew_name}</small>
      <small>{item.sponsor_name ? "가상 기업 후원 · " + item.sponsor_name : "기업 후원 없음"}</small>
    </div>
  );
}

function Progress({ item: p }: { item: Program }) {
  const confirmed = p.status === "confirmed";
  const full = p.remaining === 0;
  const label = full
    ? "정원 마감"
    : !p.can_reserve
      ? "접수 마감"
      : confirmed
        ? "✓ 개설 확정"
        : "모집 중";
  return (
    <div className="stack !gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={"badge " + (p.can_reserve ? (confirmed ? "mint" : "amber") : "")}>{label}</span>
        <b className="text-sm">잔여 {p.remaining}석</b>
      </div>
      <div className="text-sm">
        신청 {p.reserved_count}명 · 최대 정원 {p.capacity}명
      </div>
      <small>
        개설 기준 · 최소 {p.min_participants}명 중 {Math.min(p.reserved_count, p.min_participants)}명
        충족
      </small>
      <progress
        aria-label="최소 모집 인원 충족률"
        className={confirmed ? "confirmed" : ""}
        value={Math.min(p.reserved_count, p.min_participants)}
        max={p.min_participants}
      />
      {!confirmed && p.can_reserve && (
        <small className="!text-[#e9b872]">
          {p.min_participants - p.reserved_count}명 더 모이면 개설이 확정돼요.
        </small>
      )}
    </div>
  );
}

function Programs({ date }: { date: string }) {
  const state = useResource<{ items: Program[] }>("programs");
  const [tag, setTag] = useState("전체");
  const filters: Record<string, (item: Program) => boolean> = {
    전체: () => true,
    "모집 중": (p) => p.status === "recruiting" && p.can_reserve,
    "개설 확정": (p) => p.status === "confirmed" && p.can_reserve,
    "정원 마감": (p) => p.remaining === 0,
    "기업 후원": (p) => !!p.sponsor_name,
  };
  const list = state.data && prioritize(state.data.items.filter(filters[tag]), { date });
  return (
    <div className="stack">
      <header>소버 나이트</header>
      <section>
        <p>상인과 청년 크루가 함께 여는 야간 문화 프로그램이에요. 최소 인원이 모이면 개설이 확정돼요.</p>
        <small>{dayLabel(date)} 행사 우선 · 추천 코스와 별도로 신청해요.</small>
        <small>{disclaimer}</small>
      </section>
      <div className="chips program-filters">
        {Object.keys(filters).map((t) => (
          <button key={t} aria-pressed={tag === t} onClick={() => setTag(t)}>
            {t}
          </button>
        ))}
      </div>
      {!list ? (
        <Waiting {...state} />
      ) : !list.length ? (
        <p>조건에 맞는 소버 나이트가 없어요.</p>
      ) : (
        <div className="program-list grid gap-4 md:grid-cols-2">
          {list.map((p) => (
            <a className="stack card !gap-3" key={p.id} href={"#program/" + p.id}>
              <ProgramPoster item={p} />
              <div className="stack !gap-2">
                <b>{p.title}</b>
                <Hosts item={p} />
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

function Checkout({
  item,
  save,
  reload,
  schedule,
  party,
  setParty,
  onBusyChange,
}: {
  onBusyChange?: (busy: boolean) => void;
  party: number;
  setParty: (party: number) => void;
  schedule?: Schedule;
  item: Deal | Program;
  save: Save;
  reload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const deal = "sale_price" in item;
  const kind = deal ? "deal" : "program";
  const amount = (deal ? item.sale_price : item.price_per_person) * party;

  async function reserve() {
    if (lock.current || !item.can_reserve || party > item.remaining) return;
    const source = location.hash;
    lock.current = true;
    setBusy(true);
    onBusyChange?.(true);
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
      onBusyChange?.(false);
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
          <span aria-live="polite">{party}명</span>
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
      {party > item.remaining ? (
        <p role="alert">
          잔여 {item.remaining}석으로 {party}명은 예약할 수 없어요. 인원이나 상품을 확인해 주세요.
        </p>
      ) : (
        deal &&
        schedule?.visit && (
          <small aria-live="polite">
            {saving({ product: item, party, amount }, schedule) > 0 && item.can_reserve
              ? "모의 결제 후 코스 예상 비용에 할인이 반영돼요."
              : "코스 인원 " + schedule.visit.party + "명과 조건이 일치해야 코스 비용에 반영돼요."}
          </small>
        )
      )}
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
  const [party, setParty] = useState(1);
  return (
    <div className="stack">
      <Back to={origin || "programs"} title="소버 나이트" />
      {!p ? (
        <Waiting {...state} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="stack">
            <ProgramPoster item={p} />
            <div>
              <h1 className="!text-[22px]">{p.title}</h1>
              <Hosts item={p} />
            </div>
            <div className="stack card !gap-2">
              <Info label="일시">{dateLabel(p)}</Info>
              <Info label="장소">{p.place_name}</Info>
              <Info label="1인 참가비">{price(p.price_per_person)}</Info>
            </div>
          </div>
          <div className="stack">
            <div className="card">
              <Progress item={p} />
            </div>
            <p>{p.description}</p>
            <small>소버 나이트 신청은 추천 코스의 일정과 금액에 포함되지 않아요.</small>
            <Checkout party={party} setParty={setParty} item={p} save={save} reload={state.retry} />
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
  schedule,
}: {
  id: string;
  save: Save;
  origin: string;
  schedule: Schedule;
}) {
  const list = useResource<{ items: Deal[] }>("deals");
  const [choice, setChoice] = useState(Number(id));
  const [locked, setLocked] = useState(false);
  const [party, setParty] = useState(schedule.visit?.party ?? 1);
  const items = list.data?.items;
  const direct = useResource<Deal>(
    id && items && !items.some((d) => d.id === Number(id)) ? "deals/" + id : "",
  );
  const ordered = items ? [...items].sort(chronological) : [];
  // 코스에서 선택한 회차는 재조회 사이에 매진돼도 다른 회차로 바꾸지 않는다.
  const item = choice
    ? (ordered.find((d) => d.id === choice) ?? direct.data)
    : (ordered.find((d) => d.can_reserve && d.starts_at.startsWith(schedule.date)) ??
      ordered.find((d) => d.can_reserve) ??
      ordered[0]);
  const issue = item && courseOfferIssue(item, schedule);
  const options = schedule.visit ? courseDeals(ordered, schedule).sort(chronological) : ordered;
  if (item && !options.some((d) => d.id === item.id)) {
    options.push(item);
    options.sort(chronological);
  }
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
      ) : issue ? (
        <section className="stack">
          <p role="alert">{issue}</p>
          <a className="secondary" href="#result">
            추천 코스로 돌아가기
          </a>
        </section>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="stack">
            {options.length > 1 && (
              <label className="deal-picker">
                할인 상품
                <select
                  aria-label="할인 상품"
                  disabled={locked}
                  value={item.id}
                  onChange={(e) => setChoice(Number(e.target.value))}
                >
                  {options.map((d) => (
                    <option value={d.id} key={d.id}>
                      {dayLabel(d.starts_at).slice(5)} {timeLabel(d)} · {d.place_name} · {d.title} ·{" "}
                      {d.discount_percent}%{d.can_reserve ? "" : " (마감)"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="card">
              <h2>{item.place_name}</h2>
              <p>{item.title}</p>
              <DealPrice item={item} />
              <small>
                이용 {dateLabel(item)} · {item.can_reserve ? "잔여 " + item.remaining + "석" : "마감"}
              </small>
            </div>
          </section>
          <Checkout
            key={item.id}
            item={item}
            save={save}
            party={party}
            setParty={setParty}
            onBusyChange={setLocked}
            schedule={schedule}
            reload={() => {
              list.retry();
              direct.retry();
            }}
          />
        </div>
      )}
    </div>
  );
}

function Complete({ receipt: r, plan }: { receipt: Receipt; plan?: Plan }) {
  const program = r.kind === "program";
  const state = useResource<Program | Deal>(r.kind + "s/" + r.product.id);
  const updated = state.data;
  const course = plan?.response.courses[plan.index];
  const paid = plan?.paid.find((item) => item.id === r.id);
  const applies =
    plan &&
    course &&
    paid &&
    saving(paid, { date: plan.date, visit: { course, start: plan.start, party: plan.party } }) > 0;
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
      {plan &&
        (applies ? (
          <CourseCost plan={plan} />
        ) : (
          <p>
            {program
              ? "소버 나이트는 추천 코스에 자동으로 추가되지 않아요."
              : "이 예약은 코스 예상 비용에 반영되지 않아요."}
          </p>
        ))}
      <small>{disclaimer}</small>
      <div className="flex gap-2">
        <a className="secondary" href={program ? "#programs" : "#deals"}>
          {program ? "소버 나이트" : "할인 예약"}
        </a>
        <a className="primary" href={course ? "#result" : "#home"}>
          {course ? "추천 코스로 돌아가기" : "코스 추천"}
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
  plan,
  schedule,
}: {
  origin: string;
  route: string;
  id: string;
  receipt?: Receipt;
  save: Save;
  plan?: Plan;
  schedule: Schedule;
}) {
  if (route === "programs") return <Programs date={schedule.date} />;
  if (route === "complete") {
    const saved = receipt?.id === id ? receipt : readReceipt(id);
    return saved ? (
      <Complete receipt={saved} plan={plan} />
    ) : (
      <Back to="home" title="이 탭에 예약 내역이 없어요" />
    );
  }
  if (id && !/^[1-9]\d*$/.test(id)) return <Back to="home" title="잘못된 상품 번호예요" />;
  if (route === "program")
    return id ? (
      <ProgramDetail id={id} origin={origin} save={save} />
    ) : (
      <Programs date={schedule.date} />
    );
  return <Deals id={id} origin={origin} schedule={schedule} save={save} />;
}
