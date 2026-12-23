import { listProducts, registerProduct } from "@/lib/reservations";

export function GET(request: Request) {
  return listProducts(request, "deals");
}

export function POST(request: Request) {
  return registerProduct(request, "deals");
}
