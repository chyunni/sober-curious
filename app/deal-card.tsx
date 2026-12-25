import { dateLabel, type Deal } from "./offers";
import { price } from "./ui";

export function DealPrice({ item }: { item: Deal }) {
  return (
    <div className="sale">
      <span className="badge mint">{item.discount_percent}% 할인</span>
      <del>정상가 {price(item.original_price)}</del>
      <strong>1인 {price(item.sale_price)}</strong>
    </div>
  );
}

export function DealCard({ item, origin }: { item: Deal; origin: string }) {
  return (
    <a className="card deal-card" href={"#deals/" + item.id + "/" + origin}>
      <DealPrice item={item} />
      <div className="deal-info">
        <small>
          {dateLabel(item)} · 잔여 {item.remaining}석
        </small>
        <span>할인 예약하기 ›</span>
      </div>
    </a>
  );
}
