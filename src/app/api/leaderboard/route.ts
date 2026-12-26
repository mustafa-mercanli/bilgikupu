import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

type LeaderRow = {
  username: string;
  country_code: string;
  score: number;
  total_answers: number;
  sessions: number;
};

export async function GET() {
  const leaders = db
    .prepare(
      `SELECT
         (SELECT recent.username FROM game_sessions AS recent
          WHERE recent.username_key = session.username_key
          ORDER BY recent.started_at DESC, recent.rowid DESC LIMIT 1) AS username,
         (SELECT recent.country_code FROM game_sessions AS recent
          WHERE recent.username_key = session.username_key
          ORDER BY recent.started_at DESC, recent.rowid DESC LIMIT 1) AS country_code,
         SUM(answer.is_correct) AS score,
         COUNT(*) AS total_answers,
         COUNT(DISTINCT session.id) AS sessions
       FROM game_sessions AS session
       JOIN session_answers AS answer ON answer.session_id = session.id
       GROUP BY session.username_key
       ORDER BY score DESC,
                (SUM(answer.is_correct) * 1.0 / COUNT(*)) DESC,
                username COLLATE NOCASE ASC
       LIMIT 10`,
    )
    .all() as LeaderRow[];

  return NextResponse.json(
    leaders.map((leader) => ({
      username: leader.username,
      countryCode: leader.country_code,
      score: leader.score,
      totalAnswers: leader.total_answers,
      sessions: leader.sessions,
    })),
    { headers: { "Cache-Control": "no-store" } },
  );
}
