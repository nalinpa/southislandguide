import { auth } from "@/lib/firebase";

export async function getToken(): Promise<string | null> {
  // Firebase restores the saved sign-in asynchronously, so on a cold start currentUser is null for
  // the first moments. Without this wait the app's first places request goes out unauthenticated
  // and the api answers with premium teasers (no description), which then only repairs itself when
  // useEntitlementGate refetches, and not at all if that refetch fails.
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    // The client's optionalAuthGet swallows whatever this throws and retries the request
    // anonymously, and the api answers an anonymous caller with premium teasers: a valid 200 that
    // the app then keeps, a place's page for two weeks. So a momentary cached-token failure turns
    // into durably missing paid content. Force a refresh before giving up.
    return user.getIdToken(true);
  }
}
