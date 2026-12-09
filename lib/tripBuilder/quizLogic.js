// COPIED from kiwiguide-site public/plan/quiz.js at 2e24e89. The web page half is left out. Don't edit here: change it on the
// website, then run `node scripts/copy-site-builder.mjs`.
// The trip quiz: where you start, how long, when, how you like to travel, then a trip built for the answers (builder.js).
// The pure functions at the top are tested (test/quiz.test.js); the page code at the bottom only runs in a browser.

var PHOTO = "https://api.blacksands.app/images/southislandguide/";
// fact: the first photo break's line, under where the trip goes and its days (the owner's words, 2026-11-23). site: the featured place
// its photo shows, which that break leaves out of its photos (Christchurch's tram isn't featured). sub: the start screen card's
// line, one short line to take in at a glance before the tap
var TOWNS = [
  { id: "queenstown", out: "Finish in Queenstown", name: "Queenstown", sub: "Lakes, mountains and Milford Sound", fact: "Lake and mountains in every direction and more adventure than you could pack into a month.", img: PHOTO + "83c8fb79-67b4-43a7-a0cc-de7a7b82b9b1.webp", site: "skyline-queenstown-gondola-and-luge" },
  { id: "christchurch", out: "Finish in Christchurch", name: "Christchurch", sub: "The Garden City, Tekapo and Kaikōura", fact: "A garden city with fresh energy, great food and a lively bar scene, and the beach and the Port Hills both close by.", img: PHOTO + "d0b04f9f-6230-4ca0-aa7d-7192a27d06e0.webp" },
  { id: "picton", out: "Take the ferry back to Wellington", name: "Picton", sub: "Off the ferry and into the Marlborough Sounds", fact: "A laid-back harbour town at the edge of the Marlborough Sounds with boat trips, bush walks and wineries close by.", img: PHOTO + "7711e2f4-268e-4f3e-ab25-30d72a357cbe.webp", site: "queen-charlotte-track-day-walk" },
  // Larnach Castle, Moturoa / Rabbit Island, Stirling Point (Bluff): featured places in each town
  // more: behind the start screen's "Other towns" button (the owner, 2026-11-23)
  { id: "dunedin", out: "Finish in Dunedin", name: "Dunedin", sub: "Wildlife, a castle and steep streets", fact: "A southern city with real character and a wild peninsula where albatross, penguins and seals live just out of town.", img: PHOTO + "6bdb19f2-c7e1-4601-bfd2-0c4265831f74.webp", site: "larnach-castle", more: true },
  { id: "nelson", out: "Finish in Nelson", name: "Nelson", sub: "Golden beaches and Abel Tasman", fact: "The sunniest spot in the country with golden beaches and Abel Tasman a short drive away.", img: PHOTO + "8d44a03a-d3ba-4c71-ba59-a25faf23e4b5.webp", site: "moturoa-rabbit-island", more: true },
  { id: "invercargill", out: "Finish in Invercargill", name: "Invercargill", sub: "The far south: Bluff and the Catlins", fact: "Friendly and unhurried and your way in to Bluff, the Catlins and the ferry across to Stewart Island.", img: PHOTO + "a2f24963-ec1c-4a10-a50c-31733b302595.webp", site: "stirling-point-bluff", more: true },
];

var STEPS = ["start", "band", "days", "finish", "break1", "season", "month", "dates", "pace", "drive", "who", "age", "vibe", "break2", "into", "food", "heard", "account", "choice", "reveal", "done"];

// "How long have you got?", the first quiz's rough lengths: each opens the days picker on its top number (2 to 21 days).
var BANDS = [
  { id: "weekend", label: "A long weekend", hint: "Three or four days", days: 4 },
  { id: "week", label: "About a week", hint: "Five to seven days", days: 7 },
  { id: "ten", label: "Ten days or so", hint: "A good chunk of the island", days: 10 },
  { id: "fortnight", label: "A couple of weeks", hint: "Time to slow down", days: 14 },
  { id: "long", label: "Three weeks", hint: "The whole island", days: 21 },
];
function bandOf(id) { return BANDS.filter(function (b) { return b.id === id; })[0]; }

// The fewest days from each start (row) to each finish (column) from which every length up to 21 gets a trip. The builder's
// day blocks set these (test/quiz.test.js checks them against builder.js). From Invercargill, the website-only day to Te
// Anau (owner, 2026-11-24) reaches Queenstown, and back to Invercargill, in 2.
var MIN_DAYS = {
  queenstown: { queenstown: 2, christchurch: 4, picton: 6, dunedin: 3, nelson: 7, invercargill: 2 },
  christchurch: { queenstown: 4, christchurch: 2, picton: 2, dunedin: 7, nelson: 3, invercargill: 6 },
  picton: { queenstown: 6, christchurch: 2, picton: 2, dunedin: 9, nelson: 2, invercargill: 8 },
  dunedin: { queenstown: 3, christchurch: 2, picton: 3, dunedin: 2, nelson: 4, invercargill: 5 },
  nelson: { queenstown: 8, christchurch: 4, picton: 3, dunedin: 11, nelson: 2, invercargill: 10 },
  invercargill: { queenstown: 2, christchurch: 3, picton: 5, dunedin: 2, nelson: 6, invercargill: 2 },
};
function minDays(start, end) { return (MIN_DAYS[start] && MIN_DAYS[start][end]) || 2; }
// The days are asked before the finish (owner, 2026-11-23). The fewest days any trip from this start takes:
function leastFrom(start) { var row = MIN_DAYS[start]; return row ? Math.min.apply(null, Object.keys(row).map(function (k) { return row[k]; })) : 2; }
// and the finishes a trip of this many days can reach from it, in the towns' order (never none: test/quiz.test.js).
function endsFor(start, days) { return TOWNS.filter(function (t) { return minDays(start, t.id) <= days; }).map(function (t) { return t.id; }); }
// The finish screen for a start and a number of days: the loop card (when the days get back), the towns shown as cards,
// and the towns behind "Somewhere else?" (only when there are two or more of them and the screen would run past four cards;
// none once it is open). Towns the days can't reach are left off (owner, 2026-11-23).
function finishCards(start, days, open) {
  var ok = endsFor(start, days), can = function (id) { return ok.indexOf(id) >= 0; };
  var rest = TOWNS.filter(function (t) { return t.id !== start && can(t.id); }), more = rest.filter(function (t) { return t.more; });
  var all = open || more.length < 2 || (can(start) ? 1 : 0) + rest.length <= 4;
  return {
    home: can(start),
    towns: rest.filter(function (t) { return all || !t.more; }).map(function (t) { return t.id; }),
    behind: all ? [] : more.map(function (t) { return t.id; }),
  };
}

