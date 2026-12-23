import { reserve } from "@/lib/reservations";

export function POST(request: Request) {
  return reserve(request, "program");
}
