// The quiz's page, laid out for the window it has (docs/plans/1.7-app-flow.md, Tasks 4 and 6). A step hands over its band
// (the question and its lines, drawn on the page as QuizHead draws it: no coloured band, the owner's call), the trip so
// far, its answers (body) and its button (foot), which sits at the foot of the page, across its row.
// - A phone (under 600: phones, the folded Duo, Split View): the website's phone page, one column that scrolls: the
//   band, the answers, the trip so far right under them, the button at the foot.
// - Wide and upright (the open Duo, an iPad): the same page, the band across the window and the rest in a centred
//   column: 520, or 760 from 768 wide with the answers two to a row (the website's iPad rule, styles.css).
// - Wide and sideways (the open Duo, an iPad): a book split at the fold. The band and the trip so far on the left page,
//   the answers and the button on the right, each page scrolling by itself. Nothing crosses the fold.
// One tree on every width: only styles change and a slot fills or empties (the Duo rule from 1.4, as SiteDetail's). The
// step, which holds its picks, is above this; the page is the same view throughout, the right page in a book, so
// folding or turning keeps the step, the picks and the page's scroll. Only the band moves, to the left page and back.
// A step not split yet is all body, in today's one column, on every width; so are the swipe cards, which have no band.
// The two pauses hand over their photos too (Task 7): in a book the photos are the left page, alone, and the band moves to
// the right page over the rest; on one page the step has them in its card, which takes the page's spare height, so the
// button sits right under it.
// Each part is named for an outline (test/a11y.ts): quiz-left and quiz-right are a book's pages, else quiz-page; the
// answers are quiz-pairs where they go two to a row, else quiz-body; the button is quiz-foot; a pause's photos quiz-photos.
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHalves, useWide } from "@blacksands/ui";

import { tokens } from "@/lib/ui/tokens";
import { IPAD_FROM, PairWidth, QUIZ_COLUMN } from "./quizParts";

// The website's iPad rule: from 768 wide, a 760 column, and a question's buttons and cards two to a row, 14 apart.
const IPAD_COLUMN = 760;
const PAIR_GAP = 14;

type Props = {
  /** The question and its lines. Left out: a step not split yet, all body. */
  band?: ReactNode;
  /** The trip so far: under the answers, or under the band on a book's left page. */
  soFar?: ReactNode;
  /** The answers. */
  body: ReactNode;
  /** The step's own button, at the foot of the page. */
  foot?: ReactNode;
  /** The answers are a list of buttons, town cards or trip cards: two to a row in the iPad's column. */
  pairs?: boolean;
  /** A pause's photos: a book's left page, filling it. On one page they are left out: the step has them in its body
      (useBook), which then takes the page's spare height. */
  photos?: ReactNode;
  /** The website's phone width at every size, as its pauses (the account step: .q-main:has(.q-form), 520 at most). */
  narrow?: boolean;
};

/** Whether a step with a band is laid out as a book: wide and sideways (the open Duo, an iPad). */
export function useBook() {
  const wide = useWide();
  const { upright } = useHalves();
  return wide && !upright;
}

export function QuizLayout({ band, soFar, body, foot, pairs, photos, narrow }: Props) {
  const wide = useWide();
  const inBook = useBook();
  const { width, foldX, upright } = useHalves();
  const insets = useSafeAreaInsets();
  const split = band != null;
  const book = split && inBook;
  // A pause: its photos the left page in a book, the band on the right with the rest; on one page its body fills.
  const pause = photos != null;
  // The website's pauses keep to its phone width at every size (.q-main:has(> .q-brk)): their places' photos are 400 px.
  const column = split && !pause && !narrow && wide && upright && width >= IPAD_FROM ? IPAD_COLUMN : QUIZ_COLUMN;
  // Screen keeps the side insets; the page pads 16 each side.
  const room = Math.min(column, width - insets.left - insets.right - 2 * tokens.space.md);
  const pair = pairs && column === IPAD_COLUMN ? Math.floor((room - PAIR_GAP) / 2) : null;
  const content = [styles.content, { paddingBottom: 24 + insets.bottom }];
  const inColumn = [styles.column, { maxWidth: column }];
  const bandView = (
    <View testID="quiz-band">
      <View style={[inColumn, styles.band]}>
        {band}
        {book ? soFar : null}
      </View>
    </View>
  );
  return (
    <View style={[styles.fill, book && styles.row]}>
      {book ? (
        <ScrollView testID="quiz-left" style={[styles.left, { width: foldX - insets.left }]} contentContainerStyle={content} {...SCROLL}>
          {pause ? (
            <View testID="quiz-photos" style={styles.photos}>
              {photos}
            </View>
          ) : (
            bandView
          )}
        </ScrollView>
      ) : null}
      {/* The same view in a book, named for its page: folding or turning keeps it, and its scroll. */}
      <ScrollView testID={book ? "quiz-right" : "quiz-page"} style={styles.fill} contentContainerStyle={content} {...SCROLL}>
        {split && (!book || pause) ? bandView : null}
        <View testID={pair ? "quiz-pairs" : "quiz-body"} style={[inColumn, pair ? styles.pairs : styles.body]}>
          <PairWidth.Provider value={pair}>{body}</PairWidth.Provider>
          {book ? null : soFar}
          {foot ? (
            <View testID="quiz-foot" style={[styles.foot, pause && !book && styles.footUnder]}>
              {foot}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

// No bounce when a question fits the screen, so a sideways drag on the days slider or a swipe card stays theirs. The
// account step's form: a tap on a button with the keyboard up is the button's, and a drag down puts the keyboard away.
const SCROLL = {
  showsVerticalScrollIndicator: false,
  alwaysBounceVertical: false,
  keyboardShouldPersistTaps: "handled",
  keyboardDismissMode: "interactive",
} as const;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: "row" },
  left: { flexGrow: 0, flexShrink: 0 },
  // .q-main: as tall as the screen under the top row, so a question's buttons and cards can share it.
  content: { flexGrow: 1, gap: 12, paddingTop: tokens.space.xs, paddingHorizontal: tokens.space.md },
  column: { width: "100%", alignSelf: "center" },
  band: { gap: 12 },
  body: { flexGrow: 1, gap: 12 },
  // The website's grid of two: the rows at the top, anything not an answer across its own row.
  pairs: { flexGrow: 1, flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start", gap: PAIR_GAP },
  // .q-next: at the foot of the page, under the trip so far (right under the answers in the grid of two, as the
  // website's), across its row.
  foot: { width: "100%", flexGrow: 1, justifyContent: "flex-end", gap: 8 },
  // A pause on one page: its card takes the spare height, the button right under it.
  footUnder: { flexGrow: 0 },
  // A pause's photos on a book's left page, filling it.
  photos: { flexGrow: 1 },
});