var PACES = [
  { id: "easy", label: "Easy", hint: "Short walks, mostly flat. Skips the longest walk on a busy day." },
  { id: "some", label: "Some walking", hint: "A mix: a few good walks, nothing all day." },
  { id: "hikes", label: "Lots of walking", hint: "Adds the long walks of two hours or more in each town." },
];
var DRIVES = [
  { id: 120, label: "A little", hint: "Up to 2 hours a day" },
  { id: 240, label: "Some", hint: "Up to 4 hours a day" },
  { id: 360, label: "Happy to drive", hint: "Up to 6 hours a day" },
];
// A long way in few days: the drive between the start's and the finish's hubs (the app's own, test/quiz.test.js checks it
// against pack.js), spread over the days, is over 2 hours a day. The driving isn't asked then: Happy to drive (owner,
// 2026-11-24: "dont ask them about it on those short long distance trips"). Each: the fewest days 2 hours a day covers.
var LONG_DRIVES = { christchurch: { picton: 3 }, picton: { christchurch: 3 }, dunedin: { christchurch: 3, picton: 5, nelson: 5 }, invercargill: { christchurch: 4, picton: 6, nelson: 7 } };
function longDrive(start, end, days) { return !!(LONG_DRIVES[start] && LONG_DRIVES[start][end] > days); }
// Who's travelling, their age and how they heard of the app (owner, 2026-11-24): kept with the quiz answers (analytics) only,
// the trip the same whatever they say. Age and how they heard can be skipped ("skip").
var WHO = [
  { id: "solo", label: "Solo", hint: "Just me" },
  { id: "couple", label: "Couple", hint: "The two of us" },
  { id: "family", label: "Family", hint: "With kids" },
  { id: "group", label: "Group", hint: "Friends travelling together" },
];
var AGES = [{ id: "18-29", label: "18–29" }, { id: "30-44", label: "30–44" }, { id: "45-59", label: "45–59" }, { id: "60+", label: "60+" }];
var HEARD = [{ id: "app-store", label: "App Store" }, { id: "google", label: "Google" }, { id: "social", label: "Instagram or TikTok" }, { id: "friend", label: "A friend" }, { id: "other", label: "Other" }];
var VIBES = [
  { id: "relax", label: "Relax", hint: "Beaches, cafés, a slower day" },
  { id: "sightseeing", label: "Sightseeing", hint: "Lookouts, towns and the famous views" },
  { id: "nature", label: "Nature", hint: "Forest, lakes, wildlife and quiet" },
  { id: "adventure", label: "Adventure", hint: "Jet boats, bungy and big days out" },
];
// The place categories, less Food (its own question)
var INTO = [
  { id: "Scenic", label: "Scenic", hint: "Lookouts and big views" },
  { id: "Walks", label: "Walks", hint: "From a short stroll to a day out" },
  { id: "Nature", label: "Nature", hint: "Wildlife, lakes and forest" },
  { id: "Water", label: "Water", hint: "Beaches, boats, swimming" },
  { id: "Culture", label: "Culture", hint: "Museums, history and local stories" },
  { id: "Attractions", label: "Attractions", hint: "Gondolas, castles and the famous things" },
  { id: "Adventure", label: "Adventure", hint: "Jet boats, bungy and big days out" },
];
// The activities a card can add to the trip, each line naming places or towns the data tags. No surfing or mountain biking
// until the owner has tracked them (2026-11-23); skiing needs a card of its own once a ski field is tagged (none yet).
var ACTIVITIES = [
  { id: "skiing", label: "Skiing", hint: "Only offered June to October" },
  { id: "hot-pools", label: "Hot pools", hint: "Hanmer Springs, Tekapo Springs and more" },
  { id: "kayaking", label: "Kayaking", hint: "Abel Tasman, Wānaka, Franz Josef and more" },
  { id: "wildlife", label: "Wildlife", hint: "Kaikōura, Ōamaru, Dunedin and more" },
  { id: "stargazing", label: "Stargazing", hint: "Mt John and the Dark Sky Project, Tekapo" },
  { id: "wine", label: "Wine", hint: "Wine tours around Blenheim" },
];
// "What are you into?": a swipe card per kind of place (into) and per activity (act), mixed (owner, 2026-11-23). Each shows one
// real place (site) in its full-size app photo, credited as the app repo's docs/photo-sources.md records. Nature's whale says
// yes to wildlife too, so wildlife has no card of its own.
var DECK = [
  { into: "Scenic", site: "devils-staircase-lookout", img: PHOTO + "b2e5ef81-cc95-4268-a0e1-49263665fa12.webp", alt: "Lake Wakatipu below a long range of snow-capped mountains, with scrub in the foreground", credit: "public domain, via Wikimedia Commons" },
  { into: "Walks", site: "routeburn-track-day-walk", img: PHOTO + "75144c4e-3c1c-47c3-b1c9-fbe3e9041c51.webp", alt: "A wooden swing bridge on a walking track, leading into misty beech forest", credit: "ShakyIsles, CC BY-SA 4.0, resized" },
  { into: "Nature", act: "wildlife", site: "whale-watch-kaikoura", img: PHOTO + "d07fe98e-0016-4bdd-addc-5f078dc4c73e.webp", alt: "A whale’s tail rising out of the sea, with mountains behind", credit: "Whale Watch Kaikoura" },
  { into: "Water", site: "cruise-milford-small-boat-cruise", img: PHOTO + "67aba220-6978-4ea7-9ea9-5c747da82491.webp", alt: "A small cruise boat on Milford Sound below a sheer, bush-covered mountain wall, with a waterfall to the left", credit: "Great South" },
  { act: "hot-pools", site: "hanmer-springs-thermal-pools-and-spa", img: PHOTO + "cdbfb936-5b50-4d7c-9000-22a7ccdb4e04.webp", alt: "Turquoise thermal pools edged with rocks and bush, under a green shade sail", credit: "Kiwi05, CC BY-SA 3.0, resized" },
  { into: "Culture", site: "toitu-otago-settlers-museum", img: PHOTO + "c2dc5a91-bd45-4279-92eb-140446f5876e.webp", alt: "Two girls walking past a red wall covered in old framed portraits of settlers", credit: "DunedinNZ" },
  { act: "kayaking", site: "marahau-sea-kayaks", img: PHOTO + "bb7b4ee2-3468-46ed-a501-97df6aee549e.webp", alt: "Two people paddling an orange sea kayak past granite boulders in clear green water", credit: "Nelson Tasman" },
  { into: "Attractions", site: "west-coast-treetop-walk", img: PHOTO + "7e5886dd-76f1-4bf9-9c26-883d1b354eb2.webp", alt: "Two people walking along a steel walkway high above the rainforest canopy", credit: "BareKiwi" },
  { act: "stargazing", site: "dark-sky-project-summit-experience", img: PHOTO + "79feb9fe-90eb-48c5-853d-b4aaa193c5d7.webp", alt: "The Milky Way over a small observatory dome, with a group of stargazers in silhouette", credit: "Maki Yanagimachi, CC BY 4.0, resized" },
  { into: "Adventure", site: "franz-josef-glacier-heli-hike", img: PHOTO + "ff1293cd-b943-48ed-b68f-d7324dcfe48d.webp", alt: "Five hikers in helmets with ice axes standing on Franz Josef Glacier among towering blue-white ice", credit: "Franz Josef Glacier Guides" },
  { act: "wine", site: "wine-tours-by-bike", img: PHOTO + "4be2fd1c-491d-45fa-8c71-344cd6c7d1cb.webp", alt: "Two cyclists riding a lane between rows of golden autumn vines", credit: "Only Marlborough" },
];
// The second photo break: the first picked vibe in this order, else the last. The site's own photos (docs/photo-sources.md).
var VIBE_PHOTOS = [
  { vibe: "adventure", img: "/img/photo-shotover-jet-1200.webp", credit: "Photo: Shotover Jet, CC0, via Wikimedia Commons" },
  { vibe: "nature", img: "/img/photo-wanaka-tree-1200.webp", credit: "Photo: That Wānaka Tree, Keerti Siag photography, CC BY-SA 2.0, resized" },
  { vibe: "relax", img: "/img/photo-gore-bay-1200.webp", credit: "Photo: Cathedral Cliffs, Gore Bay, Michal Klajban, CC BY-SA 4.0, resized" },
  { vibe: "sightseeing", img: "/img/photo-pukaki-1200.webp", credit: "Photo: Lake Pukaki, Francis Vallance (Heritage Warrior), CC BY 2.0, resized" },
];

