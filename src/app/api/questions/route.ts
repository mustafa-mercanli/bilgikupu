import { NextResponse } from "next/server";
import { db, parseOptions, type QuestionRow } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const questions = db
    .prepare(
      "SELECT id, prompt, options_json FROM questions ORDER BY id ASC",
    )
    .all() as Pick<QuestionRow, "id" | "prompt" | "options_json">[];

  return NextResponse.json(
    questions.map(({ id, prompt, options_json }) => ({
      id,
      prompt,
      options: parseOptions(options_json),
    })),
    { headers: { "Cache-Control": "no-store" } },
  );
}
