"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import stations from "@/data/processed/stations.json";
import type { CourseResponse } from "@/lib/course";
import { Icon, minutes, price, type Venue } from "./ui";
import { useResource } from "./offers";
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
const tabs = ["2차 찾기", "지도", "프로그램", "예약"];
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
  const [response, setResponse] = useState<CourseResponse>();
  const [index, setIndex] = useState(0);
  const [summary, setSummary] = useState("");
  const [receipt, setReceipt] = useState<Receipt>();
  const [start, setStart] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { data: catalog, failed, retry } = useResource<{ items: Venue[]; source: string }>("places");
  const request = useRef<AbortController | null>(null);
  const [filter, setFilter] = useState({ dry: true, category: "", search: "" });

  const dest = stations[station];
  const last = dest.last_train_weekday;
  const gap = !time ? 0 : minutes(last) - minutes(time);
  const course = response?.courses[index];
  const [route, rawId, from] = hash.split("/");
  const inMap = route === "map" || route === "route";
  const detail = route === "place";
  const result = route === "result" && response && course;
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
      setIndex(0);
      setResponse(data);
      setStart(time);
      setSummary(party + "명 · 1인 " + price(budget) + " 이하" + (dry ? " · 안 마셔도 OK" : ""));
      setFilter({ dry, category: "", search: "" });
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
              origin={hash.split("/").slice(2).join("/")}
              receipt={receipt}
              save={setReceipt}
              course={course}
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
                  <Detail key={venue.id} place={venue} back={() => go(from || "map")} origin={hash} />
                ) : (
                  <div className="stack">
                    <p role="alert">장소를 찾을 수 없어요.</p>
                    <a className="secondary" href="#map">
                      지도에서 다시 찾기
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
                  course={route === "route" && !!course}
                  open={(id) => go("place/" + id + "/" + route)}
                />
                {source}
              </>
            )
          ) : result ? (
            <Result
              data={response}
              index={index}
              choose={setIndex}
              summary={summary}
              start={start}
              map={() => {
                setFilter({ dry: false, category: "", search: "" });
                go("route");
              }}
            />
          ) : (
            <form onSubmit={submit}>
              <fieldset className="stack" disabled={pending}>
                <header>
                  <b>소버 큐리어스</b>
                  {train && (
                    <span className="badge">
                      <Icon name="train" size={15} />
                      {gap > 0
                        ? "출발 → 막차 " + Math.floor(gap / 60) + ":" + String(gap % 60).padStart(2, "0")
                        : "막차 확인"}
                    </span>
                  )}
                </header>
                <section>
                  <h1>
                    저녁 먹고 나서,
                    <br />술 말고 갈 곳
                  </h1>
                  <p>조건을 고르면 시간과 예산에 맞춰 2차 코스를 짜요</p>
                </section>
                <div className="grid gap-4 md:grid-cols-2 md:gap-7">
                  <div className="stack">
                    <section className="card">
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
                        하고 싶은 것 <small>여러 개 골라도 돼요</small>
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
                            평일 · {dest.line} {last} 기준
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
                    {error && <p role="alert">{error}</p>}
                    <button className="primary" aria-live="polite">
                      {pending ? "코스를 찾고 있어요…" : "코스 만들기"}
                    </button>
                    <a className="self-center text-sm text-[#a3a9b8]" href="/partner">
                      상인·청년 크루 파트너센터 ›
                    </a>
                  </div>
                </div>
              </fieldset>
            </form>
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