var SEASONS = [
  { id: "summer", feel: "Warm days for swimming and long evenings. Peak season, so book ahead.", label: "Summer", hint: "December to February", months: [11, 0, 1], line: "Summer: book the popular stays and cruises early. It’s the busiest time of year." },
  { id: "autumn", feel: "Quieter roads, settled weather and gold trees in Central Otago.", label: "Autumn", hint: "March to May", months: [2, 3, 4], line: "Autumn: quieter roads and gold trees in Central Otago. Nights get cold." },
  { id: "winter", feel: "Snow on the mountains and the ski fields. Cold nights, and some passes close.", label: "Winter", hint: "June to August", months: [5, 6, 7], line: "Winter: check the passes for snow before you drive, and carry chains." },
  { id: "spring", feel: "Lambs, waterfalls in full flow and fewer crowds. The weather changes fast.", label: "Spring", hint: "September to November", months: [8, 9, 10], line: "Spring: lambs and long days. Some walks close for lambing." },
];
var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function seasonOf(month) {
  return SEASONS.filter(function (s) { return s.months.indexOf(month) >= 0; })[0].id;
}
function seasonLine(season) {
  var s = SEASONS.filter(function (x) { return x.id === season; })[0];
  return s ? s.line : null;
}
function monthsOf(season, today) {
  var s = SEASONS.filter(function (x) { return x.id === season; })[0];
  if (!s) return [];
  return s.months.map(function (m) {
    return { month: m, year: today.getFullYear() + (m >= today.getMonth() ? 0 : 1) };
  }).sort(function (a, b) { return a.year - b.year || a.month - b.month; });
}
function iso(y, m, d) {
  var dt = new Date(y, m, d);
  return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
}
function startDateFor(answer, today) {
  var d = pickedDate(answer, today);
  if (d) return d; // the first day they picked (C-3)
  var m = answer.month;
  if (!m && answer.season) m = monthsOf(answer.season, today)[0];
  if (!m) { // no season: three months from today (the owner, 2026-11-23), the same day or, in a shorter month, its last
    var y = today.getFullYear(), mo = today.getMonth() + 3;
    return iso(y, mo, Math.min(today.getDate(), new Date(y, mo + 1, 0).getDate()));
  }
  if (m.year === today.getFullYear() && m.month === today.getMonth()) return iso(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  return iso(m.year, m.month, 1);
}

// ---- The first day of the trip (Part C, owner 2026-12-02): picked on a calendar after the month, or "unsure" ("I don't know my
// dates yet"); none with a season of Not sure yet. Calendar dates ("YYYY-MM-DD") throughout, counted in UTC, so no clock change or
// time zone moves a day; only "today" is the visitor's own (isoDay). Months are "YYYY-MM". The app's calendar is drawn from these.
// ponytail: four-digit years only (Next month has no end, but 9999 is 95,000 presses away)
function pad2(n) { return String(n).padStart(2, "0"); }
function isoDay(t) { return iso(t.getFullYear(), t.getMonth(), t.getDate()); } // a moment's day where the visitor is
function plusDays(d, n) { var p = d.split("-"), t = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return t.getUTCFullYear() + "-" + pad2(t.getUTCMonth() + 1) + "-" + pad2(t.getUTCDate()); }
function dateOk(d) { return typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && plusDays(d, 0) === d; } // a real date: 2027-02-30 isn't
function firstPick(today) { return plusDays(isoDay(today), 1); } // tomorrow: the first day that can be picked
// The date picked, while it's still to come: it stays good until its day is over where the visitor is. None with Not sure yet.
function pickedDate(st, today) { return st.season && st.season !== "unsure" && dateOk(st.date) && st.date >= isoDay(today) ? st.date : null; }
// Which month, year and season the trip is in (C-3): the date picked's, else the month chosen (month and year null for Not sure
// which month) in the season chosen; null when not sure of the season. What follows when they travel asks this, not the answers,
// which stay as chosen.
function whenOf(st, today) {
  var d = pickedDate(st, today), m = d ? +d.slice(5, 7) - 1 : null;
  if (d) return { month: m, year: +d.slice(0, 4), season: seasonOf(m), date: d };
  if (!st.season || st.season === "unsure") return null;
  return { month: st.month ? st.month.month : null, year: st.month ? st.month.year : null, season: st.season, date: null };
}
function monthAdd(ym, n) { var m = +ym.slice(5, 7) - 1 + n, y = +ym.slice(0, 4) + Math.floor(m / 12); return y + "-" + pad2(((m % 12) + 12) % 12 + 1); }
function monthName(ym) { return MONTH_NAMES[+ym.slice(5, 7) - 1] + " " + +ym.slice(0, 4); }
function dayName(d) { return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(d + "T00:00:00Z").getUTCDay()] + " " + +d.slice(8) + " " + monthName(d.slice(0, 7)); }
// The calendar opens on the date picked's month, else the month chosen, else the season's first coming one; never before
// tomorrow's month (an earlier one has no day left to pick).
function calOpens(st, today) {
  var m = st.month || monthsOf(st.season, today)[0], at = dateOk(st.date) ? st.date.slice(0, 7) : m ? m.year + "-" + pad2(m.month + 1) : "", min = firstPick(today).slice(0, 7);
  return at > min ? at : min;
}
// A month's weeks, Monday first: rows of seven days, "" before its 1st and after its last.
function monthGrid(ym) {
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1, cells = [], weeks = [], i;
  for (i = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; i > 0; i--) cells.push("");
  for (i = 1; i <= new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); i++) cells.push(ym + "-" + pad2(i));
  while (cells.length % 7) cells.push("");
  for (i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
// A trip of this many days from its first: its first and last days; and where a day is in it ("first", "in", "last" or "").
function tripRange(first, days) { return { first: first, last: plusDays(first, days - 1) }; }
function dayIn(d, first, days) { var r = first && tripRange(first, days); return !r || d < r.first || d > r.last ? "" : d === r.first ? "first" : d === r.last ? "last" : "in"; }
// The months shown: the one in view, and the next one too while the trip is in it (it runs into it, or a day there was picked).
function calMonths(view, first, days) {
  var next = monthAdd(view, 1);
  return first && tripRange(first, days).last.slice(0, 7) >= next && first.slice(0, 7) <= next ? [view, next] : [view];
}
// After a pick: the view stays, unless the trip would run on past the month below, when its own month comes into view.
function viewFor(view, first, days) { return tripRange(first, days).last.slice(0, 7) > monthAdd(view, 1) ? first.slice(0, 7) : view; }

// One separator everywhere: a dot with a space each side. Every screen is written with " · " and its dots swapped on render (see dots),
// because Overpass draws its middle dot (U+00B7) off to the left, so it reads as "·a"; U+2219 is centred.
var SEP = " ∙ ";

// A stop's picture: its own photo, else the app's default for it (self-hosted), else "".
function stopPhoto(i) { return i.thumb || (i.fallback ? "/img/places/" + i.fallback + ".webp" : ""); }
function plainStop(i) { return i.thumb && i.category.indexOf("Food") < 0 && i.category.indexOf("Stay") < 0; }
// A card photo for each trip: a stop that is not Food or Stay, from day 2 on when there is one, and not one an earlier card used.
// Falls back to any such stop, then any stop with a photo, then "" (a plain tile).
function tripPhotos(list) {
  var used = {};
  return list.map(function (t) {
    var days = t.days.length > 1 ? t.days.slice(1).concat(t.days.slice(0, 1)) : t.days;
    var items = [];
    days.forEach(function (d) { items = items.concat(d.items); });
    var pick = items.filter(function (i) { return plainStop(i) && !used[i.thumb]; })[0] || items.filter(plainStop)[0] || items.filter(function (i) { return i.thumb; })[0];
    if (!pick) { pick = items.filter(stopPhoto)[0]; return pick ? stopPhoto(pick) : ""; }
    used[pick.thumb] = true;
    return pick.thumb;
  });
}

// The paywall's photos, up to three: the trip's card photo, then of the other days' photos (each day's first plain stop), the
// one halfway along and the last. Only places' own photos: a trip whose card shows a default (no stop has a photo) gets none.
function heroPhotos(t, first) {
  var c = [], out = first && first.indexOf("/img/") !== 0 ? [first] : [];
  t.days.forEach(function (d) { var i = d.items.filter(plainStop)[0]; if (i && i.thumb !== first && c.indexOf(i.thumb) < 0) c.push(i.thumb); });
  if (out.length) [c[(c.length - 1) >> 1], c[c.length - 1]].forEach(function (p) { if (p && out.indexOf(p) < 0) out.push(p); });
  return out;
}

// The first view of a page with a bar stuck to its foot (the trip page, the paywall's page: V2 fixes 3 and 5, as the owner ruled)
// ends on a clean edge, with the trip card's photos taking the difference. fold: the bar's top; ink: [top, bottom] of what shows
// (each line of words, each picture; a box's visible foot as [b, b]), never cut; blocks: of what should stay whole (a row, a
// paragraph, a heading), cut only when nothing else will do (the bar then sits in a gap between its lines or in its padding); all
// below the photos, so they move with its height. The change of the photos' height (by, from lo to hi) with between min and max
// of blank above the bar (gap, from the last line, picture or box edge): whole blocks first, then the smallest change; failing
// that, the least blank; null when every change cuts ink.
function foldFit(fold, blocks, ink, lo, hi, min, max) {
  var best = null, cuts = function (d) { return function (b) { return b[0] + d < fold && b[1] + d > fold; }; };
  for (var d = Math.min(0, lo); d <= Math.max(0, hi); d++) {
    if (ink.some(cuts(d))) continue;
    var gap = fold - ink.reduce(function (m, b) { return b[1] + d <= fold ? Math.max(m, b[1] + d) : m; }, -Infinity);
    if (gap < min) continue;
    var split = blocks.some(cuts(d)) ? 1 : 0, s = gap <= max ? [0, split, Math.abs(d), 0] : [1, split, gap, Math.abs(d)];
    for (var i = 0; best && i < 3 && s[i] === best.s[i]; i++); // (compared in that order)
    if (!best || s[i] < best.s[i]) best = { by: d, gap: gap, s: s };
  }
  return best && { by: best.by, gap: best.gap };
}

// Every middle dot in a screen becomes the centred one (the font's own sits off to the left).
function dots(html) { return html.split("·").join(SEP.trim()); }

function blankState() { return { start: null, end: null, band: null, days: null, season: null, month: null, date: null, pace: null, drive: null, who: null, age: null, vibes: null, into: null, food: null, activities: null, heard: null, pick: null }; }
function oneOf(list, v) { return list.some(function (x) { return x.id === v; }); }
function someOf(list, v) { return Array.isArray(v) && v.every(function (x) { return oneOf(list, x); }); }

// The answers in the order they're asked, each with the step that asks it. (The month is optional: "Not sure which month".)
var ASKED = [["start", "start"], ["band", "band"], ["days", "days"], ["end", "finish"], ["season", "season"], ["date", "dates"], ["pace", "pace"], ["drive", "drive"], ["who", "who"], ["age", "age"], ["vibes", "vibe"], ["into", "into"], ["activities", "into"], ["food", "food"], ["heard", "heard"], ["pick", "choice"]];
// The earliest step whose answer is missing, so a reload or a typed hash can't land past it. Not sure yet asks no month or date.
function firstOpenStep(st, step) {
  for (var i = 0; i < ASKED.length; i++) {
    var at = STEPS.indexOf(ASKED[i][1]), v = st[ASKED[i][0]];
    if (step <= at) break;
    if ((v === null || v === undefined) && !(ASKED[i][0] === "date" && st.season === "unsure")) return at;
  }
  if ((STEPS[step] === "month" || STEPS[step] === "dates") && st.season === "unsure") return STEPS.indexOf("season");
  return step;
}

// Drops any saved answer that doesn't fit (including today's old quiz shape), and every answer after it.
function cleanState(saved, today) {
  var out = blankState(), s = saved;
  if (!s || typeof s !== "object") return out;
  if (!oneOf(TOWNS, s.start)) return out;
  out.start = s.start;
  var least = leastFrom(s.start);
  if (!oneOf(BANDS, s.band) || bandOf(s.band).days < least) return out;
  out.band = s.band;
  if (typeof s.days !== "number" || !(s.days >= least && s.days <= 21 && s.days % 1 === 0)) return out;
  out.days = s.days;
  // a finish the days can't reach is asked again
  if (!oneOf(TOWNS, s.end) || minDays(s.start, s.end) > s.days) return out;
  out.end = s.end;
  if (s.season !== "unsure" && !oneOf(SEASONS, s.season)) return out;
  out.season = s.season;
  // the first day (C-2): kept while it's still to come, or "unsure". Without one (a quiz from before the calendar, a bad value, one
  // that has passed) the calendar is asked again, keeping the answers after it; the trip picked goes only with a date that has passed.
  // A month gone by is cleared and the rest kept (the date decides, or the calendar is asked), except with "unsure", where nothing
  // would ask again: then it and everything after it go, as before (fix round 1).
  var m = s.month, picked = pickedDate(s, today), passed = !picked && s.season !== "unsure" && dateOk(s.date);
  if (m && s.season !== "unsure" && monthsOf(s.season, today).some(function (x) { return x.month === m.month && x.year === m.year; })) out.month = { month: m.month, year: m.year };
  else if (m && s.date === "unsure") return out;
  if (picked || (s.date === "unsure" && s.season !== "unsure")) out.date = s.date;
  if (!oneOf(PACES, s.pace)) return out;
  out.pace = s.pace;
  if (!oneOf(DRIVES, s.drive)) return out;
  out.drive = s.drive;
  if (!oneOf(WHO, s.who)) return out;
  out.who = s.who;
  if (s.age !== "skip" && !oneOf(AGES, s.age)) return out;
  out.age = s.age;
  if (!someOf(VIBES, s.vibes)) return out;
  out.vibes = s.vibes.slice();
  if (!someOf(INTO, s.into)) return out;
  out.into = s.into.slice();
  if (!someOf(ACTIVITIES, s.activities)) return out;
  out.activities = s.activities.slice();
  if (typeof s.food !== "boolean") return out;
  out.food = s.food;
  if (s.heard !== "skip" && !oneOf(HEARD, s.heard)) return out;
  out.heard = s.heard;
  if (typeof s.pick === "string" && !passed) out.pick = s.pick; // checked against the trips once they're built
  return out;
}

// The activities worth asking about: those the data has somewhere; skiing only for a June to October start.
function activitiesFor(data, startMonth) {
  var have = Object.create(null);
  Object.keys(data.places).forEach(function (k) { data.places[k].activities.forEach(function (a) { have[a] = true; }); });
  return ACTIVITIES.filter(function (a) { return have[a.id] && (a.id !== "skiing" || (startMonth >= 5 && startMonth <= 9)); });
}

// The cards on offer: every kind of place, and the activities the data has for this start month. A card whose activity
// isn't on offer keeps only its kind of place (Nature without wildlife); a card that is only an activity goes.
function cardsFor(data, startMonth) {
  var acts = activitiesFor(data, startMonth).map(function (a) { return a.id; });
  return DECK.filter(function (c) { return c.into || acts.indexOf(c.act) >= 0; }).map(function (c) {
    var of = c.into ? INTO.filter(function (x) { return x.id === c.into; })[0] : ACTIVITIES.filter(function (x) { return x.id === c.act; })[0];
    return Object.assign({}, c, { id: c.into || c.act, label: of.label, hint: of.hint, act: acts.indexOf(c.act) >= 0 ? c.act : undefined });
  });
}

// The quiz answers in buildTrips' shape (builder.js).
function answersFor(st) {
  return { start: st.start, end: st.end, days: st.days, pace: st.pace, drive: st.drive, vibes: st.vibes, into: st.into, food: st.food, activities: st.activities };
}

// What the trip screens show: "loading" until the builder's data and pack.js are in, "error" if they failed, else the trips.
function revealState(load, ans, build) {
  if (load.status === "error") return "error";
  if (load.status !== "ready") return "loading";
  return build(load.data, load.pack, ans);
}

// The photo breaks: 1 after "Where does your trip finish?" (the start town's card photo, which screens.break1 draws itself), 2
// after the vibe. Each: its title (head), the line under it (body), its button, saying the step it opens (next: always the one after
// it, quiz.js "next"), and line, the owner's words in one string (test/quiz.test.js); break 2 its photo and the photo's credit too
function breakLine(n, st) {
  if (n === 1) {
    var t = TOWNS.filter(function (x) { return x.id === st.start; })[0];
    return { line: t.name + ", " + st.days + " days. " + t.fact, head: "Your trip so far", body: t.fact, next: "Next: when you’re going" };
  }
  var vibes = st.vibes || [];
  var p = VIBE_PHOTOS.filter(function (x) { return vibes.indexOf(x.vibe) >= 0; })[0] || VIBE_PHOTOS[VIBE_PHOTOS.length - 1];
  var head = "Over 500 places on the island", body = "Picking the ones that fit you.";
  return { line: head + ". " + body, head: head, body: body, next: "Next: what you’re into", img: p.img, credit: p.credit };
}

// Back never lands on a photo break: from the screen after one it goes to the question before it. Nor on the driving
// question when the way in skipped it (longDrive; owner, 2026-11-27), nor on the calendar after Not sure yet. st: the answers so far.
function backStep(step, st) {
  var p = Math.max(0, step - 1);
  if (/^break/.test(STEPS[p])) p = p - 1;
  if (st && STEPS[p] === "drive" && longDrive(st.start, st.end, st.days)) p = p - 1;
  if (st && STEPS[p] === "dates" && st.season === "unsure") p = STEPS.indexOf("season");
  return p;
}

// The cards: a new deck opens on card 1; coming back to a finished one shows its last card again, that card's yes taken back.
function deckStart(ids, picked) {
  if (!picked) return { idx: 0, yes: [] };
  var last = ids[ids.length - 1];
  return { idx: Math.max(0, ids.length - 1), yes: picked.filter(function (id) { return id !== last && ids.indexOf(id) >= 0; }) };
}
// What the yes cards answer: their kinds of place and their activities, each in its own list's order.
function deckAnswers(cards, yes) {
  var on = cards.filter(function (c) { return yes.indexOf(c.id) >= 0; });
  var pick = function (list, key) { return list.map(function (x) { return x.id; }).filter(function (id) { return on.some(function (c) { return c[key] === id; }); }); };
  return { into: pick(INTO, "into"), activities: pick(ACTIVITIES, "act") };
}
// The yes cards behind answers already given (back to a finished deck), or null before the deck is done.
function deckYes(cards, st) {
  if (!st.into || !st.activities) return null;
  return cards.filter(function (c) { return c.into ? st.into.indexOf(c.into) >= 0 : st.activities.indexOf(c.act) >= 0; }).map(function (c) { return c.id; });
}
// One card answered: the deck on its next card, or, after the last, the answers in the state (and no trip picked: the trips change).
function deckAnswer(deck, cards, yes, st) {
  var next = { idx: deck.idx + 1, yes: yes ? deck.yes.concat([cards[deck.idx].id]) : deck.yes.slice(), key: deck.key };
  if (next.idx < cards.length) return { deck: next, st: st };
  var got = deckAnswers(cards, next.yes);
  return { deck: null, st: Object.assign({}, st, { into: got.into, activities: got.activities, pick: null }) };
}
// A key on the cards: the right arrow says yes, the left arrow no; a key held down (its repeats) or with a modifier, nothing.
function deckKey(e) {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return null;
  return e.key === "ArrowRight" ? true : e.key === "ArrowLeft" ? false : null;
}

function labelOf(list, id) { return list.filter(function (x) { return x.id === id; })[0].label; }
function and(list, word) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " " + (word || "and") + " " + list[list.length - 1]; }

