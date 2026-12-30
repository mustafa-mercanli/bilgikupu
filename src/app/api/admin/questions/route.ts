import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { db, parseOptions, type QuestionRow } from "@/lib/db";

export const runtime = "nodejs";

function unauthorized() {
  return NextResponse.json({ error: "Admin girişi gerekli." }, { status: 401 });
}

type NewQuestion = {
  prompt?: unknown;
  options?: unknown;
  correctOption?: unknown;
};

type TextCorrectionMode = "uppercase" | "lowercase" | "sentence";

function sentenceCase(text: string): string {
  const characters = Array.from(text.toLocaleLowerCase("tr-TR"));
  const firstCharacter = characters.shift();
  return firstCharacter
    ? `${firstCharacter.toLocaleUpperCase("tr-TR")}${characters.join("")}`
    : "";
}

function correctText(text: string, mode: TextCorrectionMode): string {
  if (mode === "uppercase") return text.toLocaleUpperCase("tr-TR");
  if (mode === "lowercase") return text.toLocaleLowerCase("tr-TR");
  return sentenceCase(text);
}

export async function GET() {
  if (!(await hasAdminSession())) return unauthorized();

  const questions = db
    .prepare(
      "SELECT id, prompt, options_json, correct_option, correct_count, incorrect_count FROM questions ORDER BY id DESC",
    )
    .all() as QuestionRow[];

  return NextResponse.json(
    questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      options: parseOptions(question.options_json),
      correctOption: question.correct_option,
      correctCount: question.correct_count,
      incorrectCount: question.incorrect_count,
    })),
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();

  let body: NewQuestion;
  try {
    body = (await request.json()) as NewQuestion;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const options = body.options;
  const correctOption = body.correctOption;
  if (
    prompt.length < 5 ||
    prompt.length > 500 ||
    !Array.isArray(options) ||
    options.length !== 4 ||
    !options.every(
      (option) =>
        typeof option === "string" &&
        option.trim().length > 0 &&
        option.trim().length <= 120,
    ) ||
    !Number.isInteger(correctOption) ||
    (correctOption as number) < 0 ||
    (correctOption as number) > 3
  ) {
    return NextResponse.json(
      { error: "Bir soru, dört seçenek ve doğru cevap seçimi gerekli." },
      { status: 400 },
    );
  }

  const result = db
    .prepare(
      "INSERT INTO questions (prompt, options_json, correct_option) VALUES (?, ?, ?)",
    )
    .run(
      prompt,
      JSON.stringify((options as string[]).map((option) => option.trim())),
      correctOption,
    );

  return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: "Soru numarası geçersiz." }, { status: 400 });
  }

  const mode = url.searchParams.get("mode");
  if (mode !== "uppercase" && mode !== "lowercase" && mode !== "sentence") {
    return NextResponse.json(
      { error: "Geçerli bir metin düzeltme seçeneği gerekli." },
      { status: 400 },
    );
  }
  const correctionMode = mode as TextCorrectionMode;

  const question = db
    .prepare("SELECT prompt, options_json FROM questions WHERE id = ?")
    .get(id) as { prompt: string; options_json: string } | undefined;
  if (!question) {
    return NextResponse.json({ error: "Soru bulunamadı." }, { status: 404 });
  }

  const prompt = correctText(question.prompt, correctionMode);
  const currentOptions = parseOptions(question.options_json);
  const options = currentOptions.map((option) => correctText(option, correctionMode));
  const corrected =
    prompt !== question.prompt ||
    options.some((option, index) => option !== currentOptions[index]);

  if (corrected) {
    db.prepare("UPDATE questions SET prompt = ?, options_json = ? WHERE id = ?").run(
      prompt,
      JSON.stringify(options),
      id,
    );
  }

  return NextResponse.json({ corrected, prompt, options });
}

export async function DELETE(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: "Soru numarası geçersiz." }, { status: 400 });
  }

  const result = db.prepare("DELETE FROM questions WHERE id = ?").run(id);
  if (result.changes === 0) {
    return NextResponse.json({ error: "Soru bulunamadı." }, { status: 404 });
  }

  return NextResponse.json({ deleted: true });
}
