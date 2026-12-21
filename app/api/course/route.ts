import { NextResponse } from "next/server";
import { planCourses, type CourseRequest } from "@/lib/course";

// POST /api/course
// 요청·응답 형식: docs/api_course_spec.md
export async function POST(request: Request) {
  let body: CourseRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "BAD_REQUEST", message: "요청 본문이 JSON이 아니에요." }, { status: 400 });
  }

  const required = ["location", "start_time", "party_size", "budget_per_person"] as const;
  const missing = required.filter((k) => body[k] === undefined || body[k] === null);
  if (missing.length > 0) {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: `필수 값이 없어요: ${missing.join(", ")}` },
      { status: 400 },
    );
  }
  if (!/^\d{1,2}:\d{2}$/.test(body.start_time)) {
    return NextResponse.json({ error: "BAD_REQUEST", message: "start_time은 \"21:00\" 형식이어야 해요." }, { status: 400 });
  }

  const result = planCourses(body);
  if ("error" in result) {
    const status = result.error === "NO_COURSE" ? 404 : 400;
    return NextResponse.json(result, { status });
  }
  return NextResponse.json(result);
}
