// The account step (owner, 2026-11-27: "trips require an account", "account first"): after the last question, someone
// not signed in creates an account or signs in, and only then are the trips built. The website's step (kiwiguide-site
// public/plan/quiz.js, its `account` screen; docs/plans/1.7-app-flow.md, Task 9) on the quiz's page. On the band: the
// title for the way it is open, and the line with the way to the other; then a card of the trip asked for. Then Apple
// and Google (the app's native buttons), and Continue with email, which opens the engine's form in place: one password
// with an eye on it, the email box just above Build my trip. The Terms line on Create. Sideways, a book: the band and
// the card on the left page, the ways in and the form on the right. Nothing here moves the quiz on: once the session is
// signed in, the screen does (quizFlow's accountStep).
import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { Mail } from "lucide-react-native";

import { SocialSignInButtons } from "@/components/auth/SocialSignInButtons";
import { useAuthForm } from "@/lib/hooks/useAuthForm";
import { EMAIL_OPT_IN_LABEL } from "@/lib/hooks/useEmailOptIn";
import { PRIVACY_URL, TERMS_URL, openOut } from "@/lib/legal";
import { routeName, townPhoto, tripSpan } from "@/lib/tripBuilder/flowWords";
import { tokens } from "@/lib/ui/tokens";
import { AuthPanel } from "@/lib/uiKit";
import { QuizLayout } from "./QuizLayout";
import type { StepProps } from "./QuizSteps";
import { BandCard, NIGHT, QuizHead } from "./quizParts";

// The website's title for each of its three ways, by the form's name for each (its create, signin, forgot).
const TITLE = {
  signup: "Create your free account and we’ll build your trip",
  login: "Sign in and we’ll build your trip",
  reset: "Reset your password",
} as const;

// The form's words, the website's: its button for each way, and its words for the engine's own links under the form.
// The engine always draws one way to another mode there (the website's is on the band, but for Forgot password?): on
// Create "Sign in", on Sign in "Create account" and Forgot password?, on the reset Back to sign in.
// ponytail: the engine has no opt-in to leave its links out; one (and the reset's link to Create) when the owner asks.
const LABELS = {
  submitSignup: "Build my trip",
  submitLogin: "Sign in",
  submitReset: "Send reset email",
  haveAccount: "Sign in",
  createAccount: "Create account",
};

// The website's line in the form's error line when the sign-in ran out mid-save (its account.js saveErrorMessage).
const SIGN_IN_AGAIN = "Please sign in again to save your trip.";

/**
 * again: the sign-in ran out as a trip was saved, so the form opens on Sign in with their email, as the website's does.
 * today: whether the day picked is still to come, for the card's dates.
 */
