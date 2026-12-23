import { useEffect, useMemo, useState } from "react";
import Kakao from "./kakao";
import { categories, hours, Icon, price, type Venue } from "./ui";

type Filter = { dry: boolean; category: string; search: string };
export function Explore({
  places,
  filter,
  change,
  open,
  course,
}: {
  places: Venue[];
  filter: Filter;
  change: (next: Filter) => void;
  open: (id: number) => void;
  course: boolean;
}) {
  const [picked, pick] = useState<Venue>();
  const matches = useMemo(
    () =>
      places.filter(
        (p) =>
          (!filter.dry || p.alcohol_free_ok) &&
          (!filter.category || p.category === filter.category) &&
          [p.name, p.address, p.description]
            .join(" ")
            .toLowerCase()
            .includes(filter.search.trim().toLowerCase()),
      ),
    [filter, places],
  );
  const current = matches.find((p) => p.id === picked?.id);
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
          "성수에서 갈 수 있는 곳"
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
      <div className="chips">
        <button aria-pressed={filter.dry} onClick={() => update({ dry: !filter.dry })}>
          안 마셔도 OK
        </button>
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
          <a href="#map" onClick={() => update({ category: "", search: "" })}>
            전체 장소
          </a>
        )}
      </div>
      {matches.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="self-start md:sticky md:top-5">
            <Kakao places={matches} select={pick} numbered={course} />
            {current && (
              <button className="card mt-2 w-full text-left" onClick={() => open(current.id)}>
                <strong>{current.name} ›</strong>
                <small>{current.address}</small>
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
                  </small>
                </div>
                <span className="badge">
                  {p.has_na_menu ? "무알콜 메뉴" : price(p.price_per_person)}
                </span>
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

type Offer = {
  id: number;
  title: string;
  starts_at: string;
  ends_at: string;
  can_reserve: boolean;
  original_price: number;
  sale_price: number;
  discount_percent: number;
  status: string;
  reserved_count: number;
  capacity: number;
  price_per_person: number;
};

function Offers({ kind, id }: { kind: "deals" | "programs"; id: number }) {
  const [items, setItems] = useState<Offer[]>();
  const [failed, setFailed] = useState(false);
  const deals = kind === "deals";
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/" + kind + "?place_id=" + id, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => setItems(data.items))
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [kind, id]);
  return (
    <section>
      <h2>{deals ? "한산한 시간 할인" : "여기서 열리는 소버 나이트"}</h2>
      {items?.length ? (
        items.map((item) => (
          <a
            href={"#" + (deals ? "deals" : "program") + "/" + item.id}
            key={item.id}
            className="card row mb-2 !p-4"
          >
            <div>
              {item.title}
              <small>
                {item.starts_at.slice(0, 10)} · {item.starts_at.slice(11, 16)} –{" "}
                {item.ends_at.slice(11, 16)}
              </small>
              <small>
                {deals
                  ? item.discount_percent + "% 할인"
                  : item.reserved_count + "/" + item.capacity + "명 · " + price(item.price_per_person)}
                {!item.can_reserve ? " · 마감" : ""}
              </small>
            </div>
            {deals ? (
              <div className="text-right">
                <small className="line-through">{price(item.original_price)}</small>
                {price(item.sale_price)}
              </div>
            ) : (
              <span className="badge">
                {item.status === "confirmed" ? "개설 확정" : item.can_reserve ? "모집 중" : "마감"}
              </span>
            )}
            <strong>›</strong>
          </a>
        ))
      ) : (
        <p className="card">
          {failed
            ? "정보를 불러오지 못했어요."
            : items
              ? "등록된 " + (deals ? "할인 상품" : "프로그램") + "이 없어요."
              : "불러오는 중…"}
        </p>
      )}
    </section>
  );
}

export function Detail({ place: p, back }: { place: Venue; back: () => void }) {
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
          <div
            className="hero"
            style={p.image_url ? { backgroundImage: "url(" + JSON.stringify(p.image_url) + ")" } : {}}
          >
            {!p.image_url && <Icon name="pin" size={44} />}
          </div>
          <section>
            <div className="flex items-start justify-between gap-2">
              <h1 className="!text-[22px]">{p.name}</h1>
              {p.alcohol_free_ok && <span className="badge">안 마셔도 OK</span>}
            </div>
            <p>
              {categories[p.category]} · {p.address}
            </p>
          </section>
          <section className="card stack !gap-2 text-sm">
            {[
              ["영업시간", hours(p)],
              ["무알콜 메뉴", p.has_na_menu ? "있음" : "없음"],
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
          <Offers id={p.id} kind="deals" />
          <Offers id={p.id} kind="programs" />
          <small>가상 상품은 발표용이며 실제 제휴나 결제가 없습니다.</small>
        </div>
      </div>
    </div>
  );
}