// The reveal's old summary: the visitor's own answers, nothing more. Not on the page since G-2 (whyBoxes); kept because the app's
// copy of this file is tested with it (lib/__tests__/quizTrips.test.ts), until the app takes G-2 too.
function summaryLine(option, st) {
  var parts = [labelOf(PACES, st.pace).toLowerCase(), "up to " + st.drive / 60 + " hours of driving a day"];
  if (st.vibes.length) parts.push(and(st.vibes.map(function (v) { return labelOf(VIBES, v).toLowerCase(); })));
  parts.push(st.food ? "food tips" : "no food tips");
  st.activities.forEach(function (a) { parts.push(labelOf(ACTIVITIES, a).toLowerCase()); });
  return (option.kind === "built" ? "Built for you: " : "Hand-checked trip: ") + parts.join(", ") + ".";
}

// "Try again" after a failed load: back to idle, so the next render loads again. Anything else stays as it is.
function retryLoad(load) { return load.status === "error" ? { status: "idle" } : load; }
// What the trip screens show while the builder's data loads, or when it failed.
function waitScreen(state) {
  return state === "error" ? '<h1 tabindex="-1">Something went wrong</h1><p>The trips would not load. <button type="button" class="q-link" data-act="reload">Try again</button>, or <a href="/#trips">see the suggested trips</a>.</p>'
    : '<p class="q-kicker">One moment</p><h1 tabindex="-1">Picking the places that fit you…</h1>';
}

