// The quiz kept on the phone (the website keeps it in the browser tab): the answers and the step it was left on,
// so closing the app, or leaving to sign in, comes back to the same question. The built trips aren't kept: they
// are built again from the answers in under 0.3 s (docs/plans/app-trip-builder.md, stage 0).
// A storage failure is never passed on: the quiz works without it, and just starts again next time.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { resumeQuiz, type Quiz, type QuizState } from "./quizFlow";

const KEY = "tripBuilder.quiz";

/** The quiz as it was left, or a blank one. Whatever was saved goes through the same checks as any reopened quiz. */
export async function loadQuiz(today: Date = new Date()): Promise<Quiz> {
  let saved: unknown = null;
  try {
    saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
  } catch {
    // Unreadable, or no storage: a blank quiz.
  }
  return resumeQuiz(saved, today);
}

export async function saveQuiz({ state, step }: Quiz): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state, step }));
  } catch {
    // Not saved: the quiz carries on in memory.
  }
}

export async function clearQuiz(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Still there: the next save writes over it.
  }
}

/** Whether the quiz on the phone holds these answers (and not a quiz begun since). */
export async function holdsQuiz(state: QuizState): Promise<boolean> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
    return !!saved && JSON.stringify(saved.state) === JSON.stringify(state);
  } catch {
    return false;
  }
}

/**
 * The quiz cleared from the phone if it still holds these answers. A save that lands after its quiz was closed
 * leaves a quiz begun since.
 */
export async function clearSavedQuiz(state: QuizState): Promise<void> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
    if (saved && JSON.stringify(saved.state) === JSON.stringify(state)) await AsyncStorage.removeItem(KEY);
  } catch {
    // Unreadable, or still there: the next save writes over it.
  }
}

// 1.7: a paid trip spent for a saved trip that the payment service didn't answer for. Its spend id is kept by account,
// to be settled with the same id before that account's next paid trip is unlocked (app/build-trip.tsx, useUnlock). A
// key of its own: the sign-out clean-up clears the quiz, and this stays for the account's next sign-in on the phone.
const OWED = "tripBuilder.owedSpends";

// null: it can't be read, and nothing is written over it (N6).
async function readOwed(): Promise<Record<string, string[]> | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(OWED)) ?? "{}") ?? {};
  } catch {
    return null;
  }
}

async function writeOwed(owed: Record<string, string[]>): Promise<void> {
  try {
    await AsyncStorage.setItem(OWED, JSON.stringify(owed));
  } catch {
    // Not kept: as above.
  }
}

/** The spend ids this account still owes, oldest first. */
export async function owedSpends(uid: string): Promise<string[]> {
  // ponytail: unreadable storage reads as owing nothing; the next paid trip then unlocks unsettled (the buyer's way).
  return (await readOwed())?.[uid] ?? [];
}

export async function oweSpend(uid: string, spendId: string): Promise<void> {
  const owed = await readOwed();
  const ids = owed?.[uid] ?? [];
  if (owed && !ids.includes(spendId)) await writeOwed({ ...owed, [uid]: [...ids, spendId] });
}

export async function settledSpend(uid: string, spendId: string): Promise<void> {
  const owed = await readOwed();
  if (owed) await writeOwed({ ...owed, [uid]: (owed[uid] ?? []).filter((id) => id !== spendId) });
}
