"use client";

import { useState } from "react";

type Dong = {
  code: string;
  name: string;
  groups: Record<string, number>;
  night_sales_eok: number;
};

type Props = {
  hours: number[];
  population: Record<string, { all_days: number[]; friday: number[] }>;
  dongs: Dong[];
};

// 동 색상: 순위가 아니라 동에 고정 (필터가 생겨도 색이 안 바뀌게)
const DONG_COLOR: Record<string, string> = {
  "11200650": "var(--series-1)",
  "11200660": "var(--series-2)",
  "11200670": "var(--series-3)",
  "11200690": "var(--series-4)",
};

const GROUP_ORDER = ["주점", "음식점", "술 없는 여가", "생활·소매"] as const;
const GROUP_COLOR: Record<string, string> = {
  주점: "var(--grp-bar)",
  음식점: "var(--grp-food)",
  "술 없는 여가": "var(--grp-leisure)",
  "생활·소매": "var(--grp-retail)",
};

const hourLabel = (h: number) => (h === 0 ? "자정" : h < 12 ? `새벽 ${h}시` : h === 12 ? "낮 12시" : `${h}시`);
const fmt = (n: number) => n.toLocaleString("ko-KR");

// ---------- 시간대별 20~39세 생활인구 ----------

export function PopulationChart({ hours, population, dongs }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [day, setDay] = useState<"all_days" | "friday">("all_days");

  const W = 720, H = 320;
  const M = { top: 16, right: 104, bottom: 36, left: 56 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;

  const series = dongs.map((d) => ({ ...d, values: population[d.code][day] }));
  const maxV = Math.max(...series.flatMap((s) => s.values));
  const step = maxV > 20000 ? 10000 : 5000;
  const yMax = Math.ceil(maxV / step) * step;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);

  const x = (i: number) => M.left + (i / (hours.length - 1)) * iw;
  const y = (v: number) => M.top + ih - (v / yMax) * ih;

  // 끝 라벨이 겹치지 않게 아래로 밀기
  const last = hours.length - 1;
  const labels = series
    .map((s) => ({ code: s.code, name: s.name, y: y(s.values[last]) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
  }

  const i18 = hours.indexOf(18);
  const i22 = hours.indexOf(22);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    setHover(Math.max(0, Math.min(last, Math.round(ratio * last))));
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border border-[var(--border)] p-0.5 text-sm" role="group" aria-label="요일 선택">
          {(["all_days", "friday"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setDay(k)}
              className={`rounded px-3 py-1 ${day === k ? "bg-[var(--surface-2)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
              aria-pressed={day === k}
            >
              {k === "all_days" ? "전체 요일 평균" : "금요일"}
            </button>
          ))}
        </div>
        <Legend items={series.map((s) => ({ label: s.name, color: DONG_COLOR[s.code], line: true }))} />
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="성수 4개 동 시간대별 20~39세 생활인구">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)">
                {t === 0 ? "0" : `${t / 1000}천`}
              </text>
            </g>
          ))}
          {hours.map((h, i) =>
            i % 2 === 0 ? (
              <text key={h} x={x(i)} y={H - 12} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                {h === 0 ? "0시" : `${h}시`}
              </text>
            ) : null,
          )}

          {/* 저녁 6시, 밤 10시 기준선 */}
          {[i18, i22].map((i) => (
            <g key={i}>
              <line x1={x(i)} x2={x(i)} y1={M.top} y2={M.top + ih} stroke="var(--text-secondary)" strokeWidth={1} strokeDasharray="3 3" />
              <text x={x(i) + 4} y={M.top + 10} fontSize={11} fill="var(--text-secondary)">
                {i === i18 ? "저녁 6시" : "밤 10시"}
              </text>
            </g>
          ))}

          {series.map((s) => (
            <polyline
              key={s.code}
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={DONG_COLOR[s.code]}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {labels.map((l) => (
            <text key={l.code} x={x(last) + 8} y={l.y} dy="0.32em" fontSize={12} fill="var(--text-primary)">
              {l.name}
            </text>
          ))}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ih} stroke="var(--text-secondary)" strokeWidth={1} />
              {series.map((s) => (
                <circle key={s.code} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={DONG_COLOR[s.code]} stroke="var(--surface-1)" strokeWidth={2} />
              ))}
            </g>
          )}

          <rect
            x={M.left}
            y={M.top}
            width={iw}
            height={ih}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {hover !== null && (
          <Tooltip leftPct={(x(hover) / W) * 100} flip={hover > last * 0.6}>
            <div className="mb-1 font-medium">{hourLabel(hours[hover])}</div>
            {[...series]
              .sort((a, b) => b.values[hover] - a.values[hover])
              .map((s) => (
                <div key={s.code} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-3" style={{ background: DONG_COLOR[s.code] }} />
                    {s.name}
                  </span>
                  <span className="tabular-nums">{fmt(s.values[hover])}명</span>
                </div>
              ))}
          </Tooltip>
        )}
      </div>

      <DataTable
        caption="시간대별 20~39세 생활인구 (명)"
        head={["시간", ...series.map((s) => s.name)]}
        rows={hours.map((h, i) => [hourLabel(h), ...series.map((s) => fmt(s.values[i]))])}
      />
    </div>
  );
}

// ---------- 동별 야간 매출 구성 ----------

export function NightSalesChart({ dongs }: { dongs: Dong[] }) {
  const [hover, setHover] = useState<{ code: string; group: string } | null>(null);

  return (
    <div>
      <div className="mb-3">
        <Legend items={GROUP_ORDER.map((g) => ({ label: g, color: GROUP_COLOR[g] }))} />
      </div>

      <div className="space-y-4">
        {dongs.map((d) => {
          let acc = 0;
          return (
            <div key={d.code}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="font-medium text-[var(--text-primary)]">{d.name}</span>
                <span className="text-[var(--text-secondary)]">
                  주점 {d.groups["주점"]}% · 술 없는 여가 {d.groups["술 없는 여가"]}% · 야간 매출 {fmt(d.night_sales_eok)}억
                </span>
              </div>
              <div className="relative">
                <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-6 w-full" role="img" aria-label={`${d.name} 야간 매출 구성`}>
                  {GROUP_ORDER.map((g) => {
                    const w = d.groups[g] ?? 0;
                    const x0 = acc;
                    acc += w;
                    const active = hover?.code === d.code && hover.group === g;
                    return (
                      <rect
                        key={g}
                        x={x0}
                        y={0}
                        width={Math.max(w - 0.4, 0)} // 세그먼트 사이 간격
                        height={6}
                        fill={GROUP_COLOR[g]}
                        opacity={hover && !active ? 0.55 : 1}
                        onPointerEnter={() => setHover({ code: d.code, group: g })}
                        onPointerLeave={() => setHover(null)}
                      />
                    );
                  })}
                </svg>
                {hover?.code === d.code && (
                  <Tooltip leftPct={50} flip={false} top>
                    <span className="font-medium">{hover.group}</span> {d.groups[hover.group]}%
                    <span className="text-[var(--text-secondary)]"> · 약 {fmt(Math.round((d.night_sales_eok * d.groups[hover.group]) / 10) / 10)}억</span>
                  </Tooltip>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <DataTable
        caption="동별 야간 매출 구성 (%)"
        head={["행정동", ...GROUP_ORDER, "야간 매출(억)"]}
        rows={dongs.map((d) => [d.name, ...GROUP_ORDER.map((g) => `${d.groups[g]}%`), fmt(d.night_sales_eok)])}
      />
    </div>
  );
}

// ---------- 공통 ----------

function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span
            className={it.line ? "inline-block h-0.5 w-4 rounded" : "inline-block h-3 w-3 rounded-sm"}
            style={{ background: it.color }}
          />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ leftPct, flip, top, children }: { leftPct: number; flip: boolean; top?: boolean; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text-primary)] shadow-md"
      style={{
        left: `${leftPct}%`,
        top: top ? -36 : 8,
        transform: top ? "translateX(-50%)" : flip ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-[var(--text-secondary)]">표로 보기</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} className="border-b border-[var(--border)] px-2 py-1 font-medium text-[var(--text-primary)]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={`border-b border-[var(--grid)] px-2 py-1 text-[var(--text-secondary)] ${j > 0 ? "tabular-nums" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