// The extra Google Analytics params on quiz_reveal and trip_saved: fixed ids and numbers only, nothing typed.
function measureParams(option, st) {
  return { kind: option.kind, days: option.days.length, start: option.start, end: option.end, pace: st.pace, drive: st.drive };
}

// The line on a drive day over the visitor's limit.
function driveLine(minutes, limit) {
  var h = Math.floor(minutes / 60), m = minutes % 60;
  return "About " + h + " h" + (m ? " " + String(m).padStart(2, "0") : "") + " of driving. Over your " + limit / 60 + " h limit.";
}

// What a trip aims for with the driving answer (owner, 2026-12-02: "the trips attempt to keep driving lower or mid tier depending
// on their choices"): an aim, not a cap (the route search only costs a day's minutes over the answer, builder.js step), and no
// hours, so nothing to set against a day's own figure
var DRIVE_AIM = { 120: "so drives are kept short where possible.", 240: "so drives are kept to a medium length where possible.", 360: "so longer drives are fine." };
var DRIVE_SAID = { 120: "A little driving", 240: "Some driving", 360: "Happy to drive" };
// What the pace does to every trip, built or hand-checked (builder.js personalise): Easy takes a busy day's longest walk out
// (more than three stops, two walks or more: the longest that isn't featured, never its only walk; the quiz's own words); no other pace
// takes a walk out (so Some walking's days keep theirs); Lots of walking gives a day with no walk of two hours or more one, from its towns, when one fits.
var PACE_WHY = { easy: "so a busy day skips its longest walk.", some: "so your days keep their walks.", hikes: "so any day without a long walk gets one where it fits." };

