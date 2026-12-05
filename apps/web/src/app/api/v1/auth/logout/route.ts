import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http/responses";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
