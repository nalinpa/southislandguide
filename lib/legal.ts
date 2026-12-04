import { Alert, Linking } from "react-native";

// App Review asks for a privacy policy (5.1.1(i)) inside the app: the Account tab's rows, and the trip quiz's Terms line.
// The page may move with the Kiwi Guide rename: change it here.
export const PRIVACY_URL = "https://blacksands.app/kiwi-guide#privacy";
export const TERMS_URL = "https://blacksands.app/kiwi-guide#terms";

// Out of the app, to the browser or Mail. That can fail (no mail account set up on the
// phone), so say where to go instead.
export const openOut = (url: string, instead: string) =>
  Linking.openURL(url).catch(() => Alert.alert("Couldn't Open", instead));
