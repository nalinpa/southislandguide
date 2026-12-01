// The quiz kept on the phone: its answers and the step it was left on, so closing the app (or leaving to sign in)
// comes back to the same question. Runs the real code against the library's stand-in store.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

import AsyncStorage from "@react-native-async-storage/async-storage";

import { answerQuiz, blankQuiz, type Quiz, type QuizAnswer } from "@/lib/tripBuilder/quizFlow";
import { clearQuiz, loadQuiz, oweSpend, owedSpends, saveQuiz, settledSpend } from "@/lib/tripBuilder/quizStorage";

const KEY = "tripBuilder.quiz";
const TODAY = new Date(2026, 10, 27);
const BLANK: Quiz = { state: blankQuiz(), step: "start" };
// Four days from Christchurch, on "Where does your trip finish?".
const ANSWERS: QuizAnswer[] = [{ step: "start", value: "christchurch" }, { step: "band", value: "weekend" }, { step: "days", value: 4 }];
const HALF = ANSWERS.reduce<Quiz>((quiz, a) => answerQuiz(quiz.state, a), BLANK);

describe("the quiz kept on the phone", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("comes back as it was saved", async () => {
    await saveQuiz(HALF);
    expect(HALF.step).toBe("finish");
    expect(await loadQuiz(TODAY)).toEqual(HALF);
  });

  it("is a blank quiz on the first question when nothing is saved", async () => {
    expect(await loadQuiz(TODAY)).toEqual(BLANK);
  });

  // The trips are built again from the answers (under 0.3 s), so a save can't hold trips the data has moved on from.
  it("keeps the answers and the step, nothing else", async () => {
    await saveQuiz({ ...HALF, trips: [{ key: "trip-a" }] } as Quiz);
    expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toEqual({ state: HALF.state, step: "finish" });
  });

  it("is gone once cleared", async () => {
    await saveQuiz(HALF);
    await clearQuiz();
    expect(await loadQuiz(TODAY)).toEqual(BLANK);
  });

  // A save from an older build, or one cut short: the same checks as any reopened quiz (resumeQuiz).
  it("never opens past a question with no answer", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: HALF.state, step: "food" }));
    expect(await loadQuiz(TODAY)).toEqual(HALF);
  });

  it("is a blank quiz when what is saved can't be read", async () => {
    await AsyncStorage.setItem(KEY, "{not json");
    expect(await loadQuiz(TODAY)).toEqual(BLANK);
  });

  // The quiz works without storage, as on the website: it just starts again next time.
  it("carries on when the phone's storage fails", async () => {
    const broken = () => Promise.reject(new Error("storage full"));
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(broken);
    (AsyncStorage.setItem as jest.Mock).mockImplementationOnce(broken);
    (AsyncStorage.removeItem as jest.Mock).mockImplementationOnce(broken);

    await expect(loadQuiz(TODAY)).resolves.toEqual(BLANK);
    await expect(saveQuiz(HALF)).resolves.toBeUndefined();
    await expect(clearQuiz()).resolves.toBeUndefined();
  });
});

// 1.7: a paid trip spent for a saved trip that the payment service didn't answer for: its spend id, kept on the phone for
// that account, to be settled with the same id before the account's next paid trip is unlocked (Task 9, fix round 1, F5).
describe("the spends kept to settle", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("are kept for their own account, once each, in order", async () => {
    await oweSpend("uid-1", "spend-a");
    await oweSpend("uid-1", "spend-b");
    await oweSpend("uid-1", "spend-a");
    await oweSpend("uid-2", "spend-c");

    expect(await owedSpends("uid-1")).toEqual(["spend-a", "spend-b"]);
    expect(await owedSpends("uid-2")).toEqual(["spend-c"]);
    expect(await owedSpends("uid-3")).toEqual([]);
  });

  it("go once settled, one at a time", async () => {
    await oweSpend("uid-1", "spend-a");
    await oweSpend("uid-1", "spend-b");

    await settledSpend("uid-1", "spend-a");

    expect(await owedSpends("uid-1")).toEqual(["spend-b"]);
  });

  // Fix round 2 (N6): a read that fails writes nothing over what is kept.
  it("are left as they are when they can't be read", async () => {
    await oweSpend("uid-1", "spend-a");
    // The library's stand-in store: its read is a mock, and a once-only failure leaves it as it was.
    const read = AsyncStorage.getItem as jest.Mock;

    read.mockRejectedValueOnce(new Error("unreadable"));
    await oweSpend("uid-2", "spend-b");
    read.mockRejectedValueOnce(new Error("unreadable"));
    await settledSpend("uid-1", "spend-a");

    expect(await owedSpends("uid-1")).toEqual(["spend-a"]);
    expect(await owedSpends("uid-2")).toEqual([]);
  });

  // The sign-out clean-up clears the quiz (lib/services/userService): what the account owes stays, for its next sign-in.
  it("outlive the quiz being cleared", async () => {
    await oweSpend("uid-1", "spend-a");

    await clearQuiz();

    expect(await owedSpends("uid-1")).toEqual(["spend-a"]);
  });
});
