"""
places.csv → places.json  (코스 알고리즘이 읽는 파일)

실행 (레포 루트에서):
    python3 scripts/build_places_json.py

id는 CSV 행 순서대로 1부터 매긴다. Supabase에 같은 순서로 import하면 id가 그대로 맞는다.
"""
import json

import pandas as pd

IN_PATH = "data/processed/places.csv"
OUT_PATH = "data/processed/places.json"


def to_bool(v):
    return str(v).strip().lower() == "true"


def to_int(v, default=0):
    v = str(v).strip()
    return int(float(v)) if v else default


df = pd.read_csv(IN_PATH, dtype=str, keep_default_na=False)
out = []
for idx, r in df.iterrows():
    if not r["lat"] or not r["lng"]:
        print(f"좌표 없음 - 건너뜀: {r['name']}")
        continue
    out.append({
        "id": idx + 1,
        "name": r["name"],
        "category": r["category"],
        "tags": [t.strip() for t in r["tags"].strip("{}").split(",") if t.strip()],
        "description": r["description"],
        "address": r["address"],
        "lat": float(r["lat"]),
        "lng": float(r["lng"]),
        "dong_code": r["dong_code"],
        "dong_name": r["dong_name"],
        "open_min": to_int(r["open_min"], 0),
        "close_min": to_int(r["close_min"], 1440),
        "duration_min": to_int(r["duration_min"], 60),
        "price_per_person": to_int(r["price_per_person"], 0),
        "alcohol_free_ok": to_bool(r["alcohol_free_ok"]),
        "has_na_menu": to_bool(r["has_na_menu"]),
        "solo_ok": to_bool(r["solo_ok"]),
        "requires_reservation": to_bool(r["requires_reservation"]),
        "reservation_url": r["reservation_url"] or None,
        "source": r["source"],
    })

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)

print(f"{len(out)}곳 → {OUT_PATH}")
