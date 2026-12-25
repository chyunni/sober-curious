"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import stations from "@/data/processed/stations.json";
import { courseSchedule, timetable, trainNote, saving, type Plan } from "./itinerary";
import { Icon, minutes, price, type Venue } from "./ui";
import { dayLabel, useResource } from "./offers";
import Result from "./result";
import { Explore, Detail } from "./venues";
import { Booking, type Receipt } from "./booking";

const tags = {
  active: "활동적",
  calm: "차분",
  music: "음악",
  art: "아트",
  talk: "대화",
  new: "이색체험",
};
const tabs = ["코스 추천", "장소 탐색", "소버 나이트", "할인 예약"];
const icons = ["home", "pin", "moon", "ticket"] as const;

function subscribe(update: () => void) {
  const changed = () => {
    document.querySelector(".user-scroll")?.scrollTo(0, 0);
    update();
  };
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}
function go(route: string) {
  location.hash = route;
}

function todayInSeoul() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
}
function previousPlan(): Plan | undefined {
  if (typeof window === "undefined" || !location.hash || location.hash === "#home") return;
  try {
    const saved = JSON.parse(sessionStorage.getItem("selected-course") ?? "null");
    if (saved?.response?.courses?.[saved.index] && Array.isArray(saved.paid)) return saved;
  } catch {
    return;
  }
}

