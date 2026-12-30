"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type AdminQuestion = {
  id: number;
  prompt: string;
  options: string[];
  correctOption: number;
  correctCount: number;
  incorrectCount: number;
};

type GameSettings = {
  configuredQuestionsPerGame: number;
  effectiveQuestionsPerGame: number;
  availableQuestions: number;
  maxWrongAnswers: number;
};

type TextCorrectionMode = "uppercase" | "lowercase" | "sentence";

const initialOptions = ["", "", "", ""];

export default function Admin() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const [configured, setConfigured] = useState(true);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [gameSettings, setGameSettings] = useState<GameSettings | null>(null);
  const [questionsPerGameInput, setQuestionsPerGameInput] = useState("");
  const [maxWrongAnswersInput, setMaxWrongAnswersInput] = useState("3");
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState(initialOptions);
  const [correctOption, setCorrectOption] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [correctingQuestionId, setCorrectingQuestionId] = useState<number | null>(null);
  const [correctionModes, setCorrectionModes] = useState<
    Record<number, TextCorrectionMode>
  >({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/admin/session", { cache: "no-store" });
        if (!response.ok) throw new Error("Giriş durumu kontrol edilemedi.");
        const session = (await response.json()) as {
          configured: boolean;
          authenticated: boolean;
        };
        setConfigured(session.configured);
        setAuthenticated(session.authenticated);
      } catch (sessionError) {
        setAuthError(
          sessionError instanceof Error
            ? sessionError.message
            : "Giriş durumu kontrol edilemedi.",
        );
      } finally {
        setCheckingSession(false);
      }
    }

    void checkSession();
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/questions", { cache: "no-store" });
      if (!response.ok) throw new Error("Sorular alınamadı.");
      setQuestions((await response.json()) as AdminQuestion[]);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadGameSettings = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/settings", { cache: "no-store" });
      const result = (await response.json()) as GameSettings & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Oyun ayarları alınamadı.");
      setGameSettings(result);
      setQuestionsPerGameInput(String(result.effectiveQuestionsPerGame));
      setMaxWrongAnswersInput(String(result.maxWrongAnswers));
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "Oyun ayarları alınamadı.",
      );
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadQuestions();
      void loadGameSettings();
    }
  }, [authenticated, loadGameSettings, loadQuestions]);

  async function saveGameSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionsPerGame: Number(questionsPerGameInput),
          maxWrongAnswers: Number(maxWrongAnswersInput),
        }),
      });
      const result = (await response.json()) as GameSettings & {
        capped?: boolean;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Oyun ayarı kaydedilemedi.");
      setGameSettings(result);
      setQuestionsPerGameInput(String(result.effectiveQuestionsPerGame));
      setMaxWrongAnswersInput(String(result.maxWrongAnswers));
      setMessage(
        result.capped
          ? `Soru sayısı havuzdaki ${result.availableQuestions} soruya ayarlandı.`
          : "Oyun ayarları kaydedildi.",
      );
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "Oyun ayarı kaydedilemedi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoggingIn(true);
    setAuthError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Giriş yapılamadı.");
      setPassword("");
      setAuthenticated(true);
    } catch (loginError) {
      setAuthError(
        loginError instanceof Error ? loginError.message : "Giriş yapılamadı.",
      );
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error("Çıkış yapılamadı.");
      setAuthenticated(false);
      setQuestions([]);
    } catch (logoutError) {
      setAuthError(
        logoutError instanceof Error ? logoutError.message : "Çıkış yapılamadı.",
      );
    }
  }

  async function addQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, options, correctOption }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Soru eklenemedi.");
      setPrompt("");
      setOptions(initialOptions);
      setCorrectOption(0);
      setMessage("Yeni bilmece eklendi! ✨");
      await loadQuestions();
      await loadGameSettings();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuestion(question: AdminQuestion) {
    if (!window.confirm("Bu bilmeceyi silmek istediğinize emin misiniz?")) return;
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/questions?id=${question.id}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Soru silinemedi.");
      setMessage("Bilmece silindi.");
      await loadQuestions();
      await loadGameSettings();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Bir hata oluştu.");
    }
  }

  async function correctQuestionText(question: AdminQuestion) {
    setCorrectingQuestionId(question.id);
    setError("");
    setMessage("");
    try {
      const mode = correctionModes[question.id] ?? "sentence";
      const response = await fetch(
        `/api/admin/questions?id=${question.id}&mode=${encodeURIComponent(mode)}`,
        { method: "PATCH" },
      );
      const result = (await response.json()) as {
        corrected?: boolean;
        prompt?: string;
        options?: string[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error ?? "Bilmece metni düzeltilemedi.");
      }

      const correctedPrompt = result.prompt;
      const correctedOptions = result.options;
      if (
        typeof result.corrected !== "boolean" ||
        typeof correctedPrompt !== "string" ||
        !Array.isArray(correctedOptions) ||
        correctedOptions.length !== 4 ||
        !correctedOptions.every((option) => typeof option === "string")
      ) {
        throw new Error("Düzeltilen bilmece alınamadı.");
      }
      const updatedQuestion = {
        ...question,
        prompt: correctedPrompt,
        options: correctedOptions,
      };
      setQuestions((currentQuestions) =>
        currentQuestions.map((currentQuestion) =>
          currentQuestion.id === question.id
            ? updatedQuestion
            : currentQuestion,
        ),
      );
      setMessage(
        result.corrected
          ? "Bilmece ve cevapların yazımı düzeltildi."
          : "Bilmece ve cevaplar zaten bu biçimde.",
      );
    } catch (correctionError) {
      setError(
        correctionError instanceof Error
          ? correctionError.message
          : "Bilmece metni düzeltilemedi.",
      );
    } finally {
      setCorrectingQuestionId(null);
    }
  }

  if (checkingSession) {
    return (
      <main className="grid min-h-screen place-items-center px-5">
        <p className="font-bold text-violet-700">Giriş kontrol ediliyor…</p>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="grid min-h-screen place-items-center px-5 py-10">
        <section className="w-full max-w-md rounded-[2rem] bg-white p-8 shadow-2xl shadow-violet-200/60">
          <Link href="/" className="text-sm font-bold text-violet-600 hover:text-violet-900">← Oyuna dön</Link>
          <div className="mb-5 mt-7 text-center text-5xl" aria-hidden="true">🔐</div>
          <h1 className="text-center text-3xl font-black text-violet-950">Yönetici girişi</h1>
          <p className="mb-6 mt-2 text-center text-violet-700">Bilmece atölyesine devam etmek için parolanı gir.</p>
          {!configured && (
            <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
              Sunucuda ADMIN_PASSWORD ve en az 32 karakterlik ADMIN_SESSION_SECRET ayarlanmalı. Yayında parola en az 12 karakter olmalı.
            </p>
          )}
          <form onSubmit={login} className="space-y-4">
            <label className="block font-bold text-slate-700">
              Parola
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-2xl border-2 border-violet-100 bg-violet-50 px-4 py-3 text-slate-900"
                placeholder="Yönetici parolası"
              />
            </label>
            {authError && <p role="alert" className="font-bold text-rose-700">{authError}</p>}
            <button disabled={loggingIn || !configured} className="w-full rounded-2xl bg-violet-600 px-6 py-3 font-black text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60">
              {loggingIn ? "Kontrol ediliyor…" : "Giriş yap"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-7 sm:px-8 sm:py-10">
      <header className="mb-9 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="text-sm font-bold text-violet-600 hover:text-violet-900">← Oyuna dön</Link>
          <h1 className="mt-2 text-3xl font-black text-violet-950 sm:text-4xl">Bilmece atölyesi 🛠️</h1>
          <p className="mt-2 text-violet-700">Soruları ekleyin, düzenleyin ve hangilerinin zor olduğunu görün.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-2xl bg-white px-4 py-3 font-extrabold text-violet-800 shadow-sm">{questions.length} bilmece</span>
          <button onClick={() => void logout()} className="rounded-xl border border-violet-200 px-4 py-2 font-bold text-violet-800 hover:bg-white">Çıkış</button>
        </div>
      </header>

      <section className="mb-8 rounded-[2rem] bg-white p-6 shadow-xl shadow-violet-200/50 sm:p-8">
        <h2 className="mb-2 text-2xl font-black text-violet-950">Oyun ayarları 🎲</h2>
        <p className="mb-5 text-violet-700">
          Her yeni oturumda soru sayısını ve oyuncunun toplam yanlış cevap hakkını belirleyin.
          Yanlış hakkı dolunca oyun tamamlanır.
        </p>
        <form onSubmit={saveGameSettings} className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="block font-bold text-slate-700">
            Oturum başına soru
            <input
              type="number"
              required
              min={1}
              step={1}
              value={questionsPerGameInput}
              onChange={(event) => setQuestionsPerGameInput(event.target.value)}
              className="mt-2 block w-full rounded-2xl border-2 border-violet-100 bg-violet-50 px-4 py-3 text-slate-900 sm:w-48"
            />
          </label>
          <label className="block font-bold text-slate-700">
            Maksimum yanlış cevap
            <input
              type="number"
              required
              min={1}
              step={1}
              value={maxWrongAnswersInput}
              onChange={(event) => setMaxWrongAnswersInput(event.target.value)}
              className="mt-2 block w-full rounded-2xl border-2 border-violet-100 bg-violet-50 px-4 py-3 text-slate-900 sm:w-48"
            />
          </label>
          <button
            disabled={saving || !gameSettings?.availableQuestions}
            className="rounded-2xl bg-violet-600 px-6 py-3 font-black text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
          >
            Ayarı kaydet
          </button>
          {gameSettings && (
            <p className="text-sm font-semibold text-violet-600">
              Havuzda {gameSettings.availableQuestions} soru var; yeni oturumlarda{" "}
              {gameSettings.effectiveQuestionsPerGame} soru sorulur.
              {" "}En fazla {gameSettings.maxWrongAnswers} yanlış cevaba izin verilir.
            </p>
          )}
        </form>
        {error && <p role="alert" className="mt-4 font-bold text-rose-700">{error}</p>}
        {message && <p role="status" className="mt-4 font-bold text-emerald-700">{message}</p>}
      </section>

      <section className="mb-8 rounded-[2rem] bg-white p-6 shadow-xl shadow-violet-200/50 sm:p-8">
        <h2 className="mb-5 text-2xl font-black text-violet-950">Yeni bilmece ekle</h2>
        <form onSubmit={addQuestion} className="space-y-5">
          <label className="block font-bold text-slate-700">
            Bilmece
            <textarea
              required
              minLength={5}
              maxLength={500}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              className="mt-2 min-h-24 w-full rounded-2xl border-2 border-violet-100 bg-violet-50 p-4 font-medium text-slate-900 placeholder:text-violet-300"
              placeholder="Örneğin: Sabah dört ayak, öğlen iki ayak, akşam üç ayakla yürür. Nedir?"
            />
          </label>

          <fieldset>
            <legend className="mb-3 font-bold text-slate-700">Dört seçenek (doğru olanı işaretleyin)</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {options.map((option, index) => (
                <label key={index} className="flex items-center gap-3 rounded-2xl border-2 border-violet-100 bg-violet-50 p-3">
                  <input
                    type="radio"
                    name="correctOption"
                    value={index}
                    checked={correctOption === index}
                    onChange={() => setCorrectOption(index)}
                    className="h-5 w-5 accent-violet-600"
                    aria-label={`Seçenek ${index + 1} doğru cevaptır`}
                  />
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white font-black text-violet-700">{String.fromCharCode(65 + index)}</span>
                  <input
                    required
                    maxLength={120}
                    value={option}
                    onChange={(event) =>
                      setOptions((previous) =>
                        previous.map((value, optionIndex) =>
                          optionIndex === index ? event.target.value : value,
                        ),
                      )
                    }
                    className="min-w-0 flex-1 bg-transparent py-2 font-semibold text-slate-900 placeholder:text-violet-300 focus:outline-none"
                    placeholder={`Seçenek ${index + 1}`}
                    aria-label={`Seçenek ${index + 1}`}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          {error && <p role="alert" className="font-bold text-rose-700">{error}</p>}
          {message && <p role="status" className="font-bold text-emerald-700">{message}</p>}
          <button disabled={saving} className="rounded-2xl bg-violet-600 px-6 py-3 font-black text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60">
            {saving ? "Ekleniyor…" : "Bilmeceyi ekle ✨"}
          </button>
        </form>
      </section>

      <section className="rounded-[2rem] bg-white p-6 shadow-xl shadow-violet-200/50 sm:p-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-violet-950">Kayıtlı bilmeceler</h2>
            <p className="mt-1 text-sm text-violet-600">Doğru ve yanlış cevap sayıları SQLite veritabanında tutulur.</p>
          </div>
          <button onClick={() => void loadQuestions()} className="rounded-xl bg-violet-50 px-4 py-2 font-bold text-violet-800 hover:bg-violet-100">Yenile</button>
        </div>
        {loading ? (
          <p className="py-8 text-center font-bold text-violet-600">Yükleniyor…</p>
        ) : questions.length === 0 ? (
          <p className="py-8 text-center font-bold text-violet-600">Henüz bilmece yok.</p>
        ) : (
          <ul className="divide-y divide-violet-100">
            {questions.map((question) => {
              const total = question.correctCount + question.incorrectCount;
              const percent = total ? Math.round((question.correctCount / total) * 100) : null;
              return (
                <li key={question.id} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-slate-800">{question.prompt}</h3>
                    <p className="mt-2 text-sm text-slate-600">
                      Doğru cevap: <strong className="text-emerald-700">{question.options[question.correctOption]}</strong>
                      <span className="mx-2 text-violet-300">•</span>
                      ✅ {question.correctCount} doğru
                      <span className="mx-2 text-violet-300">•</span>
                      ❌ {question.incorrectCount} yanlış
                      {percent !== null && <span className="ml-2 font-bold text-violet-700">({percent}% başarı)</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                      <select
                        value={correctionModes[question.id] ?? "sentence"}
                        onChange={(event) =>
                          setCorrectionModes((currentModes) => ({
                            ...currentModes,
                            [question.id]: event.target
                              .value as TextCorrectionMode,
                          }))
                        }
                        disabled={correctingQuestionId === question.id}
                        aria-label="Metin düzeltme seçeneği"
                        className="min-h-10 w-full rounded-xl border border-violet-200 bg-white px-3 py-2 font-bold text-violet-800 disabled:opacity-60 sm:w-auto"
                      >
                        <option value="uppercase">BÜYÜK HARFLER</option>
                        <option value="lowercase">küçük harfler</option>
                        <option value="sentence">İmla kurallı</option>
                      </select>
                      <button
                        onClick={() => void correctQuestionText(question)}
                        disabled={correctingQuestionId === question.id}
                        title="Seçilen biçimi soru ve cevap metinlerine uygular."
                        className="min-h-10 w-full rounded-xl bg-violet-50 px-4 py-2 font-bold text-violet-800 hover:bg-violet-100 disabled:opacity-60 sm:w-auto"
                      >
                        {correctingQuestionId === question.id ? "Düzeltiliyor…" : "Metni düzelt"}
                      </button>
                    </div>
                    <button onClick={() => void deleteQuestion(question)} className="rounded-xl bg-rose-50 px-4 py-2 font-bold text-rose-700 hover:bg-rose-100">
                      Sil
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="mt-6 text-center text-xs text-violet-500">Yönetici oturumu 8 saat sonra sona erer.</p>
    </main>
  );
}
