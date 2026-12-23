import { productDetail } from "@/lib/reservations";

export async function GET(_request: Request, context: RouteContext<"/api/deals/[id]">) {
  return productDetail("deals", (await context.params).id);
}
