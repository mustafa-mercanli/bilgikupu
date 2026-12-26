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
  const maxWrongAnswersSetting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get("max_wrong_answers") as { value: number } | undefined;

  return {
    configuredQuestionsPerGame,
    effectiveQuestionsPerGame: Math.min(
      configuredQuestionsPerGame,
      questionCount.count,
    ),
    availableQuestions: questionCount.count,
    maxWrongAnswers: maxWrongAnswersSetting?.value ?? 3,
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

  let body: { questionsPerGame?: unknown; maxWrongAnswers?: unknown };
  try {
    body = (await request.json()) as {
      questionsPerGame?: unknown;
      maxWrongAnswers?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  if (
    !Number.isSafeInteger(body.questionsPerGame) ||
    (body.questionsPerGame as number) < 1 ||
    !Number.isSafeInteger(body.maxWrongAnswers) ||
    (body.maxWrongAnswers as number) < 1
  ) {
    return NextResponse.json(
      {
        error:
          "Oyun başına soru ve maksimum yanlış cevap sayısı en az 1 olan tam sayılar olmalı.",
      },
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
  db.prepare(
    `INSERT INTO app_settings (key, value)
     VALUES ('max_wrong_answers', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(body.maxWrongAnswers as number);

  return NextResponse.json({
    ...getSettings(),
    capped: questionsPerGame < (body.questionsPerGame as number),
  });
}
