import { supabase } from "@/lib/supabase";
import places from "@/data/processed/places.json";

export async function GET() {
  const { data, error } = await supabase.from("places").select("*").order("id");
  if (error) return Response.json({ error: "PLACES_UNAVAILABLE" }, { status: 503 });
  return Response.json(
    data.length ? { items: data, source: "Supabase" } : { items: places, source: "places.json (임시)" },
  );
}
