import { estimate, type Plan } from "./itinerary";
import { price } from "./ui";

export default function CourseCost({ plan }: { plan: Plan }) {
  const { before, discount, after } = estimate(plan);
  if (!discount) return null;
  return (
    <section className="card stack !gap-2 text-sm">
      <b>예약 할인 반영 · {plan.party}명 합계</b>
      <div className="flex justify-between">
        할인 전 예상 비용<span>{price(before)}</span>
      </div>
      <div className="flex justify-between">
        할인액<strong>−{price(discount)}</strong>
      </div>
      <div className="flex justify-between">
        할인 적용 예상 비용<strong>{price(after)}</strong>
      </div>
      <small>이 코스와 조건이 같은 모의 결제만 장소당 한 번 반영했어요.</small>
    </section>
  );
}
