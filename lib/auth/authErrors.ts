const FRIENDLY_AUTH_ERRORS: Record<string, string> = {
  "auth/account-exists-with-different-credential":
    "An account already exists with this email — sign in with your password instead.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-not-found": "No account found with that email.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Choose a password with at least 6 characters.",
  "auth/too-many-requests": "Too many attempts — try again in a few minutes.",
  "auth/network-request-failed": "Network error — check your connection and try again.",
  "auth/user-disabled": "This account has been disabled.",
};

export function getAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  if (code && FRIENDLY_AUTH_ERRORS[code]) return FRIENDLY_AUTH_ERRORS[code];
  return error instanceof Error ? error.message : "Something went wrong";
}

// The trip quiz's account step says it in the website's words (kiwiguide-site public/plan/account.js authErrorMessage),
// by the SDK's code for what its REST code says; anything else is its catch-all.
const SITE_AUTH_ERRORS: Record<string, string> = {
  "auth/weak-password": "Choose a password with at least 6 characters.",
  "auth/invalid-credential": "The email or password is wrong.",
  "auth/wrong-password": "The email or password is wrong.",
  "auth/user-not-found": "The email or password is wrong.",
  "auth/invalid-email": "Check the email address.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.",
};

export function getSiteAuthErrorMessage(error: unknown): string {
  return SITE_AUTH_ERRORS[(error as { code?: string })?.code ?? ""] ?? "Something went wrong. Check your connection and try again.";
}

/** The website's words for a sign-up with an email that has an account, whose password isn't the one typed (or that
 *  was made with Google or Apple). */
export const EMAIL_TAKEN = "That email already has an account. Sign in with its password, or with Google or Apple.";
