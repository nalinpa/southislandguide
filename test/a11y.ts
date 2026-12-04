// A screen as VoiceOver reaches it, for the quiz's sweep (stage 8 of docs/plans/app-trip-builder.md). Everything a
// finger can tap (a press handler, which every touchable and pressable gives its view) must have a role and a name:
// its label, or else its words. A view kept from VoiceOver (accessible={false}) isn't one of its stops.
//
// The kit's AppButton is stood in for by test/uiKitMock, whose button always says "button": the real one's role is
// pinned in the kit's own tests. What is swept here is everything else on the screen, and that each kit button has
// words.

type Node = {
  type: unknown;
  props: Record<string, any>;
  children: (Node | string)[];
  queryAll: (match: (n: Node) => boolean) => Node[];
};

/** Every string and number in the node's Text, in order. */
export function wordsIn(node: Node): string {
  return node
    .queryAll((n) => n.type === "Text")
    .flatMap((t) => [t.props.children].flat())
    .filter((c) => typeof c === "string" || typeof c === "number")
    .join(" ");
}

/** What can be tapped on screen, as VoiceOver reaches it. */
export function tappable(root: Node): Node[] {
  return root.queryAll((n) => typeof n.props.onClick === "function" && n.props.accessible !== false);
}

/**
 * A screen's structure, top to bottom, for a reviewer to read in an inline snapshot (docs/plans/1.7-app-flow.md,
 * section 4): each thing VoiceOver stops on, or line of words, with the testIDs of the views it sits in (the bands,
 * cards, pages and bars), then its role (or its own testID, or "line"), its words and what is true of its state.
 * e.g. `quiz-page > quiz-body > button "Solo. Just me" selected`. What is hidden from VoiceOver is left out; a view
 * that isn't a stop itself (accessible={false}) still has what is in it reached, as VoiceOver does; a line of words
 * marked so isn't read.
 */
export function outline(root: Node): string {
  const own = (n: Node): string => n.children.map((c) => (typeof c === "string" ? c : own(c))).join("");
  const lines: string[] = [];
  const walk = (n: Node, path: string[]) => {
    const p = n.props;
    if (p.accessibilityElementsHidden || p.importantForAccessibility === "no-hide-descendants") return;
    if (p.accessible === false && n.type === "Text") return;
    if (n.type === "Text" || p.accessible) {
      const words = p.accessibilityLabel ?? (n.type === "Text" ? own(n) : wordsIn(n));
      const kind = p.accessibilityRole ?? (n.type === "Text" ? "line" : (p.testID ?? "line"));
      const state = Object.keys(p.accessibilityState ?? {}).filter((k) => p.accessibilityState[k] === true);
      const value = p.accessibilityValue?.text ? ` ${p.accessibilityValue.text}` : "";
      lines.push([...path, [`${kind} "${words}"${value}`, ...state].join(" ")].join(" > "));
      return;
    }
    for (const c of n.children) if (typeof c !== "string") walk(c, p.testID ? [...path, p.testID] : path);
  };
  walk(root, []);
  return lines.join("\n");
}

/** Each tappable thing with no role or no name, said with its role and name, so a test can expect none. */
export function unnamed(root: Node): string[] {
  return tappable(root)
    .map((n) => ({ role: n.props.accessibilityRole ?? n.props.role, name: n.props.accessibilityLabel ?? wordsIn(n) }))
    .filter((b) => !b.role || !String(b.name).trim())
    .map((b) => `${b.role ?? "no role"}: "${b.name}"`);
}
