import { productDetail } from "@/lib/reservations";

export async function GET(_request: Request, context: RouteContext<"/api/programs/[id]">) {
  return productDetail("programs", (await context.params).id);
}
