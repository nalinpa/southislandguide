import { useCallback, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import * as Sentry from "@sentry/react-native";
import { auth } from "@/lib/firebase";
import { EMAIL_TAKEN, getAuthErrorMessage, getSiteAuthErrorMessage } from "@/lib/auth/authErrors";
import { logSignUp } from "@/lib/analytics";
import { saveEmailOptIn } from "@/lib/hooks/useEmailOptIn";

type Mode = "login" | "signup" | "reset";

const codeOf = (e: unknown) => (e as { code?: string })?.code;

// start: what the form opens with besides its mode, for a caller that knows it (the trip quiz, after the api turned
// a sign-in down: their email, and the line saying why). Left out, the form opens empty.
// tripQuiz: the trip quiz's account step, the website's rules (kiwiguide-site public/plan/quiz.js, its submit and
// fail). No Confirm password. A sign-up with an email that already has an account signs in with what was typed, as
// Sign in would; if that isn't its password, the form goes to Sign in with the email kept, the password empty, and
// why. Any switch of way empties the password. What went wrong, and the reset's line, in the website's words. The login
// screen leaves it out.
export function useAuthForm(initialMode: Mode, start?: { email?: string; err?: string | null }, opts?: { tripQuiz?: boolean }) {
  const tripQuiz = !!opts?.tripQuiz;
  const [mode, setModeRaw] = useState<Mode>(initialMode);
  const [email, setEmailRaw] = useState(start?.email ?? "");
  const [password, setPasswordRaw] = useState("");
  const [confirm, setConfirmRaw] = useState("");
  // Unticked until the person ticks it: consent is given, never assumed.
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(start?.err ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  // An error (the email's or a provider's) goes when the person edits a field or changes mode.
  // useCallback: the setters stay stable across renders, as plain useState setters were.
  // The trip quiz: a switch of way empties the password, as the website draws its form afresh (quiz.js's mode click).
  const setMode = useCallback((v: Mode) => (setErr(null), tripQuiz && setPasswordRaw(""), setModeRaw(v)), [tripQuiz]);
  const setEmail = useCallback((v: string) => (setErr(null), setEmailRaw(v)), []);
  const setPassword = useCallback((v: string) => (setErr(null), setPasswordRaw(v)), []);
  const setConfirm = useCallback((v: string) => (setErr(null), setConfirmRaw(v)), []);

  const title =
    mode === "login" ? "Welcome back" : mode === "signup" ? "Create account" : "Reset your password";
  const subtitle =
    mode === "login"
      ? "Sign in to continue"
      : mode === "signup"
        ? "Sign up to get started"
        : "We'll email you a reset link";

  // The trip quiz trims the email before it is used, as the website does (quiz.js submit): iOS's QuickType email
  // suggestion ends in a space. An email of spaces alone is none.
  const sent = tripQuiz ? email.trim() : email;

  const canSubmit = useMemo(() => {
    if (!sent) return false;
    if (mode === "reset") return true;
    if (!password) return false;
    if (mode === "signup" && !tripQuiz && password !== confirm) return false;
    return true;
  }, [sent, password, confirm, mode, tripQuiz]);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, sent, password);
      } else if (mode === "signup") {
        // The trip quiz: an email that has an account is signed in with what was typed (quiz.js 2071).
        const made = await createUserWithEmailAndPassword(auth, sent, password).catch((e) => {
          if (!tripQuiz || codeOf(e) !== "auth/email-already-in-use") throw e;
          return null;
        });
        if (made) {
          logSignUp("email");
          // Yes or no, both recorded. Not awaited: the account exists, so a failed save (no
          // signal) mustn't stop the sign-up. The answer then reads as no, which is safe.
          saveEmailOptIn(made.user.uid, emailOptIn).catch(Sentry.captureException);
        } else {
          // Not a new account: no sign-up counted and no email box saved, as the website (its afterSignIn).
          try {
            await signInWithEmailAndPassword(auth, sent, password);
          } catch (e) {
            const code = codeOf(e);
            if (code !== "auth/invalid-credential" && code !== "auth/wrong-password") throw e;
            // Not its password (or an account made with Google or Apple): Sign in, the email kept (quiz.js fail).
            setModeRaw("login");
            setPasswordRaw("");
            // The email box was for a new account: unticked again, as the website's (optIn: false).
            setEmailOptIn(false);
            setErr(EMAIL_TAKEN);
            return;
          }
        }
      } else {
        // The trip quiz: an email with no account looks the same as one with (account.js resetPassword).
        await sendPasswordResetEmail(auth, sent).catch((e) => {
          if (!tripQuiz || codeOf(e) !== "auth/user-not-found") throw e;
        });
        setNotice(tripQuiz ? "If that email has an account, a reset link is on its way." : "Check your email for a reset link.");
      }
    } catch (e) {
      setErr(tripQuiz ? getSiteAuthErrorMessage(e) : getAuthErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return {
    mode,
    setMode,
    title,
    subtitle,
    email,
    setEmail,
    password,
    setPassword,
    confirm,
    setConfirm,
    emailOptIn,
    setEmailOptIn,
    busy,
    err,
    setErr,
    notice,
    canSubmit,
    submit,
  };
}