export function AccountStep({ state, again, today = new Date() }: StepProps & { today?: Date }) {
  const form = useAuthForm(again ? "login" : "signup", again ? { email: again.email, err: SIGN_IN_AGAIN } : undefined, { tripQuiz: true });
  const [socialBusy, setSocialBusy] = useState(false);
  // The email form: opened in place by Continue with email, or by an error to show (quiz.js openEmail, setErr), and
  // never closed again on this screen, so an error in it never goes out of sight. Open too while there's an email in it
  // and on the reset, which has no other way in (quiz.js 1005).
  const [opened, setOpened] = useState(false);
  if (form.err && !opened) setOpened(true);
  const open = opened || form.mode === "reset" || !!form.email;
  // Said aloud as it shows: the website's error line is an alert, the reset's line in it too (quiz.js setErr); iOS has
  // no live region (the engine's line only has Android's). Each new line once, the same line drawn again not; a try
  // empties the line first, so another try's line is said again. Queued behind the title a switch of way sends the
  // screen reader to (the taken email's). The step is only drawn while it shows, so nothing is said from behind.
  const said = form.err ?? form.notice;
  useEffect(() => {
    if (said) AccessibilityInfo.announceForAccessibilityWithOptions(said, { queue: true });
  }, [said]);
  // Every way in is held while one is under way (quiz.js setDisabled).
  const busy = form.busy || socialBusy;
  // The way to the other mode, in the line under the title (.q-link): the line's own colour, bolder, underlined.
  const to = (mode: "signup" | "login", label: string) => (
    <Text accessibilityRole="link" disabled={busy} onPress={() => form.setMode(mode)} style={styles.link}>
      {label}
    </Text>
  );
  const lead =
    form.mode === "signup" ? (
      <>Already have one? {to("login", "Sign in")}</>
    ) : form.mode === "login" ? (
      <>Use your Kiwi Guide account. New here? {to("signup", "Create account")}</>
    ) : (
      "We will email you a link to choose a new password."
    );
  const page = (url: string, label: string) => (
    <Text accessibilityRole="link" onPress={() => void openOut(url, `Visit ${url}`)} style={styles.termsLink}>
      {label}
    </Text>
  );
  return (
    <QuizLayout
      narrow
      band={
        <>
          {/* Drawn afresh for each way, so a screen reader is sent to its new title, as the website moves focus. */}
          <QuizHead key={form.mode} title={TITLE[form.mode]} lead={lead} />
          {/* The trip asked for, from the answers alone (no trip is built yet): the start town's photo at its left,
              where it goes and when, as the trip's card says them. */}
          <BandCard>
            <View style={styles.trip}>
              <Image
                testID="account-photo"
                source={{ uri: townPhoto(state.start) }}
                style={styles.tripPhoto}
                contentFit="cover"
                transition={150}
                accessible={false}
              />
              <View style={styles.tripWords}>
                <Text style={styles.tripName}>{routeName(state.start, state.end)}</Text>
                <Text style={styles.tripWhen}>{tripSpan(state, state.days ?? 0, today)}</Text>
              </View>
            </View>
          </BandCard>
        </>
      }
      body={
        <>
          {form.mode === "reset" ? null : (
            <>
              <SocialSignInButtons onError={form.setErr} onBusyChange={setSocialBusy} disabled={form.busy} />
              <MailButton open={open} disabled={busy} onPress={() => setOpened(true)} />
            </>
          )}
          {open ? (
            <AuthPanel
              mode={form.mode}
              email={form.email}
              password={form.password}
              confirm={form.confirm}
              busy={busy}
              err={form.err}
              notice={form.notice}
              canSubmit={form.canSubmit}
              onChangeMode={form.setMode}
              onChangeEmail={form.setEmail}
              onChangePassword={form.setPassword}
              onChangeConfirm={form.setConfirm}
              onSubmit={() => void form.submit()}
              optIn={{ label: EMAIL_OPT_IN_LABEL, value: form.emailOptIn, onChange: form.setEmailOptIn }}
              noConfirm
              passwordEye
              labels={LABELS}
              // The login screen's form (SignInForm): outlined boxes with 12 pt corners, dark labels, the links in teal
              // (orange is the one main button), Forgot password? under the password box, which is empty: its label
              // says what it is. The reset's line in the words' colour, as the website's (.q-ok).
              tone="light"
              radius={12}
              layout="stacked"
              placeholders={{ password: "" }}
              labelSize={15}
              colors={{ label: tokens.colors.text, link: tokens.colors.selected, notice: tokens.colors.text }}
            />
          ) : null}
          {form.mode === "signup" ? (
            <Text style={styles.terms}>
              By creating an account you agree to the {page(TERMS_URL, "Terms")} and {page(PRIVACY_URL, "Privacy Policy")}.
            </Text>
          ) : null}
        </>
      }
    />
  );
}

/**
 * Continue with email (.q-mailbtn): as wide as Apple and Google, its envelope at the left. Once the form is open it is
 * the form's heading, no longer a box: its words bold from the left. Still the button that opened it, expanded.
 */
function MailButton({ open, disabled, onPress }: { open: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.mail, open ? styles.mailOpen : styles.mailShut, disabled && styles.off]}
      activeOpacity={open ? 1 : 0.7}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
    >
      <View style={styles.mailIcon} pointerEvents="none">
        <Mail size={20} strokeWidth={2} color={tokens.colors.text} />
      </View>
      <Text style={[styles.mailWords, open && styles.mailWordsOpen]}>Continue with email</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  link: { fontWeight: "600", textDecorationLine: "underline" },
  // .q-acct-trip: the start town's photo at the card's left, 96 wide and at least 88 tall, dark until it loads; where it
  // goes and when beside it, at the trip page's 17 (.q-paytrip p).
  trip: { flexDirection: "row" },
  tripPhoto: { width: 96, minHeight: 88, backgroundColor: NIGHT },
  tripWords: { flex: 1, justifyContent: "center", gap: 2, paddingVertical: 14, paddingHorizontal: 16 },
  tripName: { fontSize: 17, lineHeight: 24, fontWeight: "800", color: tokens.colors.text },
  tripWhen: { fontSize: 17, lineHeight: 24, color: tokens.colors.text2 },
  // .q-mailbtn: 56 tall with 16 corners, on the card colour with the form boxes' edge; the envelope 20 in, the words
  // centred clear of it.
  mail: { justifyContent: "center", paddingLeft: 52 },
  mailShut: {
    minHeight: 56,
    paddingRight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    backgroundColor: tokens.colors.bgCard,
  },
  // .q-mailbtn[aria-expanded="true"]: a full finger tall, no box.
  mailOpen: { minHeight: 44 },
  mailIcon: { position: "absolute", left: 20, top: 0, bottom: 0, justifyContent: "center" },
  mailWords: { fontSize: 17, lineHeight: 22, fontWeight: "600", textAlign: "center", color: tokens.colors.text },
  mailWordsOpen: { fontWeight: "800", textAlign: "left" },
  off: { opacity: 0.5 },
  // .q-terms: small, centred, in the words' colour, right under the ways in; its links underlined.
  terms: { fontSize: 13, lineHeight: 19, textAlign: "center", color: tokens.colors.text },
  termsLink: { textDecorationLine: "underline" },
});
