import { useRef, useState } from "react";
import type { Product } from "../offers";
import { price, type Venue } from "../ui";

function plusDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

type Props = {
  program: boolean;
  venues: Venue[];
  place: string;
  setPlace: (id: string) => void;
  done: (item: Product) => void;
};

export default function Register({ program, venues, place, setPlace, done }: Props) {
  const [today] = useState(() => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10));
  const [date, setDate] = useState(plusDays(today, 1));
  const [firstDay, setFirstDay] = useState(date);
  const [start, setStart] = useState("20:00");
  const [end, setEnd] = useState("21:00");
  const [field, setField] = useState("음악");
  const [role, setRole] = useState(program ? "crew" : "merchant");
  const [sponsor, setSponsor] = useState(false);
  const [discount, setDiscount] = useState("30");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const token = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const venue = venues.find((p) => String(p.id) === place);
  const overnight = end < start;
  const sale = Math.ceil((Number(amount) * (100 - Number(discount))) / 100);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const title = value("title");
    const capacity = Number(value("capacity"));
    const minimum = Number(value("min_participants"));
    const starts_at = date + "T" + start + ":00+09:00";
    const ends_at = (overnight ? plusDays(date, 1) : date) + "T" + end + ":00+09:00";
    if (
      !venue ||
      !title ||
      !value("operator") ||
      (program && !value("crew")) ||
      (sponsor && !value("sponsor"))
    )
      return setError("장소와 필수 이름을 확인해 주세요.");
    if (Date.parse(starts_at) <= Date.now() || start === end)
      return setError("미래의 시작 시각과 다른 종료 시각을 선택해 주세요.");
    if (program && minimum > capacity) return setError("최소 인원은 최대 정원을 넘을 수 없어요.");
    if (!program && sale >= Number(amount)) return setError("할인가가 정가보다 낮아야 해요.");
    const input = {
      place_id: venue.id,
      title:
        title.startsWith("[검증용]") || title.startsWith("[가상 시연]") ? title : "[가상 시연] " + title,
      registered_by: role,
      starts_at,
      ends_at,
      capacity,
      description: [
        program ? field : "",
        value("description"),
        sponsor && value("support") ? "후원 내용 · " + value("support") : "",
        "발표용 가상 상품으로 실제 제휴·이용·결제가 없습니다.",
      ]
        .filter(Boolean)
        .join(" · "),
      ...(program
        ? {
            merchant_name: value("operator"),
            crew_name: value("crew"),
            sponsor_name: sponsor ? value("sponsor") : null,
            price_per_person: Number(amount),
            min_participants: minimum,
          }
        : {
            operator_name: value("operator"),
            original_price: Number(amount),
            discount_percent: Number(discount),
          }),
    };
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(program ? "/api/programs" : "/api/deals", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token.current!.value.trim(),
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(
          response.status === 403
            ? "관리자 토큰을 확인해 주세요."
            : result.message || "입력값을 확인해 주세요.",
        );
        return;
      }
      done(result);
    } catch {
      setError("등록 결과를 받지 못했어요. 다시 제출하기 전에 모집·예약 현황을 확인해 주세요.");
    } finally {
      if (token.current) token.current.value = "";
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <form method="post" autoComplete="off" onSubmit={submit}>
      <fieldset disabled={pending} className="grid gap-5 md:grid-cols-2 md:gap-8 min-w-0">
        <div className="stack">
          <label>
            {program ? "프로그램" : "상품"} 이름
            <input
              name="title"
              required
              maxLength={80}
              placeholder={program ? "예) 초보 볼더링 나이트" : "예) 1회 이용권 + 암벽화 대여"}
            />
          </label>
          {program && (
            <section>
              <h2>분야</h2>
              <div className="chips">
                {["음악", "운동", "창작", "체험", "기타"].map((name) => (
                  <button
                    type="button"
                    key={name}
                    aria-pressed={name === field}
                    onClick={() => setField(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </section>
          )}
          <label>
            장소
            <select name="place_id" value={place} required onChange={(e) => setPlace(e.target.value)}>
              <option value="">등록 장소 선택</option>
              {venues.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="pair">
            <label>
              등록 주체
              <select name="registered_by" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="merchant">상인</option>
                <option value="crew">청년 크루</option>
              </select>
            </label>
            <label>
              {program || role === "merchant" ? "상인명" : "청년 크루명"}
              <input name="operator" required maxLength={60} />
            </label>
          </div>
          {program && (
            <label>
              청년 크루명
              <input name="crew" required maxLength={60} />
            </label>
          )}
          <label>
            소개 (선택)
            <textarea
              name="description"
              rows={2}
              maxLength={500}
              placeholder="참여 방법과 이용 조건을 적어 주세요."
            />
          </label>
          {program && (
            <>
              <div className="row">
                <div>
                  기업 후원 정보 등록
                  <small>
                    시연용 후원 정보만 표시해요. 후원사를 모집하거나 자동으로 연결하지 않아요.
                  </small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="기업 후원 정보 등록"
                  aria-checked={sponsor}
                  onClick={() => setSponsor(!sponsor)}
                />
              </div>
              {sponsor && (
                <>
                  <label>
                    후원 기업
                    <input name="sponsor" required maxLength={60} />
                  </label>
                  <label>
                    지원 내용 (선택)
                    <input name="support" maxLength={150} />
                  </label>
                </>
              )}
            </>
          )}
        </div>
        <div className="stack">
          <label>
            이용 날짜
            <input
              type="date"
              name="date"
              required
              min={today}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setFirstDay(e.target.value);
              }}
            />
          </label>
          {!program && date && (
            <section>
              <h2>
                할인할 시간 <small>선택한 날부터 7일 · 한 회차 선택</small>
              </h2>
              <div className="slots">
                <span />
                {[18, 19, 20, 21, 22, 23].map((h) => (
                  <span key={h}>{h}</span>
                ))}
                {Array.from({ length: 7 }, (_, i) => {
                  const d = plusDays(firstDay, i);
                  return (
                    <div className="contents" key={d}>
                      <span>{d.slice(5).replace("-", "/")}</span>
                      {[18, 19, 20, 21, 22, 23].map((h) => (
                        <button
                          type="button"
                          aria-label={d + " " + h + "시"}
                          key={h}
                          aria-pressed={
                            d === date &&
                            start === h + ":00" &&
                            end === (h === 23 ? "00" : h + 1) + ":00"
                          }
                          onClick={() => {
                            setDate(d);
                            setStart(h + ":00");
                            setEnd((h === 23 ? "00" : h + 1) + ":00");
                          }}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          <div className="pair">
            <label>
              시작 (한국 시간)
              <input
                name="start"
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              종료 {overnight ? "(다음 날)" : ""}
              <input
                name="end"
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          <small>시작 시각에 접수를 마감합니다. 종료가 시작보다 이르면 다음 날로 등록돼요.</small>
          <div className="pair">
            {program ? (
              <label>
                최소 모집 인원
                <input name="min_participants" type="number" required min={1} />
              </label>
            ) : (
              <label>
                할인율 (%)
                <input
                  name="discount_percent"
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </label>
            )}
            <label>
              최대 정원
              <input name="capacity" min={1} type="number" required />
            </label>
          </div>
          <label>
            {program ? "1인 참가비" : "1인 정가"} (원)
            <input
              name="amount"
              type="number"
              min={program ? 0 : 1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          {!program && Number(amount) > 0 && sale > 0 && (
            <div className="flex justify-between">
              <span>1인 할인가</span>
              <strong>{price(sale)}</strong>
            </div>
          )}
          <label>
            관리자 토큰
            <input
              type="password"
              ref={token}
              autoComplete="off"
              required
              placeholder="등록할 때 직접 입력하세요"
            />
          </label>
          <small>등록 즉시 이용자에게 가상 상품으로 공개돼요. 토큰은 저장하지 않습니다.</small>
          {error && <p role="alert">{error}</p>}
          <button className="primary" type="submit">
            {pending ? "등록 중…" : program ? "프로그램 등록" : "할인 상품 등록"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
