import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db, parseOptions, type QuestionRow } from "@/lib/db";
import { isCountryCode } from "@/lib/countries";

export const runtime = "nodejs";

type QuestionSnapshot = {
  id: number;
  prompt: string;
  options: string[];
  correctOption: number;
};

type SessionRow = {
  id: string;
  username: string;
  country_code: string;
  questions_json: string;
  wrong_answer_limit: number;
  started_at: string;
  completed_at: string | null;
};

type AnswerRow = {
  question_id: number;
  selected_option: number;
  correct_option: number;
  is_correct: number;
};

function publicSession(session: SessionRow) {
  const questions = JSON.parse(session.questions_json) as QuestionSnapshot[];
  const answers = db
    .prepare(
      `SELECT question_id, selected_option, correct_option, is_correct
       FROM session_answers WHERE session_id = ? ORDER BY id ASC`,
    )
    .all(session.id) as AnswerRow[];

  return {
    id: session.id,
    username: session.username,
    countryCode: session.country_code,
    maxWrongAnswers: session.wrong_answer_limit,
    questions: questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
    answers: answers.map((answer) => ({
      questionId: answer.question_id,
      selectedOption: answer.selected_option,
      correctOption: answer.correct_option,
      correct: answer.is_correct === 1,
    })),
    startedAt: session.started_at,
    completedAt: session.completed_at,
  };
}

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("id");
  if (!sessionId) {
    return NextResponse.json({ error: "Oturum numarası gerekli." }, { status: 400 });
  }

  const session = db
    .prepare(
      `SELECT id, username, country_code, questions_json, wrong_answer_limit,
              started_at, completed_at
       FROM game_sessions WHERE id = ?`,
    )
    .get(sessionId) as SessionRow | undefined;
  if (!session) {
    return NextResponse.json({ error: "Oyun oturumu bulunamadı." }, { status: 404 });
  }

  return NextResponse.json(
    { session: publicSession(session) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

type CreateSessionBody = {
  username?: unknown;
  countryCode?: unknown;
};

export async function POST(request: Request) {
  let body: CreateSessionBody;
  try {
    body = (await request.json()) as CreateSessionBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  if (
    username.length < 1 ||
    username.length > 24 ||
    !/^[\p{L}\p{N} ._-]+$/u.test(username)
  ) {
    return NextResponse.json(
      { error: "Kullanıcı adı 1-24 karakter olmalı; harf ve rakam kullan." },
      { status: 400 },
    );
  }
  const countryCode =
    body.countryCode === "" || body.countryCode === undefined
      ? ""
      : body.countryCode;
  if (!isCountryCode(countryCode) && countryCode !== "") {
    return NextResponse.json({ error: "Ülke seçimi geçersiz." }, { status: 400 });
  }

  const questionRows = db
    .prepare(
      `SELECT id, prompt, options_json, correct_option, correct_count, incorrect_count
       FROM questions`,
    )
    .all() as QuestionRow[];
  if (questionRows.length === 0) {
    return NextResponse.json(
      { error: "Oyun için henüz soru eklenmemiş." },
      { status: 409 },
    );
  }

  const setting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get("questions_per_game") as { value: number } | undefined;
  const questionsPerGame = Math.min(
    setting?.value ?? questionRows.length,
    questionRows.length,
  );
  const maxWrongAnswersSetting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get("max_wrong_answers") as { value: number } | undefined;
  const maxWrongAnswers = maxWrongAnswersSetting?.value ?? 3;

  for (let index = questionRows.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [questionRows[index], questionRows[swapIndex]] = [
      questionRows[swapIndex],
      questionRows[index],
    ];
  }

  const questions: QuestionSnapshot[] = questionRows.map((question) => ({
    id: question.id,
    prompt: question.prompt,
    options: parseOptions(question.options_json),
    correctOption: question.correct_option,
  })).slice(0, questionsPerGame);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO game_sessions
     (id, username, username_key, country_code, questions_json, wrong_answer_limit)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    username,
    username.toLocaleLowerCase("tr-TR"),
    countryCode,
    JSON.stringify(questions),
    maxWrongAnswers,
  );

  const session = db
    .prepare(
      `SELECT id, username, country_code, questions_json, wrong_answer_limit,
              started_at, completed_at
       FROM game_sessions WHERE id = ?`,
    )
    .get(id) as SessionRow;

  return NextResponse.json(
    { session: publicSession(session) },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
