"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { type Deal, type Program, dateLabel, useResource } from "../offers";
import { price, type Venue } from "../ui";
import Register from "./register";
import "./partner.css";

const tabs = {
  home: "운영 현황",
  program: "프로그램 등록",
  deal: "할인 상품 등록",
  status: "모집·예약 현황",
};
function subscribe(cb: () => void) {
  const change = () => {
    window.scrollTo(0, 0);
    cb();
  };
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export default function Partner() {
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash.slice(1),
    () => "",
  );
  const tab = Object.hasOwn(tabs, hash) ? hash : "home";
  const places = useResource<{ items: Venue[]; source: string }>("places");
  const [place, selectPlace] = useState(() => {
    try {
      return sessionStorage.getItem("operator-place") ?? "";
    } catch {
      return "";
    }
  });
  function setPlace(id: string) {
    selectPlace(id);
    try {
      sessionStorage.setItem("operator-place", id);
    } catch {
      /* 현재 화면의 선택만 유지 */
    }
  }
  const [registered, setRegistered] = useState<{ path: string; title: string; test: boolean }>();
  const form = tab === "program" || tab === "deal";
  const venues = places.data?.items ?? [];
  return (
    <div className="partner">
      <main className="stack">
        <header>
          <div className="min-w-0 flex-1">
            <h1>야간 콘텐츠 등록</h1>
            <select
              aria-label="운영 장소"
              className="location"
              value={place}
              onChange={(e) => {
                setPlace(e.target.value);
                setRegistered(undefined);
              }}
            >
              <option value="">전체 장소</option>
              {venues.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <Link className="switch-view" href="/">
            이용자 화면 ↗
          </Link>
        </header>
        <div className="partner-tabs" aria-label="야간 콘텐츠 등록 메뉴">
          {Object.entries(tabs).map(([id, label]) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setRegistered(undefined)}
            >
              {label}
            </a>
          ))}
          <Link href="/analysis">야간 상권 분석</Link>
        </div>
        <small>
          장소 선택과 관리자 토큰은 MVP 시연용입니다. 장소 선택은 조회 범위만 바꾸며 등록 시 토큰을
          확인합니다.
        </small>
        {places.failed ? (
          <button className="secondary" onClick={places.retry}>
            장소 불러오기 재시도
          </button>
        ) : !places.data ? (
          <p role="status">장소를 불러오는 중…</p>
        ) : form ? (
          places.data.source !== "Supabase" ? (
            <p>등록 가능한 DB 장소가 없어요.</p>
          ) : (
            <Register
              key={tab}
              program={tab === "program"}
              venues={venues}
              place={place}
              setPlace={setPlace}
              done={(item) => {
                setRegistered({
                  title: item.title,
                  path: "/#" + (tab === "program" ? "program" : "deals") + "/" + item.id + "/partner",
                  test: item.title.startsWith("[검증용]"),
                });
                location.hash = "status";
              }}
            />
          )
        ) : (
          <>
            {tab === "status" && registered && (
              <div role="status" className="card">
                <b>{registered.title} 등록 완료</b>
                <p>
                  {registered.test
                    ? "검증용 상품은 목록에 표시되지 않아요."
                    : "이용자 화면에 바로 공개됐어요."}
                </p>
                <a className="inline-block mt-2" href={registered.path}>
                  <strong>이용자 상세 보기 ›</strong>
                </a>
              </div>
            )}
            <Dashboard
              key={tab + place}
              scope={venues.find((p) => String(p.id) === place)?.name ?? "전체 장소"}
              place={place}
              status={tab === "status"}
            />
          </>
        )}
      </main>
    </div>
  );
}

// reserve_deal은 모의 결제 성공 시에만 reserved_count를 늘린다.
function amount(item: Program | Deal) {
  return ("sale_price" in item ? item.sale_price : item.price_per_person) * item.reserved_count;
}

function won(total: number) {
  return total.toLocaleString("ko-KR") + "원";
}