export default function Page() {
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash.slice(1),
    () => "",
  );
  const [origin, setOrigin] = useState(0);
  const [station, setStation] = useState(0);
  const [time, setTime] = useState("20:30");
  const [party, setParty] = useState(2);
  const [selected, setSelected] = useState(["music", "calm"]);
  const [budget, setBudget] = useState(30000);
  const [train, setTrain] = useState(true);
  const [dry, setDry] = useState(true);
  const [plan, setPlan] = useState<Plan | undefined>(previousPlan);
  const today = useSyncExternalStore(subscribe, todayInSeoul, () => "");
  const [chosen, setChosen] = useState<string>();
  const defaultDate = today > "2026-12-28" ? today : "2026-12-28";
  const date = chosen ?? (today && plan && plan.date >= today ? plan.date : defaultDate);
  const day = timetable(date);
  function remember(next: Plan) {
    setPlan(next);
    try {
      sessionStorage.setItem("selected-course", JSON.stringify(next));
    } catch {
      /* 탭 저장이 제한되어도 화면 내 이동은 유지 */
    }
  }
  const [receipt, setReceipt] = useState<Receipt>();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { data: catalog, failed, retry } = useResource<{ items: Venue[]; source: string }>("places");
  const request = useRef<AbortController | null>(null);
  const [filter, setFilter] = useState({ dry: true, category: "", search: "", offer: "" });

  const dest = stations[station];
  const last = dest[`last_train_${day.key}`];
  const gap = !time ? 0 : minutes(last) - minutes(time);
  const course = plan?.response.courses[plan.index];
  const [route, rawId, ...back] = hash.split("/");
  const from = back[0];
  // 지도 자체와 중첩된 장소 상세 링크도 동일한 추천 스냅샷을 사용한다.
  const sourceRoute = route === "place" || route === "deals" ? back.at(-1) : route;
  const linked = sourceRoute === "route" || sourceRoute === "result";
  const schedule = useMemo(
    () => (linked && plan ? courseSchedule(plan) : { date }),
    [linked, plan, date],
  );
  const inMap = route === "map" || route === "route";
  const detail = route === "place";
  const result = route === "result" && plan && course;
  const mapTab = inMap || (detail && from !== "result");
  const booking = ["programs", "program", "deals", "complete"].includes(route);
  const active = booking
    ? route.startsWith("program") || (route === "complete" && from === "program")
      ? 2
      : 3
    : Number(mapTab);
  const venue = catalog?.items.find((p) => p.id === Number(rawId));
  const routePlaces = course?.stops.flatMap(
    (s) => catalog?.items.filter((p) => p.id === s.place_id) ?? [],
  );
  const source = <small>장소 출처 · {catalog?.source}</small>;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const controller = new AbortController();
    request.current = controller;
    const cancel = () => controller.abort();
    window.addEventListener("hashchange", cancel, { once: true });
    setPending(true);
    setError("");
    try {
      const { lat, lng } = stations[origin];
      const r = await fetch("/api/course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: { lat, lng },
          start_time: time,
          day: day.key,
          party_size: party,
          budget_per_person: budget,
          tags: selected,
          alcohol_free_only: dry,
          return_station: train ? dest.name : undefined,
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      const data = await r.json();
      if (controller.signal.aborted) return;
      if (!r.ok || !data.courses?.length) {
        setError(data.message || "추천할 코스가 없어요. 시간이나 예산을 조정해 주세요.");
        return;
      }
      remember({
        response: data,
        index: 0,
        date,
        start: time,
        party,
        paid: [],
        summary:
          dayLabel(date) +
          " · " +
          party +
          "명 · 1인 " +
          price(budget) +
          " 이하" +
          (dry ? " · 안 마셔도 OK" : ""),
      });
      setFilter({ dry, category: "", search: "", offer: "" });
      go("result");
    } catch {
      if (!controller.signal.aborted) setError("코스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      window.removeEventListener("hashchange", cancel);
      request.current = null;
      setPending(false);
    }
  }

  return (
    <div className="user-shell">
      <div className="user-scroll">
        <main>
          {booking ? (
            <Booking
              key={hash}
              route={route}
              id={rawId}
              origin={back.join("/")}
              receipt={receipt}
              save={(r) => {
                setReceipt(r);
                if (plan && r.kind === "deal" && "sale_price" in r.product) {
                  const paid = { id: r.id, product: r.product, amount: r.amount, party: r.party };
                  if (saving(paid, schedule) > 0 && !plan.paid.some((p) => p.id === r.id)) {
                    remember({ ...plan, paid: [...plan.paid, paid] });
                  }
                }
              }}
              schedule={schedule}
              plan={plan}
            />
          ) : detail || inMap ? (
            !catalog ? (
              <section role="status">
                {failed ? (
                  <>
                    장소를 불러오지 못했어요.
                    <button className="chip" onClick={retry}>
                      다시 시도
                    </button>
                  </>
                ) : (
                  "장소를 불러오는 중…"
                )}
              </section>
            ) : detail ? (
              <>
                {venue ? (
                  <Detail
                    schedule={schedule}
                    key={venue.id}
                    place={venue}
                    back={() => go(from || "map")}
                    origin={hash}
                  />
                ) : (
                  <div className="stack">
                    <p role="alert">장소를 찾을 수 없어요.</p>
                    <a className="secondary" href="#map">
                      장소 탐색으로 돌아가기
                    </a>
                  </div>
                )}
                {source}
              </>
            ) : (
              <>
                <Explore
                  places={route === "route" && routePlaces ? routePlaces : catalog.items}
                  filter={filter}
                  change={setFilter}
                  schedule={schedule}
                  open={(id) => go("place/" + id + "/" + route)}
                />
                {source}
              </>
            )
          ) : result ? (
            <Result
              plan={plan}
              schedule={schedule}
              choose={(index) => remember({ ...plan, index })}
              map={() => {
                setFilter({ dry: false, category: "", search: "", offer: "" });
                go("route");
              }}
            />
          ) : (
            <>
              <form onSubmit={submit}>
                <fieldset className="stack" disabled={pending}>
                  <header>
                    <b className="brand">
                      <Icon name="moon" size={23} />
                      소버 큐리어스
                    </b>
                    {train && (
                      <span className="badge">
                        <Icon name="train" size={15} />
                        {gap > 0 ? "출발 후 막차까지 " + gap + "분" : "막차 확인"}
                      </span>
                    )}
                  </header>
                  <section className="welcome">
                    <div>
                      <h1>
                        술 없이도 즐거운 밤, <span>성수에서 만나보세요.</span>
                      </h1>
                      <p>
                        취향과 예산에 맞는 야간 여가 코스를 추천해요. <br className="hidden md:block" />
                        성수의 문화 프로그램과 시간대별 할인 혜택도 만나보세요.
                      </p>
                    </div>
                    <Nightscape />
                  </section>
                  <div className="grid gap-4 md:grid-cols-2 md:gap-7">
                    <div className="stack">
                      <section className="card">
                        <label className="row date-row">
                          <span>이용 날짜</span>
                          <input
                            className="course-date"
                            type="date"
                            aria-label="이용 날짜"
                            required
                            min={today}
                            value={date}
                            onChange={(e) => setChosen(e.target.value)}
                          />
                        </label>
                        <div className="row">
                          <label>
                            <small>출발 위치</small>
                            <select
                              aria-label="출발 위치"
                              value={origin}
                              onChange={(e) => setOrigin(+e.target.value)}
                            >
                              {stations.map((s, i) => (
                                <option key={i} value={i}>
                                  {s.name}역
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            <small>출발 시간</small>
                            <input
                              type="time"
                              required
                              value={time}
                              onChange={(e) => setTime(e.target.value)}
                            />
                          </label>
                        </div>
                        <div className="row">
                          인원
                          <div className="flex items-center gap-3">
                            <button
                              className="step"
                              type="button"
                              aria-label="인원 줄이기"
                              disabled={party === 1}
                              onClick={() => setParty(party - 1)}
                            >
                              −
                            </button>
                            {party}명
                            <button
                              className="step"
                              type="button"
                              aria-label="인원 늘리기"
                              onClick={() => setParty(party + 1)}
                            >
                              ＋
                            </button>
                          </div>
                        </div>
                      </section>
                      <section>
                        <h2>
                          관심 활동 <small>여러 개 골라도 돼요</small>
                        </h2>
                        <div className="chips">
                          {Object.entries(tags).map(([key, name]) => (
                            <button
                              type="button"
                              key={key}
                              aria-pressed={selected.includes(key)}
                              onClick={() =>
                                setSelected(
                                  selected.includes(key)
                                    ? selected.filter((t) => t !== key)
                                    : [...selected, key],
                                )
                              }
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      </section>
                    </div>
                    <div className="stack">
                      <section>
                        <h2>1인 예산</h2>
                        <div className="chips">
                          {[10000, 30000, 50000].map((n) => (
                            <button
                              type="button"
                              key={n}
                              aria-pressed={budget === n}
                              onClick={() => setBudget(n)}
                            >
                              {n / 10000}만원 이하
                            </button>
                          ))}
                        </div>
                      </section>
                      <div>
                        <div className="row">
                          <div>
                            막차에 맞춰 짜기
                            <small>
                              {day.label} · {dest.line} {last} 기준
                            </small>
                          </div>
                          {train && (
                            <select
                              className="ml-auto"
                              aria-label="귀가역"
                              title="귀가역"
                              value={station}
                              onChange={(e) => setStation(+e.target.value)}
                            >
                              {stations.map((s, i) => (
                                <option key={i} value={i}>
                                  귀가 · {s.name}역
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            role="switch"
                            aria-label="막차에 맞춰 짜기"
                            aria-checked={train}
                            onClick={() => setTrain(!train)}
                          />
                        </div>
                        {train && <small className="train-note">{trainNote}</small>}
                        <div className="row">
                          <div>
                            안 마셔도 OK인 곳만
                            <small>무알콜 메뉴 제공 장소와 술 없이 즐기는 활동 모두 포함</small>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-label="안 마셔도 OK인 곳만"
                            aria-checked={dry}
                            onClick={() => setDry(!dry)}
                          />
                        </div>
                      </div>
                      {error && (
                        <div className="stack">
                          <p role="alert">{error}</p>
                          <a
                            className="secondary"
                            href="#map"
                            onClick={() => setFilter({ dry, category: "", search: "", offer: "" })}
                          >
                            장소 직접 탐색
                          </a>
                        </div>
                      )}
                      <button className="primary" aria-live="polite">
                        {pending ? "코스를 찾고 있어요…" : "맞춤 코스 추천받기"}
                      </button>
                    </div>
                  </div>
                </fieldset>
              </form>
              <section className="shortcuts" aria-label="바로가기">
                <a href="#programs" className="card shortcut">
                  <Icon name="moon" size={24} />
                  <b>
                    소버 나이트 <span>↗</span>
                  </b>
                  <small>함께 즐기는 야간 문화 프로그램에 사전예약해 보세요.</small>
                </a>
                <a href="#deals" className="card shortcut">
                  <Icon name="ticket" size={24} />
                  <b>
                    할인 예약 <span>↗</span>
                  </b>
                  <small>한산한 시간에 이용할 수 있는 할인 상품을 찾아보세요.</small>
                </a>
                <article className="card operator">
                  <b>상인·청년 크루이신가요?</b>
                  <small>할인 상품과 야간 문화 프로그램을 등록해 새로운 고객을 만나보세요.</small>
                  <a href="/partner">
                    야간 콘텐츠 등록 <span aria-hidden>→</span>
                  </a>
                </article>
              </section>
            </>
          )}
        </main>
      </div>
      <nav aria-label="하단 메뉴">
        {tabs.map((label, i) => (
          <button
            key={label}
            title={label}
            aria-current={i === active ? "page" : undefined}
            onClick={() => {
              request.current?.abort();
              go(["home", "map", "programs", "deals"][i]);
              if (i === active) document.querySelector(".user-scroll")?.scrollTo(0, 0);
            }}
          >
            <Icon name={icons[i]} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Nightscape() {
  return (
    <svg className="nightscape" viewBox="0 0 360 150" aria-hidden="true">
      <defs>
        <linearGradient id="city" x2="0" y2="1">
          <stop stopColor="#519988" />
          <stop offset="1" stopColor="#15242c" />
        </linearGradient>
        <pattern id="windows" width="9" height="10" patternUnits="userSpaceOnUse">
          <path stroke="#94e9cd" strokeWidth="2" d="M1 3h3" />
        </pattern>
      </defs>
      <path fill="#91f5d3" d="M255 12a32 32 0 1 0 35 40 34 34 0 0 1-35-40" />
      <path
        stroke="#bcffea"
        strokeLinecap="round"
        d="M135 35v10m-5-5h10m64-25v6m-3-3h6m102 12v10m-5-5h10m-145 14v4m-2-2h4m-87 7v6m-3-3h6"
      />
      <path
        fill="url(#city)"
        d="M34 112V92h33V73h28v27h25V64h21v22h26V71h23V42h12v-7h5v7h10v44h45V72h27v16h24V57h17v55Z"
      />
      <path fill="url(#windows)" opacity=".7" d="M72 78h17v26H72zm122-30h18v44h-18zm72 29h18v22h-18z" />
      <path
        fill="#15212c"
        d="M18 118V99l23-13 22 13v7h37V84l33 15V84l32 15V84l31 15v-8h33V78h20v19h43V83h16v16h34v19Z"
      />
      <g stroke="#78cfbb" fill="none">
        <path d="M8 114h344M51 124h230m31 0h22m-150 9h91m-172 3h26m89 6h38" opacity=".45" />
        <path d="M31 108h302M96 115V75m164 40V75M44 108q32-4 52-29 74 55 164 0 27 25 58 29" />
      </g>
    </svg>
  );
}
