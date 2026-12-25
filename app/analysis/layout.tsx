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
            ← 야간 콘텐츠 등록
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
      <footer className="bg-slate-950 px-5 py-6 text-sm text-slate-200">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4">
          <p className="break-keep">관심 있는 상권을 찾으셨나요? 활동 시간과 모집 인원을 정해 보세요.</p>
          <Link
            href="/partner#program"
            className="rounded-xl bg-[#6ee7c5] px-5 py-3 font-bold text-slate-950"
          >
            프로그램 등록 →
          </Link>
        </div>
      </footer>
    </>
  );
}
