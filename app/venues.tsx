import { useMemo, useState } from "react";
import { useResource, dateLabel, type Program, type Deal } from "./offers";
import { DealCard } from "./deal-card";
import { courseDeals, prioritize, type Schedule } from "./itinerary";
import Kakao from "./kakao";
import { alcoholLabel, categories, hours, Icon, price, type Venue } from "./ui";

type Filter = { dry: boolean; category: string; search: string; offer: string };
export function Explore({
  places,
  filter,
  change,
  open,
  schedule,
}: {
  places: Venue[];
  filter: Filter;
  change: (next: Filter) => void;
  open: (id: number) => void;
  schedule: Schedule;
}) {
  const [picked, pick] = useState<Venue>();
  const programs = useResource<{ items: Program[] }>("programs");
  const deals = useResource<{ items: Deal[] }>("deals");
  const course = !!schedule.visit;
  const discounts = useMemo(
    () => deals.data && (course ? courseDeals(deals.data.items, schedule) : deals.data.items),
    [course, schedule, deals.data],
  );
  const available =
    filter.offer === "programs"
      ? programs.data?.items
      : filter.offer === "deals"
        ? discounts
        : undefined;
  const matches = useMemo(
    () =>
      places.filter(
        (p) =>
          (!filter.dry || p.alcohol_free_ok) &&
          (!available || available.some((item) => item.place_id === p.id)) &&
          (!filter.category || p.category === filter.category) &&
          [p.name, p.address, p.description]
            .join(" ")
            .toLowerCase()
            .includes(filter.search.trim().toLowerCase()),
      ),
    [filter, places, available],
  );
  const current = matches.find((p) => p.id === picked?.id);
  function badges(id: number) {
    return (
      <>
        {programs.data?.items.some((p) => p.place_id === id) && (
          <span className="badge mint">소버 나이트</span>
        )}
        {discounts?.some((d) => d.place_id === id) && <span className="badge amber">할인 상품</span>}
      </>
    );
  }
  function update(changes: Partial<Filter>) {
    pick(undefined);
    change({ ...filter, ...changes });
  }
  return (
    <div className="stack">
      <header>
        {course ? (
          <a className="flex items-center" href="#result">
            <Icon name="back" />
            추천 코스 지도
          </a>
        ) : (
          "장소 탐색"
        )}
        <small>{matches.length}곳</small>
      </header>
      <label className="card flex items-center gap-2 !py-2 text-[#a3a9b8]">
        <Icon name="search" />
        <input
          className="w-full py-1"
          type="search"
          aria-label="장소 검색"
          placeholder="장소 또는 주소 검색"
          value={filter.search}
          onChange={(e) => update({ search: e.target.value })}
        />
      </label>
      <div className="chips explore-filters">
        <button aria-pressed={filter.dry} onClick={() => update({ dry: !filter.dry })}>
          안 마셔도 OK
        </button>
        {Object.entries({ programs: "소버 나이트", deals: "할인 상품" }).map(([key, label]) => (
          <button
            key={key}
            disabled={filter.offer !== key && (key === "programs" ? !programs.data : !deals.data)}
            aria-pressed={filter.offer === key && !!available}
            onClick={() => update({ offer: filter.offer === key ? "" : key })}
          >
            {label}
          </button>
        ))}
      </div>
      {programs.failed || deals.failed ? (
        <div role="alert">
          일부 상품을 확인할 수 없어요. 확인 전에는 해당 필터가 적용되지 않아요.{" "}
          <button
            className="chip"
            onClick={() => {
              if (programs.failed) programs.retry();
              if (deals.failed) deals.retry();
            }}
          >
            다시 시도
          </button>
        </div>
      ) : (
        (!programs.data || !deals.data) && <small role="status">장소별 상품 확인 중…</small>
      )}
      <div className="chips explore-filters">
        {Object.entries(categories).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter.category === key}
            onClick={() => update({ category: filter.category === key ? "" : key })}
          >
            {label}
          </button>
        ))}
        {course && (
          <a href="#map" onClick={() => update({ category: "", search: "", offer: "" })}>
            전체 장소
          </a>
        )}
      </div>
      {matches.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="explore-map self-start md:sticky md:top-5">
            <Kakao
              places={matches}
              select={pick}
              numbered={course && matches.length === places.length}
            />
            {current && (
              <button className="card mt-2 w-full text-left" onClick={() => open(current.id)}>
                <strong>{current.name} ›</strong>
                <small>{current.address}</small>
                <small>{alcoholLabel(current)}</small>
                <span className="offer-tags">{badges(current.id)}</span>
                <small>
                  {hours(current)} · {price(current.price_per_person)}
                </small>
              </button>
            )}
          </div>
          <div>
            {matches.map((p) => (
              <button key={p.id} className="row w-full text-left" onClick={() => open(p.id)}>
                <div>
                  {p.name}
                  <small>
                    {categories[p.category]} · {hours(p)}
                    <br />
                    {alcoholLabel(p)}
                  </small>
                  <span className="offer-tags">{badges(p.id)}</span>
                </div>
                <span className="badge">{price(p.price_per_person)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p>조건에 맞는 장소가 없어요. 검색어나 필터를 바꿔 보세요.</p>
      )}
    </div>
  );
}

function Offers({
  kind,
  id,
  origin,
  schedule,
}: {
  schedule: Schedule;
  kind: "programs" | "deals";
  id: number;
  origin: string;
}) {
  const { data, failed, retry } = useResource<{ items: (Program | Deal)[] }>(kind + "?place_id=" + id);
  const deals = kind === "deals";
  if (deals && schedule.visit && data) {
    const candidates = data.items.filter((d): d is Deal => "sale_price" in d && d.place_id === id);
    const best = courseDeals(candidates, schedule)[0];
    return best ? (
      <section>
        <h2>할인 예약</h2>
        <DealCard item={best} origin={origin} />
      </section>
    ) : null;
  }
  const items = data && prioritize(data.items, schedule);
  return (
    <section>
      <h2>{deals ? "할인 예약" : "여기서 열리는 소버 나이트"}</h2>
      {items?.length ? (
        items.map((item) => (
          <a
            href={"#" + (deals ? "deals" : "program") + "/" + item.id + "/" + origin}
            key={item.id}
            className="card row mb-2 !p-4"
          >
            <div>
              {item.title}
              <small>
                {deals ? "상품 이용 " : "행사 일시 "}
                {dateLabel(item)}
              </small>
              <small>
                {"discount_percent" in item
                  ? item.discount_percent + "% 할인 · 잔여 " + item.remaining + "석"
                  : item.reserved_count +
                    "명 신청 · 최소 " +
                    item.min_participants +
                    "명 · 잔여 " +
                    item.remaining +
                    "석 · " +
                    price(item.price_per_person)}
                {!item.can_reserve ? " · 마감" : ""}
              </small>
            </div>
            {"sale_price" in item ? (
              <div className="shrink-0 text-right whitespace-nowrap">
                <small className="line-through">{price(item.original_price)}</small>
                {price(item.sale_price)}
              </div>
            ) : (
              <span className={"badge " + (item.status === "confirmed" ? "mint" : "amber")}>
                {item.remaining === 0
                  ? "정원 마감"
                  : !item.can_reserve
                    ? "접수 마감"
                    : item.status === "confirmed"
                      ? "개설 확정"
                      : "모집 중"}
              </span>
            )}
            <strong className="shrink-0">›</strong>
          </a>
        ))
      ) : (
        <p role="status" className="card">
          {failed ? (
            <>
              정보를 불러오지 못했어요.{" "}
              <button className="chip" onClick={retry}>
                다시 시도
              </button>
            </>
          ) : items ? (
            "등록된 " + (deals ? "할인 상품" : "소버 나이트") + "이 없어요."
          ) : (
            "불러오는 중…"
          )}
        </p>
      )}
    </section>
  );
}

const motifs: Record<string, string> = {
  sports: "M3 10v12m4-15v18m0-9h18m0-9v18m4-15v12",
  cafe: "M4 12h19v6a8 8 0 0 1-8 8h-3a8 8 0 0 1-8-8ZM23 13h3a4 4 0 0 1 0 8h-3M10 4v4m6-4v4M3 29h22",
  hobby: "M12 24V8l15-4v16M12 24a5 4 0 1 1-10 0 5 4 0 1 1 10 0M27 20a5 4 0 1 1-10 0 5 4 0 1 1 10 0",
  show: "M3 4h26v24H3zM12 4Q12 15 3 17q6 2 6 11M20 4q0 11 9 13-6 2-6 11M10 24h12",
  exhibition: "M3 5h26v22H3zM4 23l7-7 6 6 4-4 7 7M23 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  night_view: "M28 19A14 14 0 0 1 13 3a13 13 0 1 0 15 16ZM23 3v8m-4-4h8",
};

export function Detail({
  place: p,
  back,
  origin,
  schedule,
}: {
  schedule: Schedule;
  place: Venue;
  back: () => void;
  origin: string;
}) {
  const official = p.reservation_url?.startsWith("https://")
    ? p.reservation_url
    : p.name === "성수아트홀"
      ? "https://www.sdfac.or.kr/kor/sdfac/performance/plan_list.do?menuId=01050000"
      : null;
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setMessage("링크를 복사했어요.");
    } catch {
      setMessage("주소창에서 링크를 복사해 주세요.");
    }
  }
  return (
    <div className="stack">
      <header>
        <button onClick={back} aria-label="뒤로">
          <Icon name="back" />
        </button>
        <small role="status">{message}</small>
        <button aria-label="링크 복사" onClick={copy}>
          <Icon name="share" />
        </button>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="stack">
          {p.image_url ? (
            <div
              className="hero"
              style={{ backgroundImage: "url(" + JSON.stringify(p.image_url) + ")" }}
            />
          ) : (
            <div className="hero venue-banner">
              <svg
                aria-hidden="true"
                viewBox="0 0 32 32"
                width="36"
                height="36"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={motifs[p.category]} />
              </svg>
              <div>
                <b>{categories[p.category]}</b>
                <small>{alcoholLabel(p)}</small>
              </div>
            </div>
          )}
          <section>
            <div className="flex items-start justify-between gap-2">
              <h1 className="!text-[22px]">{p.name}</h1>
              {p.image_url && <span className="badge">{alcoholLabel(p)}</span>}
            </div>
            <p>{p.address}</p>
          </section>
          <section className="card stack !gap-2 text-sm">
            {[
              ["영업시간", hours(p)],
              ["무알콜 메뉴", p.has_na_menu ? "제공" : "제공 정보 없음"],
              ["1인 예상 비용", price(p.price_per_person)],
              ["장소 소개", p.description],
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between gap-4 text-right">
                <span className="shrink-0 text-[#a3a9b8]">{name}</span>
                {value || "미등록"}
              </div>
            ))}
          </section>
        </div>
        <div className="stack">
          {p.source === "public_reservation" && (
            <a
              className="secondary !flex-none"
              href={official || "https://yeyak.seoul.go.kr/"}
              target="_blank"
              rel="noopener noreferrer"
            >
              {official ? "공식 예매처에서 일정 확인" : "서울시 공공서비스예약 검색"} ↗
            </a>
          )}
          <Offers schedule={schedule} origin={origin} id={p.id} kind="deals" />
          <Offers schedule={schedule} origin={origin} id={p.id} kind="programs" />
          <small>
            소버 나이트는 코스와 별도예요. 가상 상품은 발표용이며 실제 제휴·후원·결제가 없습니다.
          </small>
        </div>
      </div>
    </div>
  );
}
