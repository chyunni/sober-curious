"""
places_candidates.csv의 빈 좌표·주소·행정동을 카카오 로컬 API로 채워서 저장한다.

실행 (레포 루트에서):
    python scripts/geocode_places.py

입력:  data/processed/places_candidates.csv
출력:  data/processed/places_checked.csv  - 확인용 (카카오 검색 결과 이름·업종 포함)
       data/processed/places.csv          - Supabase import용 (schema.sql 컬럼만)
"""
import os
import sys
import time

import pandas as pd
import requests
from dotenv import load_dotenv

load_dotenv(".env.local")
KEY = os.getenv("KAKAO_REST_KEY")
if not KEY:
    sys.exit("KAKAO_REST_KEY가 .env.local에 없어요")

HEADERS = {"Authorization": f"KakaoAK {KEY}"}
CENTER = {"x": "127.0557", "y": "37.5446"}  # 성수역 근처
TARGET_DONGS = {"성수1가1동", "성수1가2동", "성수2가1동", "성수2가3동"}

IN_PATH = "data/processed/places_candidates.csv"
CHECK_PATH = "data/processed/places_checked.csv"
OUT_PATH = "data/processed/places.csv"

SCHEMA_COLS = [
    "name", "category", "tags", "description", "address", "lat", "lng",
    "dong_code", "dong_name", "open_min", "close_min", "duration_min",
    "price_per_person", "alcohol_free_ok", "has_na_menu", "solo_ok",
    "requires_reservation", "reservation_url", "image_url", "source",
]


def region_h(x, y):
    """좌표 → 행정동 코드(8자리, 생활인구·추정매출과 같은 형식)와 행정동 이름"""
    r = requests.get(
        "https://dapi.kakao.com/v2/local/geo/coord2regioncode.json",
        headers=HEADERS,
        params={"x": x, "y": y},
        timeout=10,
    )
    r.raise_for_status()
    for d in r.json()["documents"]:
        if d["region_type"] == "H":
            return d["code"][:8], d["region_3depth_name"]
    return "", ""


def search_in_area(query, used):
    """키워드 검색 결과 중 성수 4개 동 안에 있고, 앞에서 안 쓴 곳을 고른다.
    4개 동 안에 없으면 첫 번째 결과를 돌려주고 out=True로 표시한다."""
    r = requests.get(
        "https://dapi.kakao.com/v2/local/search/keyword.json",
        headers=HEADERS,
        params={"query": query, **CENTER, "radius": 2000, "sort": "accuracy", "size": 15},
        timeout=10,
    )
    r.raise_for_status()
    docs = [d for d in r.json()["documents"] if d["place_name"] not in used]
    if not docs:
        return None, "", "", False
    for d in docs:
        code, dong = region_h(d["x"], d["y"])
        time.sleep(0.05)
        if dong in TARGET_DONGS:
            return d, code, dong, False
    code, dong = region_h(docs[0]["x"], docs[0]["y"])
    return docs[0], code, dong, True


def read_candidates(path):
    """Numbers·엑셀로 저장하면서 생기는 BOM이나 표 이름 줄을 건너뛰고 읽는다."""
    with open(path, encoding="utf-8-sig") as f:
        lines = f.readlines()
    header_idx = next((i for i, l in enumerate(lines) if l.startswith("name,")), None)
    if header_idx is None:
        sys.exit(f"{path} 안에 'name,'으로 시작하는 열 이름 줄이 없어요. 첫 줄을 확인해 주세요.")
    return pd.read_csv(path, dtype=str, keep_default_na=False,
                       encoding="utf-8-sig", skiprows=header_idx)


df = read_candidates(IN_PATH)
df["kakao_name"] = ""
df["kakao_category"] = ""
problems = []
used = set()

for i, row in df.iterrows():
    query = row["search_query"] or row["name"]

    if row["lat"] and row["lng"]:
        code, dong = region_h(row["lng"], row["lat"])
        out = dong not in TARGET_DONGS
    else:
        doc, code, dong, out = search_in_area(query, used)
        if doc is None:
            problems.append(f"[{i}] {query}: 검색 결과 없음")
            continue
        used.add(doc["place_name"])
        df.at[i, "lat"] = doc["y"]
        df.at[i, "lng"] = doc["x"]
        df.at[i, "kakao_name"] = doc["place_name"]
        df.at[i, "kakao_category"] = doc["category_name"]
        if not row["name"]:
            df.at[i, "name"] = doc["place_name"]
        if not row["address"]:
            df.at[i, "address"] = doc["road_address_name"] or doc["address_name"]

    df.at[i, "dong_code"] = code
    df.at[i, "dong_name"] = dong
    if out:
        problems.append(f"[{i}] {df.at[i, 'name']}: 4개 동 밖 ({dong})")

    time.sleep(0.1)

# 코스 알고리즘에 꼭 필요한 값이 비어 있는 행
for i, row in df.iterrows():
    missing = [c for c in ["open_min", "close_min", "price_per_person"] if not row[c]]
    if missing:
        problems.append(f"[{i}] {row['name']}: 비어 있음 - {', '.join(missing)}")

df.to_csv(CHECK_PATH, index=False, encoding="utf-8-sig")
df[SCHEMA_COLS].to_csv(OUT_PATH, index=False, encoding="utf-8")

print(f"완료: {len(df)}곳 → {CHECK_PATH}, {OUT_PATH}")
if problems:
    print(f"\n확인할 것 {len(problems)}개:")
    for p in problems:
        print(" -", p)
