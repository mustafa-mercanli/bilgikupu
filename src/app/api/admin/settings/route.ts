import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

function getSettings() {
  const questionCount = db
    .prepare("SELECT COUNT(*) AS count FROM questions")
    .get() as { count: number };
  const setting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get("questions_per_game") as { value: number } | undefined;
  const configuredQuestionsPerGame = setting?.value ?? questionCount.count;

  return {
    configuredQuestionsPerGame,
    effectiveQuestionsPerGame: Math.min(
      configuredQuestionsPerGame,
      questionCount.count,
    ),
    availableQuestions: questionCount.count,
  };
}

export async function GET() {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Admin girişi gerekli." }, { status: 401 });
  }

  return NextResponse.json(getSettings(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Admin girişi gerekli." }, { status: 401 });
  }

  let body: { questionsPerGame?: unknown };
  try {
    body = (await request.json()) as { questionsPerGame?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  if (
    !Number.isSafeInteger(body.questionsPerGame) ||
    (body.questionsPerGame as number) < 1
  ) {
    return NextResponse.json(
      { error: "Oyun başına soru sayısı en az 1 olan bir tam sayı olmalı." },
      { status: 400 },
    );
  }

  const currentQuestionCount = db
    .prepare("SELECT COUNT(*) AS count FROM questions")
    .get() as { count: number };
  if (currentQuestionCount.count === 0) {
    return NextResponse.json(
      { error: "Önce en az bir soru eklemelisiniz." },
      { status: 409 },
    );
  }

  const questionsPerGame = Math.min(
    body.questionsPerGame as number,
    currentQuestionCount.count,
  );
  db.prepare(
    `INSERT INTO app_settings (key, value)
     VALUES ('questions_per_game', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(questionsPerGame);

  return NextResponse.json({
    ...getSettings(),
    capped: questionsPerGame < (body.questionsPerGame as number),
  });
}
