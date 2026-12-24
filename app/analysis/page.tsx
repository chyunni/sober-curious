import analysis from "@/data/processed/night_analysis.json";
import { NightSalesChart, PopulationChart } from "./NightCharts";

// 야간 상권 분석 화면 (/analysis)
// 데이터: scripts/build_night_analysis.py 로 만든 data/processed/night_analysis.json

type Dong = (typeof analysis.dongs)[number];

export const metadata = { title: "야간 상권 분석 | 소버 큐리어스" };

export default function AnalysisPage() {
  const dongs = analysis.dongs as Dong[];
  const top = dongs[0];
  const total18 = dongs.reduce((a, d) => a + d.pop_18, 0);
  const total22 = dongs.reduce((a, d) => a + d.pop_22, 0);
  const dropAll = Math.round(((total18 - total22) / total18) * 100);

  return (
    <main className="viz-root min-h-screen bg-[var(--surface-1)] px-5 py-8 text-[var(--text-primary)]">
      <style>{VIZ_CSS}</style>
      <div className="mx-auto max-w-3xl space-y-10">
        <header>
          <p className="text-sm text-[var(--text-secondary)]">성수 4개 동 · 야간 상권 분석</p>
          <h1 className="mt-1 text-2xl font-semibold">성수의 밤, 20~39세는 빠져나가고 야간 매출은 주점·음식점에 몰려 있다</h1>
        </header>

        {/* 핵심 숫자 */}
        <section className="grid gap-3 sm:grid-cols-3">
          <Stat value={`${dropAll}%`} label="저녁 6시 → 밤 10시 20~39세 생활인구 감소 (4개 동 합계)" />
          <Stat value={`${top.groups["주점"]}%`} label={`${top.name} 야간 매출 중 주점 비중`} />
          <Stat value={`${top.groups["술 없는 여가"]}%`} label={`${top.name} 야간 매출 중 술 없는 여가 비중`} />
        </section>

        <section>
          <h2 className="text-lg font-semibold">시간대별 20~39세 생활인구</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--text-secondary)]">
            낮에 모인 20~39세가 저녁 6시 이후 빠르게 줄어요. 금요일도 평일과 거의 같아서, 밤까지 머물 이유가 부족하다는 뜻이에요.
          </p>
          <PopulationChart hours={analysis.hours} population={analysis.population} dongs={dongs} />
        </section>

        <section>
          <h2 className="text-lg font-semibold">동별 야간 매출 구성</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--text-secondary)]">
            밤 9시 이후 매출은 주점과 음식점에 몰려 있고, 술 없이 즐길 수 있는 여가 업종은 1할 안팎이에요.
          </p>
          <NightSalesChart dongs={dongs} />
        </section>

        <section>
          <h2 className="text-lg font-semibold">후보 상권</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--text-secondary)]">{analysis.meta.score_definition}</p>
          <ol className="space-y-3">
            {dongs.map((d) => (
              <li key={d.code} className="rounded-lg border border-[var(--border)] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">
                    {d.rank}위 {d.name}
                  </span>
                  <span className="text-sm tabular-nums text-[var(--text-secondary)]">점수 {d.score}</span>
                </div>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-[var(--text-secondary)]">
                  {d.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <footer className="space-y-0.5 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
          <p>출처: {analysis.meta.population_source}</p>
          <p>출처: {analysis.meta.sales_source}</p>
          <p>
            {analysis.meta.night_definition}. {analysis.meta.note}.
          </p>
        </footer>
      </div>
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] p-4">
      <div className="text-3xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-sm text-[var(--text-secondary)]">{label}</div>
    </div>
  );
}

// 차트 색상 (dataviz 기본 팔레트, 라이트/다크 검증 완료)
const VIZ_CSS = `
.viz-root {
  color-scheme: light;
  --surface-1: #ffffff; --surface-2: #f2f2f2;
  --text-primary: #191919; --text-secondary: #666666;
  --border: #e0e0e0; --grid: #efefef;
  --series-1: #257de0; --series-2: #f47230; --series-3: #00b894; --series-4: #f2a600;
  --grp-bar: #ee7fac; --grp-leisure: #008a17; --grp-food: #c4c4c4; --grp-retail: #e6e6e6;
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .viz-root {
    color-scheme: dark;
    --surface-1: #191919; --surface-2: #2a2a2a;
    --text-primary: #efefef; --text-secondary: #9c9c9c;
    --border: #333333; --grid: #262626;
    --series-1: #338ced; --series-2: #e76624; --series-3: #00a888; --series-4: #d28e05;
    --grp-bar: #e24d8b; --grp-leisure: #0aac23; --grp-food: #5c5c5c; --grp-retail: #3a3a3a;
  }
}
:root[data-theme="dark"] .viz-root {
  color-scheme: dark;
  --surface-1: #191919; --surface-2: #2a2a2a;
  --text-primary: #efefef; --text-secondary: #9c9c9c;
  --border: #333333; --grid: #262626;
  --series-1: #338ced; --series-2: #e76624; --series-3: #00a888; --series-4: #d28e05;
  --grp-bar: #e24d8b; --grp-leisure: #0aac23; --grp-food: #5c5c5c; --grp-retail: #3a3a3a;
}
`;