// "Why this trip?" (G-2, owner 2026-12-02; reasons, round 3): up to four rows, { label, said, line }: their answer (said), then
// what the trip does with it, each true of the trip t as built (its final days) for the answers st; look(id) is a place. label
// names the row's subject (its picture). A row that can't be proved is left out. Nothing from who's travelling, their age or
// how they heard. (It replaces the trip page's long sentence, summaryLine, which the app's copy is still tested with.)
// - Pace: their answer and what it does (PACE_WHY).
// - Driving: what the trip aims for with their answer (DRIVE_AIM), when they were asked (not when longDrive skipped the question)
//   and a day has driving (driveMinutes). Fix round 1: no hours, as a day's row and its warning count differently; built trips
//   only, as a hand-checked trip's route is the owner's and isn't planned with the answer.
// - Interests: what they said yes to on the cards (kinds of place, activities) that a place in the trip is, in the cards' order,
//   never one the page says there's nothing for (missing); three, then "and N more". A match counts first wherever the builder
//   picks a place (builder.js ranked, fitScore).
// - Food: tips wanted and the trip has a place to eat, or not wanted and it has none. "Yes" keeps every day plan's places to eat
//   (builder.js personalise: never taken out as a repeat; "No" takes out every place that is only food).
function whyBoxes(t, st, look) {
  var places = [], boxes = [{ label: "Pace", said: labelOf(PACES, st.pace), line: PACE_WHY[st.pace] }];
  t.days.forEach(function (d) { d.items.forEach(function (it) { places.push(look(it.siteId)); }); });
  var has = function (key, id) { return places.some(function (p) { return p[key].indexOf(id) >= 0; }); };
  var drives = t.days.some(function (d) { return d.driveMinutes > 0; });
  if (t.kind === "built" && drives && !longDrive(st.start, st.end, st.days)) boxes.push({ label: "Driving", said: DRIVE_SAID[st.drive], line: DRIVE_AIM[st.drive] });
  var picked = [];
  DECK.forEach(function (c) {
    if (c.into && st.into.indexOf(c.into) >= 0 && has("category", c.into)) picked.push(labelOf(INTO, c.into));
    if (c.act && st.activities.indexOf(c.act) >= 0 && t.missing.indexOf(c.act) < 0 && has("activities", c.act)) picked.push(labelOf(ACTIVITIES, c.act));
  });
  if (picked.length) boxes.push({ label: "Interests", said: picked.length > 3 ? picked.slice(0, 3).join(", ") + " and " + (picked.length - 3) + " more" : and(picked), line: "so we pick places like these first." });
  var eats = has("category", "Food");
  if (st.food === eats) boxes.push(eats ? { label: "Food", said: "Food tips", line: "so each day keeps its places to eat." } : { label: "Food", said: "No food tips", line: "so places to eat are left out." });
  return boxes;
}

