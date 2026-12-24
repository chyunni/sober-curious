"""
야간 상권 분석용 데이터 만들기 → data/processed/night_analysis.json

입력 (data/raw/ 에 압축 풀어서 넣기):
  - LOCAL_PEOPLE_DONG_YYYYMM.csv   행정동 단위 서울 생활인구(내국인), 여러 달 가능
  - *추정매출*행정동*.csv           서울시 상권분석서비스(추정매출-행정동)

실행 (레포 루트에서):
    python3 scripts/build_night_analysis.py
"""
import glob
import json
import sys

import pandas as pd

DONGS = {
    "11200650": "성수1가1동",
    "11200660": "성수1가2동",
    "11200670": "성수2가1동",
    "11200690": "성수2가3동",
}
HOURS = list(range(12, 24)) + [0, 1, 2, 3]  # 낮 12시 ~ 새벽 3시

# 업종 묶음 - 발표에서 "술 중심 vs 술 없는 여가"를 보여주기 위한 분류
GROUPS = {
    "주점": ["호프-간이주점"],
    "음식점": ["한식음식점", "중식음식점", "일식음식점", "양식음식점", "제과점",
             "패스트푸드점", "치킨전문점", "분식전문점"],
    "술 없는 여가": ["커피-음료", "노래방", "PC방", "당구장", "골프연습장",
                "스포츠클럽", "스포츠 강습", "예술학원", "서적"],
}
OTHER = "생활·소매"

# 후보 상권 점수 가중치
W_DEMAND, W_DROP, W_GAP = 0.4, 0.3, 0.3


def group_of(industry):
    for g, names in GROUPS.items():
        if industry in names:
            return g
    return OTHER


def read_population(paths):
    frames = []
    for f in paths:
        # 행 끝에 빈 칸이 하나 더 있어서 index_col=False가 필요하다
        d = pd.read_csv(f, encoding="utf-8-sig", dtype=str, index_col=False)
        d.columns = [c.replace("\ufeff", "").strip() for c in d.columns]
        frames.append(d[d["행정동코드"].isin(DONGS)])
    p = pd.concat(frames)
    cols = [c for c in p.columns
            if any(a in c for a in ["20세부터24", "25세부터29", "30세부터34", "35세부터39"])]
    p["y2039"] = p[cols].apply(pd.to_numeric, errors="coerce").sum(axis=1)
    p["date"] = pd.to_datetime(p["기준일ID"])
    p["hour"] = p["시간대구분"].astype(int)
    p["dow"] = p["date"].dt.dayofweek
    return p


def minmax(s):
    return (s - s.min()) / (s.max() - s.min()) if s.max() > s.min() else s * 0


def main():
    pop_files = sorted(glob.glob("data/raw/**/LOCAL_PEOPLE_DONG_*.csv", recursive=True))
    sales_files = sorted(glob.glob("data/raw/**/*추정매출*행정동*.csv", recursive=True))
    if not pop_files or not sales_files:
        sys.exit("data/raw/ 에 생활인구 CSV와 추정매출-행정동 CSV를 넣어주세요.")

    # ---- 생활인구 ----
    p = read_population(pop_files)
    days = f"{p['date'].min():%Y.%m.%d}~{p['date'].max():%Y.%m.%d}"
    all_avg = p.groupby(["행정동코드", "hour"])["y2039"].mean().unstack(0)
    fri_avg = p[p.dow == 4].groupby(["행정동코드", "hour"])["y2039"].mean().unstack(0)

    # ---- 추정매출 ----
    s = pd.concat(pd.read_csv(f, encoding="cp949", dtype={"행정동_코드": str, "기준_년분기_코드": str})
                  for f in sales_files)
    s = s[s["행정동_코드"].isin(DONGS)].copy()
    quarters = sorted(s["기준_년분기_코드"].unique())
    s["night"] = s["시간대_21~24_매출_금액"] + s["시간대_00~06_매출_금액"]
    s["group"] = s["서비스_업종_코드_명"].map(group_of)

    summary = []
    for code, name in DONGS.items():
        d = s[s["행정동_코드"] == code]
        night_total = d["night"].sum()
        by_group = d.groupby("group")["night"].sum() / night_total * 100
        by_ind = (d.groupby("서비스_업종_코드_명")["night"].sum() / night_total * 100).sort_values(ascending=False)
        pop18, pop22 = all_avg.loc[18, code], all_avg.loc[22, code]
        summary.append({
            "code": code,
            "name": name,
            "pop_18": round(pop18),
            "pop_22": round(pop22),
            "drop_pct": round((pop18 - pop22) / pop18 * 100, 1),
            "night_pop": round(all_avg.loc[[21, 22, 23], code].mean()),
            "night_pop_fri": round(fri_avg.loc[[21, 22, 23], code].mean()),
            "night_sales_eok": round(night_total / 1e8, 1),
            "night_share_pct": round(night_total / d["당월_매출_금액"].sum() * 100, 1),
            "groups": {g: round(float(by_group.get(g, 0)), 1) for g in [*GROUPS, OTHER]},
            "top_industries": [{"name": k, "pct": round(float(v), 1)} for k, v in by_ind.head(5).items()],
        })

    # ---- 후보 상권 점수 ----
    df = pd.DataFrame(summary)
    df["leisure"] = df["groups"].map(lambda g: g["술 없는 여가"])
    df["score"] = (W_DEMAND * minmax(df["night_pop"]) + W_DROP * minmax(df["drop_pct"])
                   + W_GAP * minmax(-df["leisure"])) * 100
    df["rank"] = df["score"].rank(ascending=False, method="min").astype(int)
    for row, (_, r) in zip(summary, df.iterrows()):
        row["score"] = round(float(r["score"]), 1)
        row["rank"] = int(r["rank"])
        row["reasons"] = [
            f"밤 9~12시 20~39세 생활인구 평균 {r['night_pop']:,}명",
            f"저녁 6시 → 밤 10시 20~39세 {r['drop_pct']}% 감소",
            f"야간 매출 중 술 없는 여가 비중 {r['leisure']}%, 주점 {row['groups']['주점']}%",
        ]
    summary.sort(key=lambda x: x["rank"])

    out = {
        "meta": {
            "population_source": f"행정동 단위 서울 생활인구(내국인), {days}, 20~39세",
            "sales_source": f"서울시 상권분석서비스(추정매출-행정동), {quarters[0]}~{quarters[-1]} 분기 합계",
            "night_definition": "야간 매출 = 21~24시 + 00~06시",
            "score_definition": f"야간 20~39세 인구 {int(W_DEMAND*100)}% + 저녁→밤 감소율 {int(W_DROP*100)}% + 술 없는 여가 비중이 낮을수록 {int(W_GAP*100)}% (4개 동 안에서 0~1로 정규화)",
            "note": "한식음식점 야간 매출에는 주류 판매가 섞여 있을 수 있음",
        },
        "hours": HOURS,
        "population": {
            code: {
                "all_days": [round(float(all_avg.loc[h, code])) for h in HOURS],
                "friday": [round(float(fri_avg.loc[h, code])) for h in HOURS],
            }
            for code in DONGS
        },
        "dongs": summary,
    }
    with open("data/processed/night_analysis.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)

    print(f"생활인구 {len(pop_files)}개 파일, 추정매출 {len(sales_files)}개 파일 → data/processed/night_analysis.json")
    for r in summary:
        print(f"  {r['rank']}위 {r['name']} (점수 {r['score']}): " + " / ".join(r["reasons"]))


if __name__ == "__main__":
    main()
