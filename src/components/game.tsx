"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { countries, type CountryCode } from "@/lib/countries";

type Question = {
  id: number;
  prompt: string;
  options: string[];
};

type SessionAnswer = {
  questionId: number;
  selectedOption: number;
  correctOption: number;
  correct: boolean;
};

type GameSession = {
  id: string;
  username: string;
  countryCode: CountryCode;
  questions: Question[];
  answers: SessionAnswer[];
  maxWrongAnswers: number;
  startedAt: string;
  completedAt: string | null;
};

type Player = {
  username: string;
  countryCode: CountryCode | "";
  sessionId: string;
  currentQuestionId: number | null;
};

type Leader = {
  username: string;
  countryCode: CountryCode | "";
  score: number;
  totalAnswers: number;
  sessions: number;
};

const playerKey = "bilgikupu-player-v1";

function isCountryCode(value: unknown): value is CountryCode {
  return (
    typeof value === "string" &&
    countries.some((country) => country.code === value)
  );
}

function flagFor(countryCode: string) {
  return String.fromCodePoint(
    ...Array.from(countryCode.toUpperCase()).map(
      (letter) => 127397 + letter.charCodeAt(0),
    ),
  );
}

export default function Game() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [countryInput, setCountryInput] = useState<CountryCode | "">("TR");
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);
  const [loadingLeaders, setLoadingLeaders] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(playerKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Player>;
        if (
          typeof parsed.username === "string" &&
          parsed.username.length > 0 &&
          parsed.username.length <= 24 &&
          (isCountryCode(parsed.countryCode) || parsed.countryCode === "") &&
          typeof parsed.sessionId === "string" &&
          /^[0-9a-f-]{36}$/i.test(parsed.sessionId)
        ) {
          setPlayer({
            username: parsed.username,
            countryCode: parsed.countryCode,
            sessionId: parsed.sessionId,
            currentQuestionId:
              Number.isSafeInteger(parsed.currentQuestionId) &&
              (parsed.currentQuestionId as number) > 0
                ? (parsed.currentQuestionId as number)
                : null,
          });
          setUsernameInput(parsed.username);
          setCountryInput(parsed.countryCode);
        } else {
          localStorage.removeItem(playerKey);
        }
      }
    } catch {
      localStorage.removeItem(playerKey);
    }
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!initialized) return;
    try {
      if (player) {
        localStorage.setItem(playerKey, JSON.stringify(player));
      } else {
        localStorage.removeItem(playerKey);
      }
    } catch {
      setError("Tarayıcı bu cihazda kullanıcı bilgisini saklayamadı.");
    }
  }, [initialized, player]);

  const loadLeaderboard = useCallback(async () => {
    setLoadingLeaders(true);
    try {
      const response = await fetch("/api/leaderboard", { cache: "no-store" });
      if (!response.ok) throw new Error("Skor tablosu yüklenemedi.");
      setLeaders((await response.json()) as Leader[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Skor tablosu yüklenemedi.",
      );
    } finally {
      setLoadingLeaders(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const sessionId = player?.sessionId;
  useEffect(() => {
    if (!initialized || !sessionId || session?.id === sessionId) return;
    let cancelled = false;
    const activeSessionId = sessionId;

    async function loadSession() {
      setLoadingSession(true);
      setError("");
      try {
        const response = await fetch(
          `/api/sessions?id=${encodeURIComponent(activeSessionId)}`,
          { cache: "no-store" },
        );
        const result = (await response.json()) as {
          session?: GameSession;
          error?: string;
        };
        if (!response.ok || !result.session) {
          throw new Error(result.error ?? "Oyun oturumu yüklenemedi.");
        }
        if (!cancelled) setSession(result.session);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Oyun oturumu yüklenemedi.",
          );
        }
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    }

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [initialized, session?.id, sessionId]);

  async function createSession(
    username: string,
    countryCode: CountryCode | "",
  ) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, countryCode }),
      });
      const result = (await response.json()) as {
        session?: GameSession;
        error?: string;
      };
      if (!response.ok || !result.session) {
        throw new Error(result.error ?? "Yeni oyun başlatılamadı.");
      }
      const firstQuestion = result.session.questions[0];
      setSession(result.session);
      setPlayer({
        username: result.session.username,
        countryCode: result.session.countryCode,
        sessionId: result.session.id,
        currentQuestionId: firstQuestion?.id ?? null,
      });
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Yeni oyun başlatılamadı.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitPlayer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await createSession(usernameInput.trim(), countryInput);
  }

  const answeredCount = session?.answers.length ?? 0;
  const incorrectCount =
    session?.answers.filter((answer) => !answer.correct).length ?? 0;
  const sessionComplete =
    Boolean(session) &&
    (answeredCount >= (session?.questions.length ?? 0) ||
      incorrectCount >= (session?.maxWrongAnswers ?? 3));

  const currentQuestion = useMemo(() => {
    if (!session) return undefined;
    const savedQuestion = session.questions.find(
      (question) => question.id === player?.currentQuestionId,
    );
    if (savedQuestion) return savedQuestion;
    if (sessionComplete) return undefined;
    return session.questions.find(
      (question) =>
        !session.answers.some((answer) => answer.questionId === question.id),
    );
  }, [player?.currentQuestionId, session, sessionComplete]);

  const currentAnswer = currentQuestion
    ? session?.answers.find(
        (answer) => answer.questionId === currentQuestion.id,
      )
    : undefined;
  const completedScreen = Boolean(
    sessionComplete && player?.currentQuestionId === null,
  );
  const questionIndex = currentQuestion
    ? session?.questions.findIndex(
        (question) => question.id === currentQuestion.id,
      ) ?? -1
    : -1;
  const questionNumber = questionIndex + 1;
  const correctCount =
    session?.answers.filter((answer) => answer.correct).length ?? 0;

  async function submitAnswer(selectedOption: number) {
    if (!session || !currentQuestion || currentAnswer || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          questionId: currentQuestion.id,
          selectedOption,
        }),
      });
      const result = (await response.json()) as SessionAnswer & {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Cevabın kaydedilemedi.");
      setSession((previous) =>
        previous
          ? {
              ...previous,
              answers: [
                ...previous.answers.filter(
                  (answer) => answer.questionId !== result.questionId,
                ),
                result,
              ],
            }
          : previous,
      );
      void loadLeaderboard();
    } catch (answerError) {
      setError(
        answerError instanceof Error
          ? answerError.message
          : "Cevabın kaydedilemedi.",
      );
    } finally {
      setBusy(false);
    }
  }

  function moveToNext() {
    if (!session || !player) return;
    if (sessionComplete) {
      setPlayer({ ...player, currentQuestionId: null });
      return;
    }
    const nextQuestion = session.questions.find(
      (question) =>
        !session.answers.some((answer) => answer.questionId === question.id),
    );
    setPlayer({
      ...player,
      currentQuestionId: nextQuestion?.id ?? null,
    });
  }

  function changePlayer() {
    setPlayer(null);
    setSession(null);
    setUsernameInput("");
    setCountryInput("TR");
    setError("");
  }

  const leadersPanel = (
    <aside className="rounded-[2rem] bg-white p-6 shadow-xl shadow-violet-200/50 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-violet-950">🏆 Skor tablosu</h2>
          <p className="mt-1 text-sm font-semibold text-violet-600">En çok doğru cevap verenler</p>
        </div>
        <button
          onClick={() => void loadLeaderboard()}
          className="rounded-xl bg-violet-50 px-3 py-2 text-sm font-bold text-violet-800 hover:bg-violet-100"
          aria-label="Skor tablosunu yenile"
        >
          Yenile
        </button>
      </div>
      {loadingLeaders ? (
        <p className="py-5 text-center font-bold text-violet-600">Yükleniyor…</p>
      ) : leaders.length === 0 ? (
        <p className="rounded-2xl bg-violet-50 p-4 text-center font-semibold text-violet-700">
          İlk puanı kazanıp tabloya adını yazdır! ✨
        </p>
      ) : (
        <ol className="space-y-2">
          {leaders.map((leader, index) => (
            <li
              key={`${leader.username.toLocaleLowerCase("tr-TR")}-${index}`}
              className={`flex items-center gap-3 rounded-2xl px-3 py-3 ${
                index === 0 ? "bg-amber-50" : "bg-violet-50/70"
              }`}
            >
              <span className="w-8 shrink-0 text-center text-lg font-black text-violet-700">
                {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1}
              </span>
              {leader.countryCode && (
                <span className="text-xl" aria-label={leader.countryCode}>
                  {flagFor(leader.countryCode)}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate font-extrabold text-slate-800">
                {leader.username}
                <span className="ml-2 block text-xs font-semibold text-slate-500 sm:inline">
                  {leader.totalAnswers} cevap · {leader.sessions} oyun
                </span>
              </span>
              <span className="shrink-0 rounded-xl bg-white px-3 py-1 font-black text-violet-800">
                {leader.score} puan
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Sıralama kullanıcı adına göre toplam doğru cevaplarla yapılır.
      </p>
    </aside>
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-7 sm:px-8 sm:py-10">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 text-lg font-black text-violet-900">
          <span className="grid h-11 w-11 rotate-[-6deg] place-items-center rounded-2xl bg-violet-600 text-2xl text-white shadow-lg shadow-violet-200">
            ?
          </span>
          BİLGİ KÜPÜ
        </Link>
        {player && (
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-white px-4 py-2 font-bold text-violet-800 shadow-sm">
              {player.countryCode ? `${flagFor(player.countryCode)} ` : ""}
              {player.username}
            </span>
            <button
              onClick={changePlayer}
              className="rounded-full border border-violet-200 bg-white/80 px-4 py-2 text-sm font-bold text-violet-800 hover:bg-violet-50"
            >
              Oyuncu değiştir
            </button>
          </div>
        )}
      </header>

      <div className="grid flex-1 gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.9fr)]">
        <section aria-live="polite">
          <div className="mx-auto max-w-2xl text-center">
            <div className="float mx-auto mb-4 text-6xl" aria-hidden="true">🧩</div>
            <p className="mb-3 inline-flex rounded-full border border-violet-100 bg-white/80 px-4 py-2 text-sm font-extrabold tracking-wide text-violet-700">
              {session && currentQuestion
                ? `BİLMECE ${questionNumber} / ${session.questions.length}`
                : "BİRLİKTE DÜŞÜNELİM"}
            </p>
            <h1 className="mb-3 text-4xl font-black tracking-tight text-violet-950 sm:text-5xl">
              Bilmece zamanı!
            </h1>
            <p className="mb-7 text-lg text-violet-700">
              Düşün, seç ve birlikte doğru cevabı bulalım 🌟
            </p>
          </div>

          {!initialized || loadingSession ? (
            <div className="rounded-[2rem] bg-white p-10 text-center text-lg font-bold text-violet-700 shadow-xl shadow-violet-200/50">
              {player ? "Oyun oturumu yükleniyor… ✨" : "Hazırlanıyor… ✨"}
            </div>
          ) : !player ? (
            <div className="rounded-[2rem] bg-white p-6 shadow-xl shadow-violet-200/50 sm:p-9">
              <div className="mb-5 text-center">
                <div className="mb-2 text-4xl" aria-hidden="true">👋</div>
                <h2 className="text-2xl font-black text-violet-950">Önce adını söyle!</h2>
                <p className="mt-2 text-violet-700">
                  Adın bu cihazda saklanır; sonraki gelişinde tekrar sormayız.
                </p>
              </div>
              <form onSubmit={submitPlayer} className="space-y-4">
                <label className="block font-bold text-slate-700">
                  Kullanıcı adı
                  <input
                    autoComplete="nickname"
                    autoFocus
                    required
                    maxLength={24}
                    value={usernameInput}
                    onChange={(event) => setUsernameInput(event.target.value)}
                    className="mt-2 w-full rounded-2xl border-2 border-violet-100 bg-violet-50 px-4 py-3 text-lg text-slate-900 placeholder:text-violet-300"
                    placeholder="Örneğin: Zeynep"
                  />
                </label>
                <label className="block font-bold text-slate-700">
                  Ülke (isteğe bağlı)
                  <select
                    value={countryInput}
                    onChange={(event) =>
                      setCountryInput(
                        event.target.value as CountryCode | "",
                      )
                    }
                    className="mt-2 w-full rounded-2xl border-2 border-violet-100 bg-violet-50 px-4 py-3 text-slate-900"
                  >
                    <option value="">Belirtmek istemiyorum</option>
                    {countries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {flagFor(country.code)} {country.name}
                      </option>
                    ))}
                  </select>
                </label>
                {error && <p role="alert" className="font-bold text-rose-700">{error}</p>}
                <button
                  disabled={busy}
                  className="w-full rounded-2xl bg-violet-600 px-6 py-4 text-lg font-black text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
                >
                  {busy ? "Oyun hazırlanıyor…" : "Oyuna başla 🎲"}
                </button>
              </form>
            </div>
          ) : error && !session ? (
            <div className="rounded-[2rem] bg-white p-8 text-center shadow-xl shadow-violet-200/50">
              <p role="alert" className="mb-5 font-bold text-rose-700">{error}</p>
              <button
                onClick={() => void createSession(player.username, player.countryCode)}
                disabled={busy}
                className="rounded-2xl bg-violet-600 px-6 py-3 font-black text-white"
              >
                Yeni oyun başlat
              </button>
            </div>
          ) : session && completedScreen ? (
            <div className="rounded-[2rem] bg-white p-8 text-center shadow-xl shadow-violet-200/50 sm:p-11">
              <div className="mb-4 text-6xl" aria-hidden="true">🏆</div>
              <h2 className="mb-3 text-3xl font-black text-violet-950">Oturum tamamlandı!</h2>
              <p className="mb-2 text-lg text-violet-700">
                {incorrectCount >= session.maxWrongAnswers
                  ? `${player.username}, ${answeredCount} soruda ${correctCount} doğru cevap verdin.`
                  : `${player.username}, ${session.questions.length} bilmeceden ${correctCount} tanesini bildin!`}
              </p>
              <p className="mb-7 text-violet-600">
                {incorrectCount >= session.maxWrongAnswers
                  ? `Maksimum ${session.maxWrongAnswers} yanlış cevap hakkına ulaştın.`
                  : "Yeni oyunda bilmeceler yeniden karışacak 🎲"}
              </p>
              {error && <p role="alert" className="mb-4 font-bold text-rose-700">{error}</p>}
              <button
                onClick={() => void createSession(player.username, player.countryCode)}
                disabled={busy}
                className="rounded-2xl bg-amber-400 px-7 py-4 text-lg font-black text-amber-950 shadow-lg shadow-amber-200 transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                {busy ? "Hazırlanıyor…" : "Yeniden oyna 🎉"}
              </button>
            </div>
          ) : session && currentQuestion ? (
            <div className="rounded-[2rem] border border-white bg-white/95 p-6 shadow-2xl shadow-violet-200/60 sm:p-9">
              <div className="mb-6 flex items-center justify-between text-sm font-bold text-violet-600">
                <span>✨ {player.username} için karışık sıra</span>
                <span>{answeredCount} / {session.questions.length}</span>
              </div>
              <div className="mb-7 h-3 overflow-hidden rounded-full bg-violet-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-violet-500 transition-all"
                  style={{ width: `${(answeredCount / session.questions.length) * 100}%` }}
                />
              </div>
              <h2 className="mb-7 text-center text-2xl font-extrabold leading-snug text-slate-800 sm:text-3xl">
                {currentQuestion.prompt}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {currentQuestion.options.map((option, index) => {
                  const isSelected = currentAnswer?.selectedOption === index;
                  const stateClass = !currentAnswer
                    ? "border-violet-100 bg-violet-50 text-violet-950 hover:border-violet-300 hover:bg-violet-100"
                    : index === currentAnswer.correctOption
                      ? "border-emerald-300 bg-emerald-100 text-emerald-950"
                      : isSelected
                        ? "border-rose-300 bg-rose-100 text-rose-950"
                        : "border-slate-100 bg-slate-50 text-slate-500";
                  return (
                    <button
                      key={`${currentQuestion.id}-${index}`}
                      disabled={busy || Boolean(currentAnswer)}
                      onClick={() => void submitAnswer(index)}
                      className={`min-h-16 rounded-2xl border-2 px-5 py-4 text-left text-lg font-extrabold transition disabled:cursor-default ${stateClass}`}
                    >
                      <span className="mr-3 inline-grid h-8 w-8 place-items-center rounded-xl bg-white text-sm font-black text-violet-700 shadow-sm">
                        {String.fromCharCode(65 + index)}
                      </span>
                      {option}
                    </button>
                  );
                })}
              </div>

              {error && <p role="alert" className="mt-5 text-center font-bold text-rose-700">{error}</p>}
              {currentAnswer && (
                <div className="mt-6 text-center">
                  <p className={`mb-4 rounded-2xl px-4 py-3 text-lg font-bold ${currentAnswer.correct ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"}`}>
                    {currentAnswer.correct
                      ? "Harika, doğru cevap! 🎉"
                      : `Güzel deneme! Doğru cevap: ${currentQuestion.options[currentAnswer.correctOption]} 💡`}
                  </p>
                  <button
                    onClick={moveToNext}
                    className="rounded-2xl bg-violet-600 px-7 py-4 text-lg font-black text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:bg-violet-700"
                  >
                    {sessionComplete
                      ? "Sonucu gör 🏆"
                      : "Sıradaki bilmece ➜"}
                  </button>
                </div>
              )}
            </div>
          ) : session ? (
            <p className="rounded-[2rem] bg-white p-8 text-center font-bold text-violet-700">
              Bu oturumda soru yok. Oyuncu değiştirip yeni oturum başlatabilirsin.
            </p>
          ) : null}
        </section>

        {leadersPanel}
      </div>
      <footer className="pt-8 text-center text-sm font-semibold text-violet-500">
        İyi Eğlenceler 🎲
      </footer>
    </main>
  );
}
