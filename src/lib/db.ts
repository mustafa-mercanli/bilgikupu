import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dataDirectory = path.join(process.cwd(), "data");
fs.mkdirSync(dataDirectory, { recursive: true });

const globalForDatabase = globalThis as typeof globalThis & {
  riddleDatabase?: Database.Database;
};

export const db =
  globalForDatabase.riddleDatabase ??
  new Database(path.join(dataDirectory, "riddles.db"));

globalForDatabase.riddleDatabase = db;
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_option INTEGER NOT NULL CHECK (correct_option BETWEEN 0 AND 3),
    correct_count INTEGER NOT NULL DEFAULT 0,
    incorrect_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    username_key TEXT NOT NULL,
    country_code TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    wrong_answer_limit INTEGER NOT NULL DEFAULT 3,
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );

  CREATE INDEX IF NOT EXISTS game_sessions_username_key_idx
    ON game_sessions (username_key);

  CREATE TABLE IF NOT EXISTS session_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL,
    selected_option INTEGER NOT NULL CHECK (selected_option BETWEEN 0 AND 3),
    correct_option INTEGER NOT NULL CHECK (correct_option BETWEEN 0 AND 3),
    is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
    answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (session_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );
`);

db.transaction(() => {
  const gameSessionColumns = db
    .prepare("PRAGMA table_info(game_sessions)")
    .all() as { name: string }[];
  if (!gameSessionColumns.some((column) => column.name === "wrong_answer_limit")) {
    db.exec(
      "ALTER TABLE game_sessions ADD COLUMN wrong_answer_limit INTEGER NOT NULL DEFAULT 3",
    );
  }
}).immediate();

const seedQuestions = [
  {
    prompt: "Gündüz gökyüzünde parlar, gece ortaya çıkar ve şekli değişir. Nedir?",
    options: ["Güneş", "Ay", "Bulut", "Uçak"],
    correctOption: 1,
  },
  {
    prompt: "Dört ayağı var ama yürüyemez. Üzerinde yemek yeriz. Nedir?",
    options: ["Kedi", "Sandalye", "Masa", "At"],
    correctOption: 2,
  },
  {
    prompt: "Yağmurdan sonra gökyüzünde rengârenk görünür. Nedir?",
    options: ["Gökkuşağı", "Yıldız", "Şimşek", "Kar"],
    correctOption: 0,
  },
  {
    prompt: "Sarıdır, maymunlar çok sever ve kabuğunu soyarak yeriz. Nedir?",
    options: ["Elma", "Muz", "Portakal", "Üzüm"],
    correctOption: 1,
  },
  {
    prompt: "Sayfaları vardır ama ağaç değildir; içinde hikâyeler yaşar. Nedir?",
    options: ["Kitap", "Yastık", "Pencere", "Saat"],
    correctOption: 0,
  },
];

const questionCount = db
  .prepare("SELECT COUNT(*) AS count FROM questions")
  .get() as { count: number };

if (questionCount.count === 0) {
  const insertQuestion = db.prepare(
    "INSERT INTO questions (prompt, options_json, correct_option) VALUES (?, ?, ?)",
  );
  const seed = db.transaction(() => {
    for (const question of seedQuestions) {
      insertQuestion.run(
        question.prompt,
        JSON.stringify(question.options),
        question.correctOption,
      );
    }
  });
  seed();
}

db.prepare(
  `INSERT OR IGNORE INTO app_settings (key, value)
   VALUES ('questions_per_game', ?)`,
).run(questionCount.count);
db.prepare(
  `INSERT OR IGNORE INTO app_settings (key, value)
   VALUES ('max_wrong_answers', 3)`,
).run();

export type QuestionRow = {
  id: number;
  prompt: string;
  options_json: string;
  correct_option: number;
  correct_count: number;
  incorrect_count: number;
};

export function parseOptions(optionsJson: string): string[] {
  return JSON.parse(optionsJson) as string[];
}
