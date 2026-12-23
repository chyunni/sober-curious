import { useEffect, useRef, useState } from "react";
import type { Venue } from "./ui";

type Point = { getLat(): number };
type Bounds = { extend(p: Point): void };
type MapView = { setBounds(b: Bounds): void; relayout(): void };
type Maps = {
  load(fn: () => void): void;
  LatLng: new (lat: number, lng: number) => Point;
  LatLngBounds: new () => Bounds;
  Map: new (el: HTMLElement, options: { center: Point; level: number }) => MapView;
  CustomOverlay: new (options: {
    content: HTMLElement;
    position: Point;
    map: MapView;
    clickable: boolean;
  }) => { setMap(map: null): void };
};
declare global {
  interface Window {
    kakao?: { maps: Maps };
  }
}

let sdk: Promise<Maps> | undefined;
function loadMaps() {
  if (sdk) return sdk;
  sdk = new Promise<Maps>((resolve, reject) => {
    const key = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
    if (!key) {
      reject();
      return;
    }
    const script = document.createElement("script");
    const timer = setTimeout(reject, 10000);
    script.src =
      "https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey=" + encodeURIComponent(key);
    script.onerror = () => reject();
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps?.load) {
        reject();
        return;
      }
      maps.load(() => {
        clearTimeout(timer);
        resolve(maps);
      });
    };
    document.head.append(script);
  });
  return sdk;
}

export default function Kakao({
  places,
  select,
  numbered = false,
}: {
  places: Venue[];
  select: (p: Venue) => void;
  numbered?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("지도를 불러오는 중…");
  useEffect(() => {
    const el = container.current!;
    let disposed = false;
    let clean = () => {};
    loadMaps()
      .then((maps) => {
        if (disposed) return;
        const points = places.map((p) => new maps.LatLng(p.lat, p.lng));
        const view = new maps.Map(el, { center: points[0], level: 3 });
        const bounds = new maps.LatLngBounds();
        const overlays = points.map((position, i) => {
          bounds.extend(position);
          const button = document.createElement("button");
          button.className = "marker";
          button.type = "button";
          button.textContent = numbered ? String(i + 1) : "";
          button.setAttribute("aria-label", places[i].name);
          button.title = places[i].name;
          button.onclick = () => select(places[i]);
          return new maps.CustomOverlay({ content: button, position, map: view, clickable: true });
        });
        const fit = () => {
          view.relayout();
          if (points.length > 1) view.setBounds(bounds);
        };
        const observer = new ResizeObserver(fit);
        observer.observe(el);
        fit();
        setStatus("");
        clean = () => {
          observer.disconnect();
          overlays.forEach((o) => o.setMap(null));
          el.replaceChildren();
        };
      })
      .catch(() => {
        if (!disposed) setStatus("카카오맵을 열 수 없어요. 아래 목록에서 장소를 선택해 주세요.");
      });
    return () => {
      disposed = true;
      clean();
    };
  }, [places, select, numbered]);
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#11141c]">
      <div ref={container} className="h-[235px] md:h-[405px]" />
      {status && (
        <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center">
          {status}
        </p>
      )}
    </div>
  );
}
