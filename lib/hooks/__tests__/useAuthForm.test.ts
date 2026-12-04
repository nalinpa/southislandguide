import { renderHook, act } from "@testing-library/react-native";

jest.mock("@/lib/firebase", () => ({ auth: {} }));
jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));
jest.mock("@/lib/analytics", () => ({ logSignUp: jest.fn() }));
const mockSaveEmailOptIn = jest.fn();
jest.mock("@/lib/hooks/useEmailOptIn", () => ({
  saveEmailOptIn: (...args: any[]) => mockSaveEmailOptIn(...args),
}));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { logSignUp } from "@/lib/analytics";
import { useAuthForm } from "@/lib/hooks/useAuthForm";

const mockSignIn = signInWithEmailAndPassword as jest.Mock;
const mockSignUp = createUserWithEmailAndPassword as jest.Mock;
const mockReset = sendPasswordResetEmail as jest.Mock;

describe("useAuthForm", () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockSignUp.mockReset();
    mockReset.mockReset();
    mockSaveEmailOptIn.mockReset();
    (logSignUp as jest.Mock).mockClear();
  });

  describe("canSubmit", () => {
    it("login mode requires both email and password", async () => {
      const { result } = await renderHook(() => useAuthForm("login"));
      expect(result.current.canSubmit).toBe(false);

      await act(async () => result.current.setEmail("a@b.com"));
      expect(result.current.canSubmit).toBe(false);

      await act(async () => result.current.setPassword("pw"));
      expect(result.current.canSubmit).toBe(true);
    });

    it("reset mode only requires email", async () => {
      const { result } = await renderHook(() => useAuthForm("reset"));
      expect(result.current.canSubmit).toBe(false);

      await act(async () => result.current.setEmail("a@b.com"));
      expect(result.current.canSubmit).toBe(true);
    });

    it("signup mode requires password to match confirm", async () => {
      const { result } = await renderHook(() => useAuthForm("signup"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw1");
        result.current.setConfirm("pw2");
      });
      expect(result.current.canSubmit).toBe(false);

      await act(async () => result.current.setConfirm("pw1"));
      expect(result.current.canSubmit).toBe(true);
    });
  });

  describe("title/subtitle", () => {
    it.each([
      ["login", "Welcome back", "Sign in to continue"],
      ["signup", "Create account", "Sign up to get started"],
      ["reset", "Reset your password", "We'll email you a reset link"],
    ] as const)("%s mode", async (mode, title, subtitle) => {
      const { result } = await renderHook(() => useAuthForm(mode));
      expect(result.current.title).toBe(title);
      expect(result.current.subtitle).toBe(subtitle);
    });
  });

  describe("submit", () => {
    it("signs in with email/password in login mode", async () => {
      mockSignIn.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(mockSignIn).toHaveBeenCalledWith({}, "a@b.com", "pw");
      expect(result.current.busy).toBe(false);
      expect(result.current.err).toBeNull();
    });

    it("creates an account in signup mode", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
      mockSaveEmailOptIn.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("signup"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
        result.current.setConfirm("pw");
      });

      await act(async () => result.current.submit());

      expect(mockSignUp).toHaveBeenCalledWith({}, "a@b.com", "pw");
    });

    // The box starts unticked, and a no is recorded too, with its date.
    it("logs sign_up with email on signup, and nothing on login or a failed signup", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "u1" } });
      mockSignIn.mockResolvedValue({});
      const login = await renderHook(() => useAuthForm("login"));
      await act(async () => login.result.current.setEmail("a@b.com"));
      await act(async () => login.result.current.setPassword("pw"));
      await act(async () => login.result.current.submit());
      expect(logSignUp).not.toHaveBeenCalled();

      const { result } = await renderHook(() => useAuthForm("signup"));
      await act(async () => result.current.setEmail("a@b.com"));
      await act(async () => result.current.setPassword("pw"));
      await act(async () => result.current.setConfirm("pw"));
      mockSignUp.mockRejectedValueOnce(new Error("x"));
      await act(async () => result.current.submit());
      expect(logSignUp).not.toHaveBeenCalled();
      await act(async () => result.current.submit());
      expect(logSignUp).toHaveBeenCalledTimes(1);
      expect(logSignUp).toHaveBeenCalledWith("email");
    });

    it("records no for email when the box was left unticked", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
      mockSaveEmailOptIn.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("signup"));
      expect(result.current.emailOptIn).toBe(false);
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
        result.current.setConfirm("pw");
      });

      await act(async () => result.current.submit());

      expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", false);
    });

    it("records yes for email when the box was ticked", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
      mockSaveEmailOptIn.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("signup"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
        result.current.setConfirm("pw");
        result.current.setEmailOptIn(true);
      });

      await act(async () => result.current.submit());

      expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", true);
    });

    // The account exists by then, so no signal for the save mustn't look like a failed sign-up.
    it("still signs up when saving the email answer fails", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
      mockSaveEmailOptIn.mockRejectedValue(new Error("offline"));
      const { result } = await renderHook(() => useAuthForm("signup"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
        result.current.setConfirm("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBeNull();
      expect(require("@sentry/react-native").captureException).toHaveBeenCalled();
    });

    it("asks nothing about email when signing in", async () => {
      mockSignIn.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(mockSaveEmailOptIn).not.toHaveBeenCalled();
    });

    it("sends a reset email and sets a notice in reset mode", async () => {
      mockReset.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAuthForm("reset"));
      await act(async () => result.current.setEmail("a@b.com"));

      await act(async () => result.current.submit());

      expect(mockReset).toHaveBeenCalledWith({}, "a@b.com");
      expect(result.current.notice).toBe("Check your email for a reset link.");
    });

    it("surfaces the error message and clears busy when the request fails", async () => {
      mockSignIn.mockRejectedValue(new Error("bad credentials"));
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBe("bad credentials");
      expect(result.current.busy).toBe(false);
    });

    it("falls back to a generic message for non-Error rejections", async () => {
      mockSignIn.mockRejectedValue("nope");
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBe("Something went wrong");
    });

    it("maps a Firebase auth error code to a friendly message", async () => {
      mockSignIn.mockRejectedValue(
        Object.assign(new Error("Firebase: Error (auth/invalid-credential)."), { code: "auth/invalid-credential" }),
      );
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBe("Incorrect email or password.");
    });
  });

  describe("errors and setters", () => {
    it("an error clears when the email changes", async () => {
      mockSignIn.mockRejectedValue(new Error("bad credentials"));
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => result.current.submit());
      expect(result.current.err).toBe("bad credentials");
      await act(async () => result.current.setEmail("a@b.com"));
      expect(result.current.err).toBeNull();
    });

    it("an error clears when the mode changes", async () => {
      const { result } = await renderHook(() => useAuthForm("login"));
      await act(async () => result.current.setErr("Apple failed"));
      expect(result.current.err).toBe("Apple failed");
      await act(async () => result.current.setMode("signup"));
      expect(result.current.err).toBeNull();
    });

    it("the setters keep their identity across renders", async () => {
      const { result } = await renderHook(() => useAuthForm("login"));
      const first = [result.current.setMode, result.current.setEmail, result.current.setPassword, result.current.setConfirm];
      await act(async () => result.current.setEmail("a@b.com"));
      expect([result.current.setMode, result.current.setEmail, result.current.setPassword, result.current.setConfirm]).toEqual(first);
    });
  });

  // The trip quiz, when the api turned a sign-in down mid-save: the form opens on Sign in with their email in and a
  // line saying why. Every other form starts empty.
  describe("started from what it is given", () => {
    it("starts with the email and the line it is handed, which goes as any error does", async () => {
      const { result } = await renderHook(() => useAuthForm("login", { email: "kia@ora.nz", err: "Please sign in again to save your trip." }));
      expect(result.current.mode).toBe("login");
      expect(result.current.email).toBe("kia@ora.nz");
      expect(result.current.err).toBe("Please sign in again to save your trip.");

      await act(async () => result.current.setPassword("pw"));
      expect(result.current.err).toBeNull();
      expect(result.current.canSubmit).toBe(true);
    });

    it("starts empty without one", async () => {
      const { result } = await renderHook(() => useAuthForm("login"));
      expect(result.current.email).toBe("");
      expect(result.current.err).toBeNull();
    });
  });

  // The trip quiz's account step (docs/plans/1.7-app-flow.md, Task 9): the website's rules (kiwiguide-site public/plan/
  // quiz.js, its submit and fail; account.js authErrorMessage), with the Firebase SDK's codes for its REST ones. The login
  // screen passes nothing, and keeps its own rules (above, and its paths again here).
  describe("the trip quiz's rules (tripQuiz)", () => {
    const quiz = { tripQuiz: true } as const;
    const err = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
    const TAKEN = "That email already has an account. Sign in with its password, or with Google or Apple.";
    // A sign-up as the account step makes it: an email and one password, no Confirm.
    const signUp = async (email = "has@b.nz") => {
      const hook = await renderHook(() => useAuthForm("signup", undefined, quiz));
      await act(async () => {
        hook.result.current.setEmail(email);
        hook.result.current.setPassword("hunter22");
        hook.result.current.setEmailOptIn(true);
      });
      await act(async () => hook.result.current.submit());
      return hook.result;
    };

    it("needs no Confirm: an email and a password make a sign-up", async () => {
      const { result } = await renderHook(() => useAuthForm("signup", undefined, quiz));
      await act(async () => result.current.setEmail("a@b.com"));
      expect(result.current.canSubmit).toBe(false);
      await act(async () => result.current.setPassword("pw"));
      expect(result.current.canSubmit).toBe(true);
    });

    it("creates a new account with what was typed, counted as a sign-up, its email box saved", async () => {
      mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
      mockSaveEmailOptIn.mockResolvedValue(undefined);

      const result = await signUp("new@b.nz");

      expect(mockSignUp).toHaveBeenCalledWith({}, "new@b.nz", "hunter22");
      expect(mockSignIn).not.toHaveBeenCalled();
      expect(logSignUp).toHaveBeenCalledWith("email");
      expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", true);
      expect(result.current.err).toBeNull();
    });

    // pagewire.test.js:5209: signed in, as a sign-in (no sign-up counted, no opt-in saved). The session moves the quiz on.
    it("signs in with what was typed when the email already has an account and that is its password", async () => {
      mockSignUp.mockRejectedValue(err("auth/email-already-in-use"));
      mockSignIn.mockResolvedValue({});

      const result = await signUp();

      expect(mockSignIn).toHaveBeenCalledWith({}, "has@b.nz", "hunter22");
      expect(logSignUp).not.toHaveBeenCalled();
      expect(mockSaveEmailOptIn).not.toHaveBeenCalled();
      expect(result.current.err).toBeNull();
      expect(result.current.busy).toBe(false);
    });

    // pagewire.test.js:5222: a password not the account's (or an account made with Google or Apple): Sign in, the email
    // kept, the password empty, and why. Then its own password signs in, not another sign-up.
    it.each(["auth/invalid-credential", "auth/wrong-password"])(
      "goes to Sign in with the email kept and the password empty when that isn't its password (%s)",
      async (code) => {
        mockSignUp.mockRejectedValue(err("auth/email-already-in-use"));
        mockSignIn.mockRejectedValueOnce(err(code));

        const result = await signUp();

        expect(result.current.mode).toBe("login");
        expect(result.current.email).toBe("has@b.nz");
        expect(result.current.password).toBe("");
        expect(result.current.err).toBe(TAKEN);
        // the email box unticked again, as the website's fail (optIn: false): it was for a new account
        expect(result.current.emailOptIn).toBe(false);
        expect(result.current.canSubmit).toBe(false);
        expect(result.current.busy).toBe(false);
        expect(logSignUp).not.toHaveBeenCalled();
        expect(mockSaveEmailOptIn).not.toHaveBeenCalled();

        mockSignIn.mockResolvedValue({});
        mockSignUp.mockClear();
        await act(async () => result.current.setPassword("itsown"));
        await act(async () => result.current.submit());
        expect(mockSignIn).toHaveBeenLastCalledWith({}, "has@b.nz", "itsown");
        expect(mockSignUp).not.toHaveBeenCalled();
        expect(result.current.err).toBeNull();
      },
    );

    // pagewire.test.js:5252: the sign-in after it fails another way: that error, still on Create, the password kept.
    it("shows the sign-in's own error, still on Create, when it fails another way", async () => {
      mockSignUp.mockRejectedValue(err("auth/email-already-in-use"));
      mockSignIn.mockRejectedValue(err("auth/too-many-requests"));

      const result = await signUp();

      expect(result.current.err).toBe("Too many tries. Wait a few minutes and try again.");
      expect(result.current.mode).toBe("signup");
      expect(result.current.password).toBe("hunter22");
    });

    it("tries no sign-in for any other sign-up error", async () => {
      mockSignUp.mockRejectedValue(err("auth/weak-password"));

      const result = await signUp("new@b.nz");

      expect(mockSignIn).not.toHaveBeenCalled();
      expect(result.current.err).toBe("Choose a password with at least 6 characters.");
      expect(result.current.mode).toBe("signup");
    });

    // account.js authErrorMessage, by the SDK's code for the same thing; anything else its catch-all.
    it.each([
      ["auth/invalid-credential", "The email or password is wrong."],
      ["auth/wrong-password", "The email or password is wrong."],
      ["auth/user-not-found", "The email or password is wrong."],
      ["auth/invalid-email", "Check the email address."],
      ["auth/too-many-requests", "Too many tries. Wait a few minutes and try again."],
      ["auth/network-request-failed", "Something went wrong. Check your connection and try again."],
      ["auth/internal-error", "Something went wrong. Check your connection and try again."],
    ])("says %s in the website's words", async (code, words) => {
      mockSignIn.mockRejectedValue(err(code));
      const { result } = await renderHook(() => useAuthForm("login", undefined, quiz));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBe(words);
    });

    it("says what went wrong in the website's catch-all when it isn't Firebase's", async () => {
      mockSignIn.mockRejectedValue(new Error("bad credentials"));
      const { result } = await renderHook(() => useAuthForm("login", undefined, quiz));
      await act(async () => {
        result.current.setEmail("a@b.com");
        result.current.setPassword("pw");
      });

      await act(async () => result.current.submit());

      expect(result.current.err).toBe("Something went wrong. Check your connection and try again.");
    });

    // account.js resetPassword: an email with no account looks the same as one with, so the page never says which have.
    it.each([
      ["sent", () => mockReset.mockResolvedValue(undefined)],
      ["no account", () => mockReset.mockRejectedValue(err("auth/user-not-found"))],
    ])("says a reset link is on its way in the website's words (%s)", async (_what, answer) => {
      answer();
      const { result } = await renderHook(() => useAuthForm("reset", undefined, quiz));
      await act(async () => result.current.setEmail("a@b.com"));

      await act(async () => result.current.submit());

      expect(mockReset).toHaveBeenCalledWith({}, "a@b.com");
      expect(result.current.notice).toBe("If that email has an account, a reset link is on its way.");
      expect(result.current.err).toBeNull();
    });

    // quiz.js submit: the email trimmed before it is used (`value.trim()`). iOS's QuickType email suggestion ends in a
    // space, which Firebase would refuse.
    describe("the email, trimmed", () => {
      const EMAIL = "  name@x.nz ";
      const typed = async (mode: "login" | "signup" | "reset") => {
        const hook = await renderHook(() => useAuthForm(mode, undefined, quiz));
        await act(async () => {
          hook.result.current.setEmail(EMAIL);
          hook.result.current.setPassword("hunter22");
        });
        await act(async () => hook.result.current.submit());
        return hook.result;
      };

      it("signs in with it", async () => {
        mockSignIn.mockResolvedValue({});
        await typed("login");
        expect(mockSignIn).toHaveBeenCalledWith({}, "name@x.nz", "hunter22");
      });

      it("signs up with it", async () => {
        mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
        mockSaveEmailOptIn.mockResolvedValue(undefined);
        await typed("signup");
        expect(mockSignUp).toHaveBeenCalledWith({}, "name@x.nz", "hunter22");
      });

      it("signs in with it when it already has an account", async () => {
        mockSignUp.mockRejectedValue(err("auth/email-already-in-use"));
        mockSignIn.mockResolvedValue({});
        await typed("signup");
        expect(mockSignIn).toHaveBeenCalledWith({}, "name@x.nz", "hunter22");
      });

      it("sends the reset to it", async () => {
        mockReset.mockResolvedValue(undefined);
        await typed("reset");
        expect(mockReset).toHaveBeenCalledWith({}, "name@x.nz");
      });

      // quiz.js: an email of spaces alone is no email ("Enter your email.").
      it("is no email when it is spaces alone", async () => {
        const { result } = await renderHook(() => useAuthForm("reset", undefined, quiz));
        await act(async () => result.current.setEmail("   "));
        expect(result.current.canSubmit).toBe(false);
      });
    });

    // quiz.js's mode click: the email kept, the form drawn afresh, so its password box is empty, on every switch
    // between Create, Sign in and the reset.
    it("empties the password on every switch of way, keeping the email", async () => {
      const { result } = await renderHook(() => useAuthForm("signup", undefined, quiz));
      const typed = async () => act(async () => result.current.setPassword("hunter22"));
      await act(async () => result.current.setEmail("a@b.com"));

      for (const to of ["login", "reset", "signup", "login", "signup"] as const) {
        await typed();
        await act(async () => result.current.setMode(to));
        expect([result.current.mode, result.current.email, result.current.password]).toEqual([to, "a@b.com", ""]);
      }
    });

    // The login screen's paths, without the opt-in, as they were.
    describe("left out (the login screen)", () => {
      it("sends the email as typed", async () => {
        mockSignIn.mockResolvedValue({});
        const { result } = await renderHook(() => useAuthForm("login"));
        await act(async () => {
          result.current.setEmail("  name@x.nz ");
          result.current.setPassword("pw");
        });
        expect(result.current.canSubmit).toBe(true);

        await act(async () => result.current.submit());

        expect(mockSignIn).toHaveBeenCalledWith({}, "  name@x.nz ", "pw");
      });

      it("keeps the password on a switch of way", async () => {
        const { result } = await renderHook(() => useAuthForm("login"));
        await act(async () => result.current.setPassword("pw"));
        await act(async () => result.current.setMode("signup"));
        expect(result.current.password).toBe("pw");
      });

      it("still needs Confirm to match", async () => {
        const { result } = await renderHook(() => useAuthForm("signup"));
        await act(async () => {
          result.current.setEmail("a@b.com");
          result.current.setPassword("pw");
        });
        expect(result.current.canSubmit).toBe(false);
      });

      it("says an email has an account, and signs nothing in", async () => {
        mockSignUp.mockRejectedValue(err("auth/email-already-in-use"));
        const { result } = await renderHook(() => useAuthForm("signup"));
        await act(async () => {
          result.current.setEmail("has@b.nz");
          result.current.setPassword("pw");
          result.current.setConfirm("pw");
        });

        await act(async () => result.current.submit());

        expect(mockSignIn).not.toHaveBeenCalled();
        expect(result.current.mode).toBe("signup");
        expect(result.current.err).toBe("An account with this email already exists.");
      });

      it("says an email has no account on a reset", async () => {
        mockReset.mockRejectedValue(err("auth/user-not-found"));
        const { result } = await renderHook(() => useAuthForm("reset"));
        await act(async () => result.current.setEmail("a@b.com"));

        await act(async () => result.current.submit());

        expect(result.current.err).toBe("No account found with that email.");
        expect(result.current.notice).toBeNull();
      });
    });
  });
});