// The price dialog's "What's included" (the app's paywall list, owner 2026-12-02): the custom trip only when a built trip is
// sold, the rest only when Premium comes with it. offer: the unlock's ({ offer: "premium" }, or "trip" with bundle when
// Premium is in it); n: the hand-checked trips, counted from the trip list (no line says it since the copy pass, 2026-12-07).
var INCLUDED = [
  { trip: true, name: "Your custom trip", line: "Built from your answers, saved to Trips and yours to change." },
  { name: "Every place in the guide", line: "The full write-up, opening hours and reviews for every place, not just Christchurch." },
  { name: "Every suggested trip", line: "All our hand-checked trips, from a day in one town to three weeks around the island." },
  { name: "Plan your own trips", line: "Start from scratch or from a suggested trip and add any place." },
  { name: "Change anything", line: "Reorder a day, move stops between days or change how many days." },
  { name: "Every place on the map", line: "See what’s near you wherever you are." },
];
function includedFor(offer, n) {
  var premium = offer.offer === "premium" || offer.bundle === true;
  return INCLUDED.filter(function (x) { return x.trip ? offer.offer === "trip" : premium; })
    .map(function (x) { return { name: x.name, line: x.line.replace("{N}", n) }; });
}

// The app is for iPhone and iPad only (F-1): is this an Android phone or tablet? From what the browser says it is (and Chromium's
// hints), with no request. One that says nothing, or hides what it is, isn't Android. An iPad that says it's a Mac says Macintosh,
// so it isn't either. Chrome's "desktop site", the default on large Android tablets, says Linux, hints and all: a touch screen on
// Linux that isn't a Chromebook counts too (a Linux touch laptop is told as well, which is only a warning; fix round 1).
function onAndroid(nav) {
  try {
    var ua = nav && typeof nav.userAgent === "string" ? nav.userAgent : "", hints = nav && nav.userAgentData;
    return /Android/i.test(ua) || (!!hints && hints.platform === "Android") || (/Linux/.test(ua) && !/CrOS/.test(ua) && nav.maxTouchPoints > 1);
  } catch (e) { return false; }
}

