import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

type AnswerRequest = {
  sessionId?: unknown;
  questionId?: unknown;
  selectedOption?: unknown;
};

type SessionRow = {
  id: string;
  questions_json: string;
  wrong_answer_limit: number;
  completed_at: string | null;
};

type QuestionSnapshot = {
  id: number;
  correctOption: number;
};

type SavedAnswer = {
  question_id: number;
  selected_option: number;
  correct_option: number;
  is_correct: number;
};

function answerResponse(answer: SavedAnswer, alreadyAnswered: boolean) {
  return {
    questionId: answer.question_id,
    selectedOption: answer.selected_option,
    correctOption: answer.correct_option,
    correct: answer.is_correct === 1,
    alreadyAnswered,
  };
}

export async function POST(request: Request) {
  let body: AnswerRequest;
  try {
    body = (await request.json()) as AnswerRequest;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const questionId = body.questionId;
  const selectedOption = body.selectedOption;
  if (
    typeof body.sessionId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(body.sessionId) ||
    !Number.isSafeInteger(questionId) ||
    (questionId as number) < 1 ||
    !Number.isInteger(selectedOption) ||
    (selectedOption as number) < 0 ||
    (selectedOption as number) > 3
  ) {
    return NextResponse.json({ error: "Cevap bilgisi geçersiz." }, { status: 400 });
  }

  const session = db
    .prepare(
      "SELECT id, questions_json, wrong_answer_limit, completed_at FROM game_sessions WHERE id = ?",
    )
    .get(body.sessionId) as SessionRow | undefined;
  if (!session) {
    return NextResponse.json({ error: "Oyun oturumu bulunamadı." }, { status: 404 });
  }
  if (session.completed_at) {
    return NextResponse.json({ error: "Bu oyun oturumu tamamlandı." }, { status: 409 });
  }

  const question = (JSON.parse(session.questions_json) as QuestionSnapshot[]).find(
    (item) => item.id === questionId,
  );
  if (!question) {
    return NextResponse.json(
      { error: "Bu soru bu oyun oturumunda bulunmuyor." },
      { status: 404 },
    );
  }

  const saveAnswer = db.transaction(() => {
    const existing = db
      .prepare(
        `SELECT question_id, selected_option, correct_option, is_correct
         FROM session_answers WHERE session_id = ? AND question_id = ?`,
      )
      .get(session.id, questionId) as SavedAnswer | undefined;
    if (existing) return answerResponse(existing, true);

    const correct = selectedOption === question.correctOption;
    const answer: SavedAnswer = {
      question_id: questionId as number,
      selected_option: selectedOption as number,
      correct_option: question.correctOption,
      is_correct: correct ? 1 : 0,
    };

    db.prepare(
      `INSERT INTO session_answers
       (session_id, question_id, selected_option, correct_option, is_correct)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(
      session.id,
      answer.question_id,
      answer.selected_option,
      answer.correct_option,
      answer.is_correct,
    );
    db.prepare(
      `UPDATE questions
       SET correct_count = correct_count + ?, incorrect_count = incorrect_count + ?
       WHERE id = ?`,
    ).run(correct ? 1 : 0, correct ? 0 : 1, questionId);

    const totalAnswers = db
      .prepare("SELECT COUNT(*) AS count FROM session_answers WHERE session_id = ?")
      .get(session.id) as { count: number };
    const incorrectAnswers = db
      .prepare(
        "SELECT COUNT(*) AS count FROM session_answers WHERE session_id = ? AND is_correct = 0",
      )
      .get(session.id) as { count: number };
    const totalQuestions = (
      JSON.parse(session.questions_json) as QuestionSnapshot[]
    ).length;
    if (
      totalAnswers.count >= totalQuestions ||
      incorrectAnswers.count >= session.wrong_answer_limit
    ) {
      db.prepare(
        "UPDATE game_sessions SET completed_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).run(session.id);
    }

    return answerResponse(answer, false);
  });

  return NextResponse.json(saveAnswer());
}
