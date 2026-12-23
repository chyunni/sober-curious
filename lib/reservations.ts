import "server-only";
import { timingSafeEqual } from "node:crypto";
import { supabase } from "@/lib/supabase";
import { serverSupabase } from "@/lib/supabase-server";

type Product = "programs" | "deals";
type Fields = Record<string, unknown>;
const errors = {
  BAD_REQUEST: [400, "입력값을 확인해 주세요."],
  FORBIDDEN: [403, "등록 권한이 없습니다."],
  NOT_FOUND: [404, "상품 또는 장소를 찾을 수 없습니다."],
  CLOSED: [409, "예약이 마감됐어요."],
  INSUFFICIENT_CAPACITY: [409, "남은 인원이 부족해요. 인원을 다시 선택해 주세요."],
  REQUEST_CONFLICT: [409, "이미 다른 요청에 사용된 요청 ID입니다."],
  INTERNAL_ERROR: [500, "요청을 처리하지 못했습니다."],
} as const;

function failure(error: keyof typeof errors) {
  const [status, message] = errors[error];
  return Response.json({ error, message }, { status });
}

function dbFailure({ code, message }: { code: string; message: string }) {
  if (code === "P0001" && Object.hasOwn(errors, message))
    return failure(message as keyof typeof errors);
  if (code === "23505") return failure("REQUEST_CONFLICT");
  if (code === "23503") return failure("NOT_FOUND");
  if (["23502", "23514", "22003", "22007", "22008", "22P02"].includes(code))
    return failure("BAD_REQUEST");
  return failure("INTERNAL_ERROR");
}

class BadInput extends Error {}

async function handle(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (error) {
    return failure(error instanceof BadInput ? "BAD_REQUEST" : "INTERNAL_ERROR");
  }
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new BadInput();
}

async function body(request: Request, allowed: string[]): Promise<Fields> {
  check(request.headers.get("content-type")?.split(";")[0].trim() === "application/json");
  const data = await request.json().catch(() => null);
  check(data && typeof data === "object" && !Array.isArray(data));
  check(Object.keys(data).every(key => allowed.includes(key)));
  return data;
}

function integer(value: unknown, min = 1, max = 2147483647) {
  check(typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}

function id(value: string) {
  check(/^[1-9]\d*$/.test(value));
  return integer(Number(value), 1, Number.MAX_SAFE_INTEGER);
}

function day(value: string) {
  check(/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value));
  const ms = Date.parse(value);
  check(Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value));
  return ms - 9 * 3600000;
}

function instant(value: unknown) {
  check(typeof value === "string" &&
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(value));
  day(value.slice(0, 10));
  const ms = Date.parse(value);
  check(Number.isFinite(ms));
  return ms;
}

function kst(ms: number) {
  return new Date(ms + 9 * 3600000).toISOString().slice(0, -1) + "+09:00";
}

function product(row: Fields) {
  const start = Date.parse(String(row.starts_at));
  const remaining = Number(row.capacity) - Number(row.reserved_count);
  const place = row.places as { name: string };
  const fields = { ...row };
  delete fields.places;
  delete fields.created_at;
  return {
    ...fields, place_name: place.name, remaining,
    starts_at: kst(start), ends_at: kst(Date.parse(String(row.ends_at))),
    can_reserve: remaining > 0 && start > Date.now(),
  };
}

export function listProducts(request: Request, table: Product) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    for (const key of params.keys())
      check(["place_id", "date"].includes(key) && params.getAll(key).length === 1);
    const query = supabase.from(table).select("*,places(name)")
      .not("title", "like", "[검증용]%").order("starts_at").order("id");
    const place = params.get("place_id");
    const date = params.get("date");
    if (place !== null) query.eq("place_id", id(place));
    if (date !== null) {
      const start = day(date);
      query.gte("starts_at", kst(start)).lt("starts_at", kst(start + 86400000));
    }
    const { data, error } = await query;
    if (error) return dbFailure(error);
    return Response.json({ items: data.map(product) });
  });
}

export function productDetail(table: Product, rawId: string) {
  return handle(async () => {
    const { data, error } = await supabase.from(table).select("*,places(name)")
      .eq("id", id(rawId)).maybeSingle();
    if (error) return dbFailure(error);
    return data ? Response.json(product(data)) : failure("NOT_FOUND");
  });
}

function isAdmin(request: Request) {
  const token = process.env.DEMO_ADMIN_TOKEN;
  if (!token || token.length < 32) return false;
  const expected = Buffer.from("Bearer " + token);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function registerProduct(request: Request, table: Product) {
  return handle(async () => {
    if (!isAdmin(request)) return failure("FORBIDDEN");
    const program = table === "programs";
    const names = program ? ["merchant_name", "crew_name"] : ["operator_name"];
    const extra = program ? ["sponsor_name", "price_per_person", "min_participants"]
      : ["original_price", "discount_percent"];
    const input = await body(request, [
      "place_id", "title", "description", "registered_by", "starts_at", "ends_at", "capacity",
      ...names, ...extra,
    ]);
    const placeId = integer(input.place_id, 1, Number.MAX_SAFE_INTEGER);
    const capacity = integer(input.capacity);
    check(input.registered_by === "merchant" || input.registered_by === "crew");
    check(input.description === undefined || typeof input.description === "string");
    if (input.sponsor_name != null) names.push("sponsor_name");
    for (const key of ["title", ...names]) {
      const value = input[key];
      check(typeof value === "string" && value.trim());
      input[key] = value.trim();
    }
    check(instant(input.starts_at) < instant(input.ends_at));
    const price = program ? integer(input.price_per_person, 0) : integer(input.original_price);
    check(Number.isSafeInteger(price * capacity));
    if (program) integer(input.min_participants, 1, capacity);
    else check(price * integer(input.discount_percent, 1, 99) >= 100);

    // places는 공개 읽기 권한으로만 조회한다.
    const place = await supabase.from("places").select("name").eq("id", placeId).maybeSingle();
    if (place.error) return dbFailure(place.error);
    if (!place.data) return failure("NOT_FOUND");
    const { data, error } = await serverSupabase().from(table).insert(input).select().single();
    if (error) return dbFailure(error);
    return Response.json(product({ ...data, places: place.data }), { status: 201 });
  });
}

export function reserve(request: Request, kind: "program" | "deal") {
  return handle(async () => {
    const field = kind + "_id";
    const input = await body(request, [field, "party_size", "request_id",
      ...(kind === "deal" ? ["mock_success"] : [])]);
    check(typeof input.request_id === "string" &&
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(input.request_id));
    if (kind === "deal") check(typeof input.mock_success === "boolean");
    const { data, error } = await serverSupabase().rpc("reserve_" + kind, {
      ["p_" + field]: integer(input[field], 1, Number.MAX_SAFE_INTEGER),
      p_party_size: integer(input.party_size),
      p_request_id: input.request_id,
      ...(kind === "deal" ? { p_mock_success: input.mock_success } : {}),
    }).single<Fields>();
    if (error) return dbFailure(error);
    delete data.created_at;
    return Response.json(data);
  });
}