function stepFromHash(hash) {
  var n = parseInt(String(hash).replace("#", ""), 10);
  return n >= 0 && n < STEPS.length ? n : 0;
}

if (typeof module !== "undefined") {
  module.exports = { STEPS: STEPS, TOWNS: TOWNS, BANDS: BANDS, MIN_DAYS: MIN_DAYS, minDays: minDays, leastFrom: leastFrom, endsFor: endsFor, finishCards: finishCards, PACES: PACES, WHO: WHO, AGES: AGES, HEARD: HEARD, LONG_DRIVES: LONG_DRIVES, longDrive: longDrive, backStep: backStep, deckStart: deckStart, cardsFor: cardsFor, deckAnswers: deckAnswers, deckYes: deckYes, deckAnswer: deckAnswer, deckKey: deckKey, ACTIVITIES: ACTIVITIES, monthsOf: monthsOf, startDateFor: startDateFor, seasonOf: seasonOf, seasonLine: seasonLine, stepFromHash: stepFromHash, tripPhotos: tripPhotos, heroPhotos: heroPhotos, foldFit: foldFit, stopPhoto: stopPhoto, SEP: SEP, dots: dots, firstOpenStep: firstOpenStep, cleanState: cleanState, activitiesFor: activitiesFor, answersFor: answersFor, revealState: revealState, breakLine: breakLine, measureParams: measureParams, driveLine: driveLine, whyBoxes: whyBoxes, summaryLine: summaryLine, retryLoad: retryLoad, waitScreen: waitScreen, includedFor: includedFor, onAndroid: onAndroid, isoDay: isoDay, plusDays: plusDays, dateOk: dateOk, firstPick: firstPick, pickedDate: pickedDate, whenOf: whenOf, monthAdd: monthAdd, monthName: monthName, dayName: dayName, calOpens: calOpens, monthGrid: monthGrid, tripRange: tripRange, dayIn: dayIn, calMonths: calMonths, viewFor: viewFor };
}

// Added by the copy script: lists the site's export line leaves out.
if (typeof module !== "undefined") Object.assign(module.exports, { VIBES: VIBES, INTO: INTO, DRIVES: DRIVES, SEASONS: SEASONS, MONTH_NAMES: MONTH_NAMES });
