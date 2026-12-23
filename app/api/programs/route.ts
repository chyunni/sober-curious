import { listProducts, registerProduct } from "@/lib/reservations";

export function GET(request: Request) {
  return listProducts(request, "programs");
}

export function POST(request: Request) {
  return registerProduct(request, "programs");
}
