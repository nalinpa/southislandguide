import { Alert, Linking } from "react-native";

// App Review asks for a privacy policy (5.1.1(i)) inside the app: the Account tab's rows, and the trip quiz's Terms line.
// kiwiguide.app holds Kiwi Guide's one copy of both (owner, 2026-12-08). The two pages link only to each
// other and to email, never to the rest of the site, which sells: keep it that way (App Review 3.1.1).
export const PRIVACY_URL = "https://kiwiguide.app/privacy/";
export const TERMS_URL = "https://kiwiguide.app/terms/";

// Out of the app, to the browser or Mail. That can fail (no mail account set up on the
// phone), so say where to go instead.
export const openOut = (url: string, instead: string) =>
  Linking.openURL(url).catch(() => Alert.alert("Couldn't Open", instead));