function Dashboard({ place, status, scope }: { scope: string; place: string; status: boolean }) {
  const query = place ? "?place_id=" + place : "";
  const programs = useResource<{ items: Program[] }>("programs" + query);
  const deals = useResource<{ items: Deal[] }>("deals" + query);
  const [now, setNow] = useState(() => new Date());
  const refresh = () => {
    setNow(new Date());
    programs.retry();
    deals.retry();
  };
  if (programs.failed || deals.failed)
    return (
      <button className="secondary" onClick={refresh}>
        현황 불러오기 재시도
      </button>
    );
  if (!programs.data || !deals.data) return <p role="status">예약 현황을 확인하고 있어요…</p>;
  const ps = programs.data.items,
    ds = deals.data.items;
  const today = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
  const all = [...ps, ...ds];
  const upcoming = ps.find((p) => p.can_reserve);
  const night = ds.filter((d) => d.starts_at.startsWith(today));
  const total = (items: typeof all) => items.reduce((sum, p) => sum + p.reserved_count, 0);
  const stats = status
    ? [
        ["등록 프로그램 수", ps.length + "개"],
        ["등록 할인 상품 수", ds.length + "개"],
        ["프로그램 신청 인원", total(ps) + "명"],
        ["할인 예약 인원", total(ds) + "명"],
      ]
    : [
        ["오늘 예약 인원", total(all.filter((x) => x.starts_at.startsWith(today))) + "명"],
        ["향후 예약 인원", total(all.filter((x) => x.starts_at.slice(0, 10) > today)) + "명"],
        ["모집 중", ps.filter((p) => p.status === "recruiting" && p.can_reserve).length + "개"],
        ["판매 중", ds.filter((d) => d.can_reserve).length + "개"],
      ];
  return (
    <>
      <div className="flex justify-between items-center">
        <b>
          {status
            ? "모집·예약 현황"
            : "오늘 · " +
              new Intl.DateTimeFormat("ko-KR", {
                timeZone: "Asia/Seoul",
                month: "long",
                day: "numeric",
                weekday: "long",
              }).format(now)}
        </b>
        <button className="switch-view" onClick={refresh}>
          새로고침
        </button>
      </div>
      <div>
        <b>
          {scope} 기준 · {status ? "전체 이용일" : "회차 시작일별 집계"}
        </b>
        <small>
          {!status && "오늘과 내일 이후를 구분해요. "}상품별 인원 합계로, 한 사람이 여러 번 신청하면 중복
          집계됩니다. 순 방문자 수와 다릅니다.
        </small>
      </div>
      <div className="stats">
        {stats.map(([label, value]) => (
          <div className="card" key={label}>
            <small>{label}</small>
            <span>{value}</span>
          </div>
        ))}
      </div>
      {status ? (
        <>
          <section className="card">
            <div className="grid gap-3 md:grid-cols-2">
              <b>프로그램 참가 예정 금액 · {won(ps.reduce((n, p) => n + amount(p), 0))}</b>
              <b>할인 상품 모의 결제 금액 · {won(ds.reduce((n, d) => n + amount(d), 0))}</b>
            </div>
            <small>
              시연용 금액이며 실제 매출로 확정되지 않습니다. 할인은 모의 결제에 성공한 인원과 금액만
              집계합니다.
            </small>
          </section>
          <div className="grid gap-6 md:grid-cols-2">
            <Rows title="프로그램" items={ps} />
            <Rows title="할인 상품" items={ds} />
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Rows
              title={night.length ? "오늘의 할인" : "다가오는 할인"}
              items={night.length ? night : ds.filter((d) => d.can_reserve).slice(0, 3)}
            />
            <section className="card stack self-start">
              <small>곧 열리는 프로그램</small>
              {upcoming ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <b>{upcoming.title}</b>
                    {upcoming.status === "confirmed" ? (
                      <span className="badge">개설 확정</span>
                    ) : (
                      <span className="badge waiting">
                        {upcoming.min_participants - upcoming.reserved_count}명 남음
                      </span>
                    )}
                  </div>
                  <progress
                    aria-label="최소 모집 인원 달성률"
                    className={upcoming.status}
                    max={upcoming.min_participants}
                    value={Math.min(upcoming.reserved_count, upcoming.min_participants)}
                  />
                  <small>
                    신청 {upcoming.reserved_count}명 · 최소 {upcoming.min_participants}명 · 최대 정원{" "}
                    {upcoming.capacity}명 · {dateLabel(upcoming)}
                  </small>
                </>
              ) : (
                <p>접수 중인 프로그램이 없어요.</p>
              )}
            </section>
          </div>
          <section>
            <h2>운영 바로가기</h2>
            <div className="tools">
              {[
                [
                  "#program",
                  tabs.program,
                  "소버 나이트를 기획하고 함께할 크루와 최소 모집 인원을 정해요.",
                ],
                ["#deal", tabs.deal, "한산한 시간대에 맞춰 할인율과 예약 가능한 인원을 정해요."],
                ["#status", tabs.status, "상품별 신청 인원과 개설 확정 여부, 잔여석을 확인해요."],
                ["/analysis", "야간 상권 분석", "성수 4개 동의 생활인구와 야간 매출을 비교해요."],
              ].map(([href, label, help]) => (
                <a key={href} href={href} className="card">
                  <b>
                    {label} <span aria-hidden>→</span>
                  </b>
                  <small>{help}</small>
                </a>
              ))}
            </div>
          </section>
        </>
      )}
      <small>한국 시간 기준 · 발표용 가상 상품이며 실제 제휴나 결제는 없습니다.</small>
    </>
  );
}

function Rows({ items, title }: { items: (Program | Deal)[]; title: string }) {
  return (
    <section>
      <h2>{title}</h2>
      {!items.length && <p>표시할 상품이 없어요.</p>}
      {items.map((item) => {
        const program = "min_participants" in item;
        const waiting = program && item.status === "recruiting" && item.can_reserve;
        const label =
          item.remaining === 0
            ? "정원 마감"
            : !item.can_reserve
              ? "마감"
              : program
                ? waiting
                  ? "모집 중"
                  : "개설 확정"
                : "판매 중";
        return (
          <a
            key={item.id}
            className="row"
            href={"/#" + (program ? "program" : "deals") + "/" + item.id + "/partner"}
          >
            <div>
              {item.title}
              <small>
                {item.place_name} · {dateLabel(item)}
              </small>
              <small>
                예약 {item.reserved_count}명 · 정원 {item.capacity}명 · 잔여 {item.remaining}석 · 예약률{" "}
                {Math.round((item.reserved_count / item.capacity) * 1000) / 10}%
              </small>
              <small>
                {program
                  ? "최소 " +
                    item.min_participants +
                    "명 · " +
                    price(item.price_per_person) +
                    (item.sponsor_name ? " · " + item.sponsor_name + " 후원" : "")
                  : item.discount_percent + "% 할인 · " + price(item.sale_price)}
              </small>
              <small>
                {program ? "참가 예정" : "모의 결제"} 금액 · {won(amount(item))}
              </small>
            </div>
            <span className={"badge " + (waiting ? "waiting" : item.can_reserve ? "" : "closed")}>
              {label}
            </span>
          </a>
        );
      })}
    </section>
  );
}
