import type { Course } from "@/lib/course";
import {
  elapsed as durationOf,
  courseDeals,
  type Schedule,
  timetable,
  trainNote,
  type Plan,
} from "./itinerary";
import CourseCost from "./course-cost";
import stations from "@/data/processed/stations.json";
import { Icon, categories, price, alcoholLabel, stay } from "./ui";
import { DealCard } from "./deal-card";
import { type Deal, useResource, disclaimer } from "./offers";

function Diagram({ course }: { course: Course }) {
  const station = stations.find((s) => s.name === course.return_trip?.station);
  const points = station ? [...course.stops, station] : course.stops;
  const lng = points.map((p) => p.lng),
    lat = points.map((p) => p.lat);
  function scale(v: number, values: number[], size: number) {
    const min = Math.min(...values),
      range = Math.max(...values) - min;
    return range ? (size * (v - min)) / range : size / 2;
  }
  const xy = points.map((p) => ({ x: 34 + scale(p.lng, lng, 282), y: 110 - scale(p.lat, lat, 86) }));
  return (
    <svg
      viewBox="0 0 350 140"
      className="w-full rounded-xl border border-white/10 bg-[#07080d]"
      aria-label="좌표 기반 방문 순서 약도"
    >
      <path stroke="#1a1e28" strokeWidth="4" d="M0 40H350M0 85H350M92 0V140M231 0V140" />
      {xy.slice(1).map(({ x, y }, i) => (
        <line
          key={i}
          x1={xy[i].x}
          y1={xy[i].y}
          x2={x}
          y2={y}
          stroke="#6ee7c5"
          strokeWidth="2"
          strokeDasharray={i + 1 === course.stops.length ? "4 4" : undefined}
        />
      ))}
      {xy.map(({ x, y }, i) => (
        <g key={i} transform={"translate(" + x + " " + y + ")"}>
          {i < course.stops.length ? (
            <>
              <circle r="10" fill="#6ee7c5" />
              <text textAnchor="middle" y="4" fontSize="12">
                {i + 1}
              </text>
            </>
          ) : (
            <>
              <rect x="-26" y="-10" width="52" height="20" rx="5" fill="#eef0f5" />
              <text textAnchor="middle" y="4" fontSize="11">
                {station?.name}역
              </text>
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function Result({
  plan,
  schedule,
  choose,
  map,
}: {
  plan: Plan;
  schedule: Schedule;
  choose: (index: number) => void;
  map: () => void;
}) {
  const { response: data, index, start, summary, date } = plan;
  const course = data.courses[index],
    trip = course.return_trip,
    last = data.last_train;
  const stayMinutes = course.stops.reduce((sum, s) => sum + durationOf(s.arrive, s.leave), 0);
  const walk = course.stops.reduce((sum, s) => sum + s.travel_min_from_prev, 0);
  const waiting = course.total_duration_min - walk - stayMinutes;
  const deals = useResource<{ items: Deal[] }>("deals");
  const eligible = courseDeals(deals.data?.items ?? [], schedule);
  const elapsed = (time: string) => durationOf(start, time);
  const end = last?.time ?? course.stops.at(-1)!.leave;
  const duration = course.total_duration_min;
  const margin = last && trip ? elapsed(last.time) - elapsed(trip.arrive) : null;
  const percent = (n: number) => (100 * n) / (elapsed(end) || 1) + "%";
  return (
    <div className="stack">
      <header>
        <a href="#home" className="flex items-center gap-2">
          <Icon name="back" />
          추천 코스
        </a>
        {last && (
          <span className="badge">
            <Icon name="train" size={15} />
            {last.station}역 {timetable(date).label} 막차 {last.time}
          </span>
        )}
      </header>
      <section>
        <h1 className="!text-[22px]">
          {start} 출발 · {course.stops.length}곳 방문 예정
        </h1>
        <p>{summary}</p>
      </section>
      <div className="chips">
        {data.courses.map((c, i) => (
          <button key={c.id} aria-pressed={index === i} onClick={() => choose(i)}>
            코스 {i + 1}
          </button>
        ))}
      </div>
      <section>
        <dl className="course-summary card">
          <div>
            <dt>1인 예상 비용</dt>
            <dd>{price(course.total_price_per_person)}</dd>
          </div>
          <div>
            <dt>예상 코스 소요시간</dt>
            <dd>{duration}분</dd>
          </div>
          <div>
            <dt>막차 여유</dt>
            <dd>{margin === null ? "미설정" : margin + "분"}</dd>
          </div>
        </dl>
        <small>
          할인 전 기준 · 장소 체류 {stayMinutes}분 + 도보 이동 {walk}분
          {waiting > 0 && " + 대기 " + waiting + "분"}
        </small>
        {trip && (
          <small>
            귀가역까지 도보 {trip.walk_min}분은 별도예요. {trainNote}
          </small>
        )}
      </section>
      <CourseCost plan={plan} />
      <div className="grid gap-4 md:grid-cols-2 md:gap-7">
        <div className="stack">
          <figure>
            <h2>방문 순서</h2>
            <Diagram course={course} />
            <figcaption>
              <small>장소 위치를 순서대로 이은 약도예요. 실제 도보 경로와 다를 수 있어요.</small>
            </figcaption>
          </figure>
          <div className="relative bg-[#1a1e28] pt-3">
            {course.stops.map((s) => (
              <span
                key={s.order}
                className="absolute top-0 h-2 rounded-full bg-[#6ee7c5]"
                style={{
                  left: percent(elapsed(s.arrive)),
                  width: percent(elapsed(s.leave) - elapsed(s.arrive)),
                }}
              />
            ))}
            <div className="flex justify-between font-mono text-xs text-[#a3a9b8]">
              <span>{start}</span>
              <span>{end}</span>
            </div>
          </div>
          <section className="card">
            <b>추천 이유</b>
            <p>{course.reason}</p>
          </section>
        </div>
        <div>
          {course.stops.map((s) => {
            const best = eligible.find((d) => d.place_id === s.place_id);
            return (
              <section key={s.order} className="stop">
                <small className="walk">
                  ↓ {s.order === 1 ? "출발지" : "이전 장소"}에서 도보 약 {s.travel_min_from_prev}분
                </small>
                <a href={"#place/" + s.place_id + "/result"} className="row !items-start">
                  <span className="num">{s.order}</span>
                  <div className="flex-1">
                    {s.name}
                    <small>
                      {categories[s.category]} · {alcoholLabel(s)}
                    </small>
                    <small>코스 체류 {stay(s.arrive, s.leave)}</small>
                    <small className="!text-[#6ee7c5]">장소 상세 ›</small>
                  </div>
                  <span className="font-mono text-sm">{price(s.price_per_person)}</span>
                </a>
                {best && <DealCard item={best} origin="result" />}
              </section>
            );
          })}
          {eligible.length > 0 && <small>{disclaimer}</small>}
          {deals.failed ? (
            <small role="alert">
              할인 정보를 불러오지 못했어요.{" "}
              <button className="chip" onClick={deals.retry}>
                다시 시도
              </button>
            </small>
          ) : (
            !deals.data && <small role="status">할인 정보 확인 중…</small>
          )}
          {trip && last && (
            <div className="row">
              <div>
                {trip.station}역까지 도보 {trip.walk_min}분
                <small>
                  {last.line} 막차 {last.time} · 도착 목표 {data.end_by}
                </small>
              </div>
              <strong>{trip.arrive} 도착 예상</strong>
            </div>
          )}
          <div className="mt-3 flex gap-3">
            <a className="secondary" href="#home">
              조건 변경
            </a>
            <button className="primary" onClick={map}>
              지도로 보기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
