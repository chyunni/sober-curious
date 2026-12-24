import Link from "next/link";
import { meta } from "@/data/processed/night_analysis.json";

// 원본의 기준_년분기_코드(YYYYQ)를 발표 화면에서 읽기 쉽게 표시한다.
const salesPeriod = meta.sales_source
  .replace(/^.*?, /, "")
  .replace(/(\d{4})([1-4])(?: 분기)?/g, "$1년 $2분기");
const populationPeriod = meta.population_source.split(", ")[1] ?? meta.population_source;

export default function AnalysisLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="bg-slate-950 px-5 py-4 text-sm text-slate-200">
        <div className="mx-auto max-w-3xl space-y-2">
          <Link href="/partner" className="inline-block py-1 font-medium text-teal-300">
            ← 파트너센터
          </Link>
          <div className="space-y-1 text-pretty break-keep">
            <p>생활인구 · {populationPeriod} · 18시와 22시 비교</p>
            <p>
              추정매출 · {salesPeriod}
              <span className="block sm:ml-2 sm:inline">{meta.night_definition}</span>
            </p>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
