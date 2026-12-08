# Photo sources

Where every photo in the app came from, and the licence it was downloaded under. Apple asks that an app has the rights to everything in it (App Store guideline 5.2.1), and both image libraries below say the terms that apply are the ones shown on the day of download, so the record is kept from that day.

One row per photo in use. Delete a row when its photo comes out of the app, and delete the downloaded file too: Great South's terms (6.4) don't allow keeping a collection for later.

## How a photo goes in

1. Download it from the library when you attach it, not ahead of time. Fill in the download form with the real use: *photos for place pages in South Island Guide, a free iPhone travel guide to South Island destinations, and in its App Store screenshots.*
2. Save the licence as shown beside the photo (a screenshot is fine) next to the file.
3. Resize it with `node scripts/resize-images.js` and attach it in the admin panel: `full/<name>.webp` as the photo, `thumb/<name>.webp` as the thumbnail.
4. Type the credit, worded as the licence gives it, into **Photo credit** on the same place. The app shows it over the place page's photo and on Account → Photo credits.
5. Add a row below.

A town photo is bundled with the app (`lib/areaPhotos.ts`); its credit goes in `AREA_PHOTO_CREDITS` there, by area id.

Re-uploading a place file with `scripts/upload-places.js` replaces the whole place but keeps the photo and credit added in the admin panel (`imageUrl`, `imageThumbnailUrl`, `imageCredit`), unless the file sets its own.

## The libraries

| Library | Licence used | Allows | Must | Not allowed |
|---|---|---|---|---|
| Tourism New Zealand (Brandkit) | Paid Activity License | Paid and unpaid media, worldwide | Promote New Zealand as a visitor destination; credit the photographer where the photo's page names one | Other licence types in the same library (unpaid only, editorial, trade); Tourism NZ's logos and trade marks; a paid app without asking first |
| Great South, Southland (Brandkit) | Worldwide Public Use - All Uses | Commercial or non-commercial use, worldwide | Promote the Southland region (Invercargill, Bluff, Riverton, Tuatapere, Gore, Fiordland, Stewart Island, the Southland side of the Catlins); credit the photographer | Otago places, such as Nugget Point, Purakaunui Falls and Owaka; bulk downloads; changes beyond what the licence allows (ask before relying on resizing and cropping) |
| Destination Queenstown (Brandkit, [images.queenstownnz.co.nz](https://images.queenstownnz.co.nz/terms)) | Terms of Use, read 2026-10-31 | Non-paid use, worldwide, in the publication named on the download form | Promote Queenstown as a visitor destination; credit QueenstownNZ.co.nz, or the person or business in the photo's Credit field (Skyline, Onsen Hot Pools…); destroy copies within 14 days of no longer needing them | Paid advertising without written permission; editing without DQ's written consent (the 3:2 crop counts: ask them); DQ can end the licence on 20 days' notice |
| Lake Wānaka Tourism (Brandkit, images.wanaka.co.nz) | Worldwide Licence, read on three photos 2026-10-31 | Unpaid digital and print media, worldwide, no expiry | Promote Wānaka as a visitor destination; credit Lake Wānaka Tourism (and the photographer where the Credit field names one); link to Wanaka.co.nz where possible | Paid media |
| Wikimedia Commons | Per file, as its page shows: CC0, public domain, CC BY or CC BY-SA (any version) | Commercial use, worldwide; resizing and cropping | Credit the author and licence as the file page words them, and say it was changed ("Schwede66, CC BY-SA 4.0, resized"); a changed CC BY-SA photo stays under CC BY-SA | Files marked NC (non-commercial), ND (no changes), GFDL only, or with no licence; suggesting the author backs the app; using a recognisable person or a logo in it as if the licence covered them |
| Department of Conservation (doc.govt.nz) | CC BY 4.0, for images whose caption credits DOC ("Image: Sarah Haughey \| DOC") | Commercial use, worldwide; resizing and cropping | Credit the photographer where named plus the Department of Conservation, the licence, and the change ("Sarah Haughey, Department of Conservation, CC BY 4.0, resized") | Images captioned © or "Creative Commons" (some DOC pages carry CC BY-NC photos); DOC's logos; suggesting DOC backs the app |

| Pexels | Pexels License | Commercial use, worldwide; changes; no credit needed | Nothing beyond the licence | Selling a photo unchanged; suggesting a person or brand in it backs the app |

Tourism NZ or Great South can ask for a photo to stop being used; a Creative Commons licence can't be withdrawn.

Unpaid-media-only licences (Tourism NZ's WorldWide Licence, ChristchurchNZ's Restricted Licence) are kept while the app is free (owner, 2026-10-29). Before the app charges for anything, find each photo under one and replace it or get the library's written OK.

The type defaults bundled in `assets/images/types` (camping, carcamp, dorm, coffee, bakery, pizza, burger, fish-and-chips, beer, steak, ice-cream; which places use them is in `lib/placeImageTypes.ts`) are all from Pexels. A place photo comes out in the admin panel, with no app update; a town photo needs an update.

Five were replaced on 2026-10-31 with wider landscape shots, since their portrait originals cut to 3:2 come out as close-ups; camping was recut the same day inside its film-scan frame. The new originals are saved beside the old ones as `<type>-pexels-<id>.jpg`: beer [12360540](https://www.pexels.com/photo/beer-taps-on-the-table-12360540/), coffee [5864553](https://www.pexels.com/photo/view-of-a-cafe-counter-5864553/), steak [7474378](https://www.pexels.com/photo/steak-on-table-near-wineglass-7474378/), carcamp [30131065](https://www.pexels.com/photo/camper-van-with-scenic-mountain-view-30131065/), dorm [5137980](https://www.pexels.com/photo/a-room-in-a-hostel-5137980/).

## Photos

Filled in 2026-10-29 from the photo folders in `C:\Users\User\Pictures\southisland` (paths below are relative to it); "not recorded" means no source was written down when the photo was saved. Christchurch's photos, uploaded earlier in the admin panel, came from ChristchurchNZ's Brandkit (owner, 2026-10-31); they still need their rows and credits, since its Restricted licence must show the listed credit.

| Place (or town) | File | Library | Licence | Credit | Released / downloaded | Licence copy | Written OKs |
|---|---|---|---|---|---|---|---|
| Abel Tasman AquaTaxi and Coast Track Day Walk | `abeltasman/resized/full/aquataxi.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard with Attribution | Abel Tasman Aqua Taxi | Oct 2026 | `abeltasman/credits.txt` | |
| Anchorage Campsite | `abeltasman/resized/full/anchorage.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard with Attribution | Tamzin Henderson | Oct 2026 | `abeltasman/credits.txt` | |
| Kaiteriteri Beach | `abeltasman/resized/full/kaiteriteri.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | none needed | Oct 2026 | `abeltasman/credits.txt` | |
| Marahau Sea Kayaks | `abeltasman/resized/full/kayaks.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | none needed | Oct 2026 | `abeltasman/credits.txt` | |
| Motueka Saltwater Baths | `abeltasman/resized/full/motuekasaltwaterbaths.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | none needed | Oct 2026 | `abeltasman/credits.txt` | |
| Motueka Sunday Market | `abeltasman/resized/full/market.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard with Attribution | NelsonTasman.nz | Oct 2026 | `abeltasman/credits.txt` | |
| Port Motueka Beach Reserve Freedom Camping | `abeltasman/resized/full/portmotueka.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard with Attribution | abeltasman.com | Oct 2026 | `abeltasman/credits.txt` | |
| Split Apple Rock | `abeltasman/resized/full/splitapplerock.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | none needed | Oct 2026 | `abeltasman/credits.txt` | |
| Te Puna Wai o Riuwaka / Riuwaka Resurgence | `abeltasman/resized/full/riuwaka.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard with Attribution | NelsonTasman.nz & @barekiwi | Oct 2026 | `abeltasman/credits.txt` | |
| TOAD Hall | `abeltasman/resized/full/toadhall.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | none needed | Oct 2026 | `abeltasman/credits.txt` | |
| Arthur's Pass National Park Visitor Centre | `arthurspass/paid-1.7/resized/full/arthurs-pass-national-park-visitor-centre.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | 2026-12-07 | `arthurspass/credits.txt` (owner's pick, 1.7) | |
| Pōhatu Penguins | `bankspeninsula/paid-1.7/resized/full/pohatu-penguins.webp` | Department of Conservation | CC BY 4.0 | Danica Stent, Department of Conservation, CC BY 4.0, resized | 2026-12-07 | `bankspeninsula/credits.txt` (owner's pick, 1.7) | |
| Antigua Boatsheds | `christchurch/paid-1.7-r2/resized/full/antigua-boatsheds-kayak-canoe-hire.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Avon River Walk | `christchurch/paid-1.7-r2/resized/full/avon-river-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Godley Head Campsite | `christchurch/paid-1.7-r2/resized/full/awaroa-godley-head-campsite.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Godley Head Loop | `christchurch/paid-1.7-r2/resized/full/awaroa-godley-head-loop.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Bridle Path | `christchurch/paid-1.7-r2/resized/full/bridle-path.webp` | Wikimedia Commons | CC BY-SA 3.0 | Schwede66, CC BY-SA 3.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| C1 Espresso | `christchurch/paid-1.7-r2/resized/full/c1-espresso.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Adventure Park | `christchurch/paid-1.7-r2/resized/full/christchurch-adventure-park.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Art Gallery | `christchurch/paid-1.7-r2/resized/full/christchurch-art-gallery.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Botanic Gardens | `christchurch/paid-1.7-r2/resized/full/christchurch-botanic-gardens.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Farmers Market | `christchurch/paid-1.7-r2/resized/full/christchurch-farmers-market.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Gondola | `christchurch/paid-1.7-r2/resized/full/christchurch-gondola.webp` | Wikimedia Commons | CC BY-SA 4.0 | Maksym Kozlenko, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Christchurch Tram | `christchurch/paid-1.7-r2/resized/full/christchurch-tram.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Corsair Bay | `christchurch/paid-1.7-r2/resized/full/corsair-bay.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Riverside Markets | `christchurch/paid-1.7-r2/resized/full/DXWpQTSPRQQKPt7SIcVi.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Hagley Park Loop | `christchurch/paid-1.7-r2/resized/full/hagley-park-loop.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| International Antarctic Centre | `christchurch/paid-1.7-r2/resized/full/international-antarctic-centre.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Jailhouse Accommodation | `christchurch/paid-1.7-r2/resized/full/jailhouse-accommodation.webp` | Wikimedia Commons | CC BY-SA 3.0 | Maksym Kozlenko, CC BY-SA 3.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Lyttelton Farmers Market | `christchurch/paid-1.7-r2/resized/full/lyttelton-farmers-market.webp` | Wikimedia Commons | CC BY-SA 2.0 | Dan Randow, CC BY-SA 2.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| New Brighton Surf | `christchurch/paid-1.7-r2/resized/full/new-brighton-surf.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Orana Wildlife Park | `christchurch/paid-1.7-r2/resized/full/orana-wildlife-park.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Punting on the Avon | `christchurch/paid-1.7-r2/resized/full/punting-on-the-avon.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Rāpaki Track | `christchurch/paid-1.7-r2/resized/full/rapaki-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Riccarton House and Bush | `christchurch/paid-1.7-r2/resized/full/riccarton-house-and-bush.webp` | Wikimedia Commons | CC BY-SA 3.0 | Iain Fergusson, CC BY-SA 3.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Sign of the Kiwi | `christchurch/paid-1.7-r2/resized/full/sign-of-the-kiwi.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Sumner Beach and Cave Rock | `christchurch/paid-1.7-r2/resized/full/sumner-beach-and-cave-rock.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Taylors Mistake Beach | `christchurch/paid-1.7-r2/resized/full/taylors-mistake-beach.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Taylors Mistake Track | `christchurch/paid-1.7-r2/resized/full/taylors-mistake-track.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| The Arts Centre | `christchurch/paid-1.7-r2/resized/full/the-arts-centre.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Transitional Cardboard Cathedral | `christchurch/paid-1.7-r2/resized/full/transitional-cardboard-cathedral.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| TranzAlpine Train | `christchurch/paid-1.7-r2/resized/full/tranzalpine-train.webp` | Wikimedia Commons | CC BY 4.0 | Kabelleger, CC BY 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Waka on Avon | `christchurch/paid-1.7-r2/resized/full/waka-on-avon.webp` | Wikimedia Commons | CC BY-SA 4.0 | Tepaechristchurch, CC BY-SA 4.0, resized | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Willowbank Wildlife Reserve | `christchurch/paid-1.7-r2/resized/full/willowbank-wildlife-reserve.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `christchurch/credits.txt` (owner's pick, 1.7 round 2) | |
| Diamond Harbour Ferry and Coastal Walk | `christchurch/paid-1.7/resized/full/diamond-harbour-ferry.webp` | Wikimedia Commons | CC BY-SA 4.0 | David Palmer, CC BY-SA 4.0, resized | 2026-12-07 | `christchurch/credits.txt` (owner's pick, 1.7) | |
| Harry Ell Walkway | `christchurch/paid-1.7/resized/full/harry-ell-walkway-victoria-park.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-07 | `christchurch/credits.txt` (owner's pick, 1.7) | |
| New Brighton Beach and Pier | `christchurch/paid-1.7/resized/full/new-brighton-beach-and-pier.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-07 | `christchurch/credits.txt` (owner's pick, 1.7) | |
| Hydro Surf School | `dunedin/paid-1.7/resized/full/esplanade-surf-school.webp` | Wikimedia Commons | CC BY 2.5 | Mr Bungle, CC BY 2.5, resized | 2026-12-07 | `dunedin/credits.txt` (owner's pick, 1.7) | |
| Pineapple Track | `dunedin/paid-1.7/resized/full/pineapple-track.webp` | Wikimedia Commons | CC BY 4.0 | John Barkla, CC BY 4.0, resized | 2026-12-07 | `dunedin/credits.txt` (owner's pick, 1.7) | |
| Hanmer Springs Jet Boating, Waiau Ferry Bridge | `hanmersprings/paid-1.7/resized/full/hanmer-springs-jet-boating-waiau-ferry-bridge.webp` | Wikimedia Commons | CC BY 3.0 | duncangalbraith, CC BY 3.0, resized | 2026-12-07 | `hanmersprings/credits.txt` (owner's pick, 1.7) | |
| Lake Tennyson | `hanmersprings/paid-1.7/resized/full/lake-tennyson.webp` | Department of Conservation | CC BY 4.0 | Bev Bacon, Department of Conservation, CC BY 4.0, resized | 2026-12-07 | `hanmersprings/credits.txt` (owner's pick, 1.7) | |
| Kaikōura Peninsula Walkway and Seal Colony | `kaikoura/paid-1.7/resized/full/kaikoura-peninsula-walkway.webp` | Wikimedia Commons | CC BY 2.0 | Carlos Pacheco, CC BY 2.0, resized | 2026-12-07 | `kaikoura/credits.txt` (owner's pick, 1.7) | |
| Ōhau Point Seal Colony | `kaikoura/paid-1.7/resized/full/ohau-point-seal-colony.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `kaikoura/credits.txt` (owner's pick, 1.7) | |
| Humboldt Falls Track, Hollyford Road | `milfordsound/paid-1.7/resized/full/humboldt-falls-hollyford-road.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-07 | `milfordsound/credits.txt` (owner's pick, 1.7) | |
| Glacier Explorers | `mtcook/resized/full/glacier-explorers.webp` | Wikimedia Commons | CC BY 2.0 | David Briody, CC BY 2.0, resized | Oct 2026 | `mtcook/credits.txt` | |
| Hooker Valley Track | `mtcook/resized/full/hooker-valley-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Bonito Coquito, CC BY-SA 4.0, resized | Oct 2026 | `mtcook/credits.txt` | |
| Kea Point Track | `mtcook/resized/full/kea-point-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | Oct 2026 | `mtcook/credits.txt` | |
| Sealy Tarns Track | `mtcook/resized/full/sealy-tarns-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `mtcook/credits.txt` | |
| Tasman Glacier View and Blue Lakes | `mtcook/paid-1.7/resized/full/tasman-glacier-view-blue-lakes.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | 2026-12-07 | `mtcook/credits.txt` (owner's pick, 1.7) | |
| Arrowtown Chinese Settlement | `arrowtown/paid-1.7/resized/full/arrowtown-chinese-settlement.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `arrowtown/credits.txt` (owner's pick, 1.7) | |
| Crown Range Summit Lookout | `arrowtown/resized/full/crown-range-summit-lookout.webp` | Wikimedia Commons | CC BY-SA 2.0 | BriYYZ, CC BY-SA 2.0, resized | Oct 2026 | `arrowtown/credits.txt` | |
| Lakes District Museum and Gold Panning | `arrowtown/paid-1.7/resized/full/lakes-district-museum-and-gold-panning.webp` | Wikimedia Commons | CC BY 2.0 | Tony Hisgett from Birmingham, UK, CC BY 2.0, resized | 2026-12-07 | `arrowtown/credits.txt` (owner's pick, 1.7) | |
| Arthur's Pass Walking Track and Bridal Veil | `arthurspass/resized/full/arthurs-pass-walking-track-bridal-veil.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban (Podzemnik), CC BY-SA 4.0, resized | Oct 2026 | `arthurspass/credits.txt` | |
| Cave Stream Scenic Reserve | `arthurspass/resized/full/cave-stream-scenic-reserve.webp` | Wikimedia Commons | CC BY-SA 4.0 | Thomas Booker (CoderThomasB), CC BY-SA 4.0, resized | Oct 2026 | `arthurspass/credits.txt` | |
| Devils Punchbowl Falls | `arthurspass/resized/full/devils-punchbowl-falls.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban (Podzemnik), CC BY-SA 4.0, resized | Oct 2026 | `arthurspass/credits.txt` | |
| Kura Tāwhiti Castle Hill | `arthurspass/resized/full/castle-hill.webp` | Selwyn (Brandkit) | Selwyn, Attribution Required | Lilia Alexander | Oct 2026 | `arthurspass/credits.txt` | |
| Lake Pearson (Moana Rua) | `arthurspass/paid-1.7/resized/full/lake-pearson-moana-rua.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-07 | `arthurspass/credits.txt` (owner's pick, 1.7) | |
| Otira Viaduct Lookout | `arthurspass/paid-1.7-r2/resized/full/otira-viaduct-lookout.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | 2026-12-08 | `arthurspass/credits.txt` (owner's pick, 1.7 round 2) | |
| Springfield Doughnut | `arthurspass/paid-1.7/resized/full/springfield-doughnut.webp` | Wikimedia Commons | CC BY 3.0 | Mattinbgn, CC BY 3.0, resized | 2026-12-07 | `arthurspass/credits.txt` (owner's pick, 1.7) | |
| Akaroa Harbour Lookout | `bankspeninsula/paid-1.7/resized/full/akaroa-harbour-lookout.webp` | Wikimedia Commons | CC BY-SA 2.0 | Gregor Ronald, CC BY-SA 2.0, resized | 2026-12-07 | `bankspeninsula/credits.txt` (owner's pick, 1.7) | |
| Akaroa Harbour Nature Cruise | `bankspeninsula/resized/full/akaroa-harbour-nature-cruise.webp` | ChristchurchNZ (Brandkit) | ChristchurchNZ Standard (no credit listed) | none needed | Oct 2026 | `bankspeninsula/credits.txt` | |
| Akaroa Lighthouse and Garden of Tāne | `bankspeninsula/resized/full/akaroa-lighthouse-and-garden-of-tane.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `bankspeninsula/credits.txt` | |
| Akaroa Museum | `bankspeninsula/resized/full/akaroa-museum.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | Oct 2026 | `bankspeninsula/credits.txt` | |
| Hinewai Reserve | `bankspeninsula/resized/full/hinewai-reserve.webp` | Wikimedia Commons | CC BY-SA 4.0 | Angulidayaaluta, CC BY-SA 4.0, resized | Oct 2026 | `bankspeninsula/credits.txt` | |
| Le Bons Bay | `bankspeninsula/resized/full/le-bons-bay.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | Oct 2026 | `bankspeninsula/credits.txt` | |
| Little River Rail Trail and Village | `bankspeninsula/resized/full/little-river-rail-trail.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `bankspeninsula/credits.txt` | |
| Okains Bay Māori and Colonial Museum | `bankspeninsula/resized/full/okains-bay-maori-and-colonial-museum.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | Oct 2026 | `bankspeninsula/credits.txt` | |
| Monkey Bay Walk, Rārangi | `blenheim/resized/full/monkey-bay-walk-rarangi.webp` | Department of Conservation | CC BY 4.0 | Sarah Haughey, Department of Conservation, CC BY 4.0, resized | Oct 2026 | `blenheim/credits.txt` | |
| Omaka Aviation Heritage Centre | `blenheim/resized/full/omaka-aviation-heritage-centre.webp` | Marlborough (Brandkit) | Royalty Free with Credit | MarlboroughNZ | Oct 2026 | `blenheim/credits.txt` | |
| Pukatea / Whites Bay | `blenheim/resized/full/pukatea-whites-bay.webp` | Department of Conservation | CC BY 4.0 | Department of Conservation, CC BY 4.0, resized | Oct 2026 | `blenheim/credits.txt` | |
| Taylor Dam Reserve Freedom Camping | `blenheim/resized/full/taylor-dam-reserve-freedom-camping.webp` | Marlborough (Brandkit) | Royalty free | none needed | Oct 2026 | `blenheim/credits.txt` | |
| Wine Tours by Bike | `blenheim/resized/full/wine-tours-by-bike.webp` | Marlborough (Brandkit) | Royalty Free with Credit | Only Marlborough | Oct 2026 | `blenheim/credits.txt` | |
| Cathedral Caves | `catlins/resized/full/cathedral-caves.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Catlins Cafe | `catlins/resized/full/catlins-cafe-owaka.webp` | Great South (Brandkit) | Worldwide Public Use | Pink Penguin Studio | Oct 2026 | `catlins/credits.txt` | |
| Curio Bay Petrified Forest | `catlins/resized/full/curio-bay-petrified-forest.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Florence Hill Lookout | `catlins/resized/full/florence-hill-lookout.webp` | Great South (Brandkit) | Worldwide Public Use | Chris McLennan | Oct 2026 | `catlins/credits.txt` | |
| McLean Falls | `catlins/resized/full/mclean-falls.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Nugget Point Lighthouse | `catlins/resized/full/nugget-point-lighthouse.webp` | Great South (Brandkit) | Worldwide Public Use | Liz Carlson | Oct 2026 | `catlins/credits.txt` | |
| Peake's Kitchen, Papatowai | `catlins/resized/full/peakes-kitchen-papatowai.webp` | Great South (Brandkit) | Worldwide Public Use | Peake's Kitchen | Oct 2026 | `catlins/credits.txt` | |
| Porpoise Bay | `catlins/resized/full/porpoise-bay.webp` | Great South (Brandkit) | Worldwide Public Use | Jeremy Pierce | Oct 2026 | `catlins/credits.txt` | |
| Purakaunui Falls | `catlins/resized/full/purakaunui-falls.webp` | Great South (Brandkit) | Worldwide Public Use | Liz Carlson | Oct 2026 | `catlins/credits.txt` | |
| Slope Point Walk | `catlins/resized/full/slope-point-walk.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Surat Bay Beach Walk | `catlins/paid-1.7/resized/full/surat-bay-beach-walk.webp` | Department of Conservation | CC BY 4.0 | Charlie Barnett, Department of Conservation, CC BY 4.0, resized | 2026-12-07 | `catlins/credits.txt` (owner's pick, 1.7) | |
| Temple of Tinkering | `catlins/resized/full/the-lost-gypsy-gallery.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Waipapa Point Lighthouse | `catlins/resized/full/waipapa-point-lighthouse.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `catlins/credits.txt` | |
| Bannockburn Sluicings | `centralotago/paid-1.7/resized/full/bannockburn-sluicings.webp` | Wikimedia Commons | CC BY-SA 4.0 | Cbabs, CC BY-SA 4.0, resized | 2026-12-07 | `centralotago/credits.txt` (owner's pick, 1.7) | |
| Clyde Dam Lookout and Historic Clyde | `centralotago/resized/full/clyde-dam-lookout-historic-clyde.webp` | Central Otago (Brandkit) | Default Licence (paid or unpaid media, must benefit Tourism Central Otago) | Geoff Marks | Oct 2026 | `centralotago/credits.txt` | |
| Cromwell Heritage Precinct | `centralotago/paid-1.7/resized/full/cromwell-heritage-precinct.webp` | Wikimedia Commons | CC BY-SA 4.0 | Ulrich Lange, Bochum, Germany, CC BY-SA 4.0, resized | 2026-12-07 | `centralotago/credits.txt` (owner's pick, 1.7) | |
| Goldfields Mining Centre | `centralotago/resized/full/goldfields-mining-centre.webp` | Wikimedia Commons | CC BY-SA 3.0 | Andre Richard Chalmers, CC BY-SA 3.0, resized | Oct 2026 | `centralotago/credits.txt` | |
| Lake Dunstan Trail with CHP Bike Rentals | `centralotago/paid-1.7/resized/full/lake-dunstan-trail-chp-bike-rentals.webp` | Wikimedia Commons | CC BY-SA 4.0 | TheKiwiAbroad, CC BY-SA 4.0, resized | 2026-12-07 | `centralotago/credits.txt` (owner's pick, 1.7) | |
| Ophir Post Office and Daniel O'Connell Bridge | `centralotago/resized/full/ophir-post-office-bridge.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | Oct 2026 | `centralotago/credits.txt` | |
| Otago Central Rail Trail Day Ride | `centralotago/paid-1.7/resized/full/otago-central-rail-trail-day-ride.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-07 | `centralotago/credits.txt` (owner's pick, 1.7) | |
| Shaky Bridge and Alexandra Clock on the Hill | `centralotago/resized/full/shaky-bridge-alexandra-clock.webp` | Central Otago (Brandkit) | Default Licence (paid or unpaid media, must benefit Tourism Central Otago) | Andrea Lauder | Oct 2026 | `centralotago/credits.txt` | |
| St Bathans Blue Lake | `centralotago/resized/full/st-bathans-blue-lake.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `centralotago/credits.txt` | |
| Allans Beach | `dunedin/resized/full/allans-beach.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Baldwin Street | `dunedin/resized/full/baldwin-street.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Dunedin Botanic Garden | `dunedin/resized/full/dunedin-botanic-garden.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Dunedin Public Art Gallery | `dunedin/resized/full/dunedin-public-art-gallery.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Dunedin Railway Station | `dunedin/resized/full/dunedin-railway-station.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Emerson's Brewery | `dunedin/resized/full/emersons-brewery.webp` | Dunedin NZ (Brandkit) | Royalty Free | Dunedin NZ | Oct 2026 | `dunedin/credits.txt` | |
| Lan Yuan, Dunedin Chinese Garden | `dunedin/resized/full/dunedin-chinese-garden.webp` | Dunedin NZ (Brandkit) | Royalty Free | Roady | Oct 2026 | `dunedin/credits.txt` | |
| Larnach Castle | `dunedin/resized/full/larnach-castle.webp` | Wikimedia Commons | CC BY-SA 2.0 | Christoph Strässler, CC BY-SA 2.0, resized | Oct 2026 | `dunedin/credits.txt` | |
| Olveston Historic Home | `dunedin/resized/full/olveston-historic-home.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Orokonui Ecosanctuary | `dunedin/resized/full/orokonui-ecosanctuary.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Otago Farmers Market | `dunedin/resized/full/otago-farmers-market.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Ross Creek Reservoir | `dunedin/resized/full/ross-creek-reservoir.webp` | Wikimedia Commons | CC BY-SA 3.0 | Benchill, CC BY-SA 3.0, resized | Oct 2026 | `dunedin/credits.txt` | |
| Royal Albatross Centre | `dunedin/resized/full/royal-albatross-centre.webp` | Dunedin NZ (Brandkit) | Royalty Free | Dunedin NZ | Oct 2026 | `dunedin/credits.txt` | |
| Sandfly Bay Track | `dunedin/resized/full/sandfly-bay-track.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Signal Hill Lookout | `dunedin/resized/full/signal-hill-lookout.webp` | Wikimedia Commons | CC BY-SA 3.0 | Schwede66, CC BY-SA 3.0, resized | Oct 2026 | `dunedin/credits.txt` | |
| St Clair Beach | `dunedin/resized/full/st-clair-beach.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| St Clair Hot Salt Water Pool | `dunedin/resized/full/st-clair-hot-salt-water-pool.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Starfish Cafe & Bar | `dunedin/resized/full/starfish-cafe-st-clair.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Sutton Salt Lake | `dunedin/resized/full/sutton-salt-lake.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `dunedin/credits.txt` | |
| Taieri Gorge Railway | `dunedin/resized/full/taieri-gorge-railway.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Toitū Otago Settlers Museum | `dunedin/resized/full/toitu-otago-settlers-museum.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Tūhura Otago Museum | `dunedin/resized/full/tuhura-otago-museum.webp` | Wikimedia Commons | CC BY-SA 4.0 | Rosi Crane, CC BY-SA 4.0, resized | Oct 2026 | `dunedin/credits.txt` | |
| Tunnel Beach Track | `dunedin/resized/full/tunnel-beach-track.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Vogel St Kitchen | `dunedin/resized/full/vogel-st-kitchen.webp` | Dunedin NZ (Brandkit) | Royalty Free | DunedinNZ | Oct 2026 | `dunedin/credits.txt` | |
| Fox Glacier South Side Walk | `foxglacier/paid-1.7-r2/resized/full/fox-glacier-south-side-walk.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `foxglacier/credits.txt` (owner's pick, 1.7 round 2) | |
| Gillespies Beach | `foxglacier/paid-1.7-r2/resized/full/gillespies-beach.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `foxglacier/credits.txt` (owner's pick, 1.7 round 2) | |
| Lake Matheson Walk | `foxglacier/paid-1.7-r2/resized/full/lake-matheson-walk.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `foxglacier/credits.txt` (owner's pick, 1.7 round 2) | |
| Matheson Cafe | `foxglacier/paid-1.7-r2/resized/full/matheson-cafe.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `foxglacier/credits.txt` (owner's pick, 1.7 round 2) | |
| Mountain Helicopters Scenic Flights | `foxglacier/paid-1.7-r2/resized/full/mountain-helicopters-scenic-flights.webp` | Wikimedia Commons | CC BY 4.0 | Andrew Gray, CC BY 4.0, resized | 2026-12-08 | `foxglacier/credits.txt` (owner's pick, 1.7 round 2) | |
| Franz Josef Glacier Heli Hike | `franzjosef/resized/full/franz-josef-glacier-heli-hike.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Franz Josef Glacier Guides | Oct 2026 | `franzjosef/credits.txt` | |
| Franz Josef Glacier Valley Walk | `franzjosef/paid-1.7-r2/resized/full/franz-josef-glacier-valley-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | Vaido Otsar, CC BY-SA 4.0, resized | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| Glacier Country Scenic Flights | `franzjosef/paid-1.7-r2/resized/full/glacier-country-scenic-flights.webp` | Wikimedia Commons | CC BY 2.0 | David Wipf, CC BY 2.0, resized | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| Lake Mapourika | `franzjosef/paid-1.7-r2/resized/full/lake-mapourika.webp` | Wikimedia Commons | CC BY-SA 3.0 | Richard Palmer, CC BY-SA 3.0, resized | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| Ōkārito Campground | `franzjosef/resized/full/okarito-campground.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Petr Hlavacek or Wade McClelland | Oct 2026 | `franzjosef/credits.txt` | |
| Ōkārito Kayaks | `franzjosef/paid-1.7-r2/resized/full/okarito-kayaks.webp` | Wikimedia Commons | CC BY-SA 4.0 | Okarito Kayaks, CC BY-SA 4.0, resized | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| Ōkārito Trig Walk | `franzjosef/paid-1.7-r2/resized/full/okarito-trig-walk.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| SnakeBite Brewery | `franzjosef/resized/full/snakebite-brewery.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Development West Coast | Oct 2026 | `franzjosef/credits.txt` | |
| Waiho Hot Tubs | `franzjosef/resized/full/glacier-hot-pools.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Clint Trahan | Oct 2026 | `franzjosef/credits.txt` | |
| West Coast Wildlife Centre | `franzjosef/paid-1.7-r2/resized/full/west-coast-wildlife-centre.webp` | Wikimedia Commons | CC BY-SA 4.0 | West Coast Wildlife Centre, CC BY-SA 4.0, resized | 2026-12-08 | `franzjosef/credits.txt` (owner's pick, 1.7 round 2) | |
| Dart River Wilderness Jet | `glenorchy/resized/full/dart-river-wilderness-jet.webp` | Wikimedia Commons | CC BY-SA 4.0 | André Richard Chalmers, CC BY-SA 4.0, resized | Oct 2026 | `glenorchy/credits.txt` | |
| Glenorchy Lagoon Walkway | `glenorchy/resized/full/glenorchy-lagoon-walkway.webp` | Destination Queenstown (Brandkit) | Destination Queenstown Terms of Use (non-paid) | Destination Queenstown | Oct 2026 | `glenorchy/credits.txt` | |
| Glenorchy Wharf and Red Shed | `glenorchy/paid-1.7/resized/full/glenorchy-wharf-and-red-shed.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `glenorchy/credits.txt` (owner's pick, 1.7) | |
| Lake Sylvan Track and Campsite | `glenorchy/resized/full/lake-sylvan-track-and-campsite.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `glenorchy/credits.txt` | |
| Routeburn Track Day Walk | `glenorchy/resized/full/routeburn-track-day-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | ShakyIsles, CC BY-SA 4.0, resized | Oct 2026 | `glenorchy/credits.txt` | |
| Anatoki Salmon | `goldenbay/resized/full/anatoki-salmon.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Kane Hartill | Oct 2026 | `goldenbay/credits.txt` | |
| Farewell Spit Eco Tours | `goldenbay/resized/full/farewell-spit-eco-tours.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Neat Places | Oct 2026 | `goldenbay/credits.txt` | |
| Labyrinth Rocks Park | `goldenbay/resized/full/labyrinth-rocks-park.webp` | Wikimedia Commons | CC BY-SA 4.0 | Wildman NZ, CC BY-SA 4.0, resized | Oct 2026 | `goldenbay/credits.txt` | |
| Ngarua Caves | `goldenbay/resized/full/ngarua-caves.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz & @barekiwi | Oct 2026 | `goldenbay/credits.txt` | |
| Pōhara Beach | `goldenbay/resized/full/pohara-beach.webp` | Wikimedia Commons | CC BY 4.0 | Michal Klajban, CC BY 4.0, resized | Oct 2026 | `goldenbay/credits.txt` | |
| Rawhiti Cave | `goldenbay/resized/full/rawhiti-cave.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `goldenbay/credits.txt` | |
| Te Waikoropupū Springs | `goldenbay/resized/full/te-waikoropupu-springs.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Neat Places | Oct 2026 | `goldenbay/credits.txt` | |
| The Courthouse Café | `goldenbay/resized/full/the-courthouse-cafe.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Neat Places | Oct 2026 | `goldenbay/credits.txt` | |
| The Grove Scenic Reserve | `goldenbay/resized/full/the-grove-scenic-reserve.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `goldenbay/credits.txt` | |
| The Mussel Inn | `goldenbay/resized/full/the-mussel-inn.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `goldenbay/credits.txt` | |
| The Wholemeal Café | `goldenbay/resized/full/the-wholemeal-cafe.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `goldenbay/credits.txt` | |
| Wainui Falls | `goldenbay/resized/full/wainui-falls.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz | Oct 2026 | `goldenbay/credits.txt` | |
| Wharariki Beach | `goldenbay/resized/full/wharariki-beach.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Cape Farewell Horse Treks | Oct 2026 | `goldenbay/credits.txt` | |
| Eastern Southland Gallery | `gore/resized/full/eastern-southland-gallery.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `gore/credits.txt` | |
| Old Hokonui Moonshine Museum | `gore/resized/full/old-hokonui-moonshine-museum.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `gore/credits.txt` | |
| Cobden Aromahana Lagoon Freedom Camping | `greymouth/paid-1.7-r2/resized/full/cobden-aromahana-lagoon-freedom-camping.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Formerly the Blackball Hilton | `greymouth/paid-1.7-r2/resized/full/formerly-the-blackball-hilton.webp` | Wikimedia Commons | CC BY 2.0 | Phillip Capper, CC BY 2.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Iveagh Bay Freedom Camping | `greymouth/paid-1.7-r2/resized/full/iveagh-bay-freedom-camping.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Moana Lakefront, Lake Brunner | `greymouth/paid-1.7-r2/resized/full/moana-lakefront-lake-brunner.webp` | Wikimedia Commons | CC BY 2.0 | Katja Schulz, CC BY 2.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Monteith's Brewery | `greymouth/paid-1.7-r2/resized/full/monteiths-brewery.webp` | Wikimedia Commons | CC BY-SA 4.0 | Mike Dickison, CC BY-SA 4.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Point Elizabeth Walkway | `greymouth/paid-1.7-r2/resized/full/point-elizabeth-walkway.webp` | Department of Conservation | CC BY 4.0 | Department of Conservation, CC BY 4.0, resized | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Shantytown Heritage Park | `greymouth/paid-1.7-r2/resized/full/shantytown-heritage-park.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `greymouth/credits.txt` (owner's pick, 1.7 round 2) | |
| Blue Pools Track | `haast/paid-1.7-r2/resized/full/blue-pools-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Krzysztof Golik, CC BY-SA 4.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| Bruce Bay | `haast/paid-1.7-r2/resized/full/bruce-bay.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| Knights Point Lookout | `haast/paid-1.7-r2/resized/full/knights-point-lookout.webp` | Wikimedia Commons | CC BY-SA 3.0 | Swollib (English Wikipedia), CC BY-SA 3.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| Monro Beach Track | `haast/paid-1.7-r2/resized/full/monro-beach-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| Roaring Billy Falls Walk | `haast/resized/full/roaring-billy-falls-walk.webp` | Wikimedia Commons | CC BY 2.0 | itravelNZ, CC BY 2.0, resized | Oct 2026 | `haast/credits.txt` | |
| Ship Creek Tauparikākā Walks | `haast/paid-1.7-r2/resized/full/ship-creek-tauparikaka-walks.webp` | Department of Conservation | CC BY 4.0 | Fraser Rudman, Department of Conservation, CC BY 4.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| The Craypot, Jackson Bay | `haast/resized/full/the-craypot-jackson-bay.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Stewart Nimmo | Oct 2026 | `haast/credits.txt` | |
| Thunder Creek and Fantail Falls | `haast/paid-1.7-r2/resized/full/thunder-creek-and-fantail-falls.webp` | Wikimedia Commons | CC BY 2.0 | itravelNZ® - New Zealand in your pocket™, CC BY 2.0, resized | 2026-12-08 | `haast/credits.txt` (owner's pick, 1.7 round 2) | |
| Conical Hill Walk | `hanmersprings/resized/full/conical-hill-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | FutureKiwi, CC BY-SA 4.0, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Hanmer Springs Bungy, Waiau Ferry Bridge | `hanmersprings/resized/full/hanmer-springs-bungy.webp` | Wikimedia Commons | CC BY 2.5 | Leyo, CC BY 2.5, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Hanmer Springs Thermal Pools & Spa | `hanmersprings/resized/full/hanmer-springs-thermal-pools-and-spa.webp` | Wikimedia Commons | CC BY-SA 4.0 | FutureKiwi, CC BY-SA 4.0, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Heritage Forest and Woodland Walks | `hanmersprings/resized/full/heritage-forest-and-woodland-walks.webp` | Wikimedia Commons | CC0 | none needed | Oct 2026 | `hanmersprings/credits.txt` | |
| Lewis Pass Alpine Nature Walk | `hanmersprings/resized/full/lewis-pass-alpine-nature-walk.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `hanmersprings/credits.txt` | |
| Maruia Hot Springs | `hanmersprings/resized/full/maruia-hot-springs.webp` | Wikimedia Commons | CC BY-SA 2.0 | masa osada, CC BY-SA 2.0, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Molesworth Road (Acheron Road) | `hanmersprings/resized/full/molesworth-acheron-road.webp` | Department of Conservation | CC BY 4.0 | Paul Mahoney, Department of Conservation, CC BY 4.0, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Waterfall Track to Dog Stream Waterfall | `hanmersprings/resized/full/waterfall-track-dog-stream-waterfall.webp` | Department of Conservation | CC BY 2.0 | Thomas Sobek, CC BY 2.0, resized | Oct 2026 | `hanmersprings/credits.txt` | |
| Bonz 'N' Stonz Carving Studio | `hokitika/resized/full/bonz-n-stonz-carving-studio.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Development West Coast | Oct 2026 | `hokitika/credits.txt` | |
| Dorothy Falls | `hokitika/resized/full/dorothy-falls.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Clint Trahan | Oct 2026 | `hokitika/credits.txt` | |
| Glow Worm Dell | `hokitika/resized/full/glow-worm-dell.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Liz Carlson | Oct 2026 | `hokitika/credits.txt` | |
| Hans Bay Campsite, Lake Kaniere | `hokitika/paid-1.7-r2/resized/full/hans-bay-campsite-lake-kaniere.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Hokitika Beach | `hokitika/paid-1.7-r2/resized/full/hokitika-beach-driftwood-sign.webp` | Wikimedia Commons | CC BY-SA 4.0 | Maksym Kozlenko, CC BY-SA 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Hokitika Cycles and Sports Bike Hire | `hokitika/resized/full/hokitika-cycles-bike-hire.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | BareKiwi | Oct 2026 | `hokitika/credits.txt` | |
| Hokitika Gorge | `hokitika/paid-1.7-r2/resized/full/hokitika-gorge.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Hokitika Museum | `hokitika/resized/full/hokitika-museum.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | Oct 2026 | `hokitika/credits.txt` | |
| Lake Kaniere and Canoe Cove | `hokitika/paid-1.7-r2/resized/full/lake-kaniere-canoe-cove.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Lake Mahinapua Campsite | `hokitika/paid-1.7-r2/resized/full/lake-mahinapua-campsite.webp` | Department of Conservation | CC BY 4.0 | Philippe Gerbeaux, Department of Conservation, CC BY 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Lake Mahinapua Hotel | `hokitika/paid-1.7-r2/resized/full/lake-mahinapua-hotel.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Ross Goldfields Heritage Centre and Water Race Walk | `hokitika/paid-1.7-r2/resized/full/ross-goldfields-water-race-walk.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| The Hokitika Sandwich Company | `hokitika/resized/full/hokitika-sandwich-company.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Clint Trahan | Oct 2026 | `hokitika/credits.txt` | |
| West Coast Treetop Walk | `hokitika/paid-1.7-r2/resized/full/west-coast-treetop-walk.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `hokitika/credits.txt` (owner's pick, 1.7 round 2) | |
| Bluff Hill Lookout (Motupōhue) | `invercargill/resized/full/bluff-hill-lookout.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `invercargill/credits.txt` | |
| Classic Motorcycle Mecca | `invercargill/resized/full/classic-motorcycle-mecca.webp` | Great South (Brandkit) | Worldwide Public Use | Tourism New Zealand | Oct 2026 | `invercargill/credits.txt` | |
| Oreti Beach | `invercargill/resized/full/oreti-beach.webp` | Great South (Brandkit) | Worldwide Public Use | Tourism New Zealand | Oct 2026 | `invercargill/credits.txt` | |
| Stewart Island Ferry, Bluff | `invercargill/resized/full/stewart-island-ferry-bluff.webp` | Great South (Brandkit) | Worldwide Public Use | Jeremy Pierce | Oct 2026 | `invercargill/credits.txt` | |
| Stirling Point and Foveaux Walkway, Bluff | `invercargill/resized/full/stirling-point-bluff.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `invercargill/credits.txt` | |
| The Batch Cafe | `invercargill/resized/full/the-batch-cafe-invercargill.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `invercargill/credits.txt` | |
| Cathedral Cliffs, Gore Bay | `kaikoura/resized/full/cathedral-cliffs-gore-bay.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `kaikoura/credits.txt` | |
| Encounter Kaikōura (Dolphin and Albatross Tours) | `kaikoura/resized/full/encounter-kaikoura.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | none needed | Oct 2026 | `kaikoura/credits.txt` | |
| Fyffe House | `kaikoura/resized/full/fyffe-house.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `kaikoura/credits.txt` | |
| Kaikōura Lookout | `kaikoura/resized/full/kaikoura-lookout.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | none needed | Oct 2026 | `kaikoura/credits.txt` | |
| Nin's Bin | `kaikoura/resized/full/nins-bin.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | Lisa Bond | Oct 2026 | `kaikoura/credits.txt` | |
| Seal Swim Kaikōura | `kaikoura/resized/full/seal-swim-kaikoura.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | Whale Watch Kaikoura | Oct 2026 | `kaikoura/credits.txt` | |
| The Pier Hotel | `kaikoura/resized/full/the-pier-hotel-kaikoura.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | @barekiwi | Oct 2026 | `kaikoura/credits.txt` | |
| Whale Watch Kaikōura | `kaikoura/resized/full/whale-watch-kaikoura.webp` | Kaikōura (Brandkit) | Royalty Free Worldwide | Whale Watch Kaikoura | Oct 2026 | `kaikoura/credits.txt` | |
| Pelorus Bridge Scenic Reserve | `marlboroughsounds/resized/full/pelorus-bridge-scenic-reserve.webp` | Marlborough (Brandkit) | Royalty Free with Credit | MarlboroughNZ | Oct 2026 | `marlboroughsounds/credits.txt` | |
| Pelorus Mail Boat | `marlboroughsounds/resized/full/pelorus-mail-boat.webp` | Marlborough (Brandkit) | Royalty Free with Credit | none needed | Oct 2026 | `marlboroughsounds/credits.txt` | |
| Queen Charlotte Drive and Cullen Point Lookout | `marlboroughsounds/resized/full/queen-charlotte-drive-cullen-point.webp` | Marlborough (Brandkit) | Royalty Free with Credit | none needed | Oct 2026 | `marlboroughsounds/credits.txt` | |
| Hidden Valleys Rafting, Rangitata Gorge | `midcanterbury/resized/full/rangitata-rafts.webp` | Wikimedia Commons | CC BY-SA 4.0 | Charlie Mitchell, CC BY-SA 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Lake Clearwater | `midcanterbury/resized/full/lake-clearwater.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Mt Sunday (Edoras) Track | `midcanterbury/resized/full/mt-sunday-edoras-track.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Ōpuke Thermal Pools | `midcanterbury/resized/full/opuke-thermal-pools.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Peak Hill, Lake Coleridge | `midcanterbury/resized/full/peak-hill-lake-coleridge.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Rakaia Gorge Walkway | `midcanterbury/resized/full/rakaia-gorge-walkway.webp` | Wikimedia Commons | CC BY 4.0 | Mrastron, CC BY 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Rakaia Salmon Statue | `midcanterbury/resized/full/rakaia-salmon-statue.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Sharplin Falls Track | `midcanterbury/resized/full/sharplin-falls-track.webp` | Wikimedia Commons | CC BY-SA 2.0 | Mark Law, CC BY-SA 2.0, resized | Oct 2026 | `midcanterbury/credits.txt` | |
| Cascade Creek Campsite | `milfordsound/resized/full/cascade-creek-campsite.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Key Summit Track | `milfordsound/resized/full/key-summit-track.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Lake Gunn Nature Walk | `milfordsound/resized/full/lake-gunn-nature-walk.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Lake Marian Track | `milfordsound/resized/full/lake-marian-track.webp` | Great South (Brandkit) | Default Licence | none needed | Oct 2026 | `milfordsound/credits.txt` | |
| Milford Foreshore Walk | `milfordsound/resized/full/milford-foreshore-walk.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Milford Sound Cruise with Cruise Milford | `milfordsound/resized/full/cruise-milford-small-boat-cruise.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Mirror Lakes | `milfordsound/resized/full/mirror-lakes.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `milfordsound/credits.txt` | |
| Buller Gorge Swingbridge Adventure and Heritage Park | `murchison/paid-1.7-r2/resized/full/buller-gorge-swingbridge.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `murchison/credits.txt` (owner's pick, 1.7 round 2) | |
| Maruia Falls | `murchison/resized/full/maruia-falls.webp` | Nelson Tasman (Brandkit) | Nelson Tasman Standard (credit where possible) | NelsonTasman.nz | Oct 2026 | `murchison/credits.txt` | |
| Murchison District Museum | `murchison/resized/full/murchison-district-museum.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `murchison/credits.txt` | |
| Black Hole, Maitai River | `nelson/resized/full/black-hole-maitai-river.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Grant Stirling Images | Oct 2026 | `nelson/credits.txt` | |
| Cable Bay Walkway and Beach | `nelson/resized/full/cable-bay-walkway-and-beach.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | @cjmaddock | Oct 2026 | `nelson/credits.txt` | |
| Centre of New Zealand Walk | `nelson/resized/full/centre-of-new-zealand-walk.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Nelson City Council | Oct 2026 | `nelson/credits.txt` | |
| Cycle Nelson Bike Hire | `nelson/resized/full/cycle-nelson-bike-hire.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelson/credits.txt` | |
| Founders Heritage Park | `nelson/resized/full/founders-heritage-park.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz & @barekiwi | Oct 2026 | `nelson/credits.txt` | |
| Māpua Wharf | `nelson/resized/full/mapua-wharf.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Neat Places | Oct 2026 | `nelson/credits.txt` | |
| Moturoa / Rabbit Island | `nelson/resized/full/moturoa-rabbit-island.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelson/credits.txt` | |
| Nelson Classic Car Museum | `nelson/resized/full/nelson-classic-car-museum.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelson/credits.txt` | |
| Nelson Provincial Museum | `nelson/resized/full/nelson-provincial-museum.webp` | Wikimedia Commons | CC BY-SA 3.0 | Schwede66, CC BY-SA 3.0, resized | Oct 2026 | `nelson/credits.txt` | |
| Nelson Saturday Market | `nelson/resized/full/nelson-saturday-market.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelson/credits.txt` | |
| Pic's Peanut Butter World | `nelson/resized/full/pics-peanut-butter-world.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz & @barekiwi | Oct 2026 | `nelson/credits.txt` | |
| Tāhunanui Beach | `nelson/resized/full/tahunanui-beach.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelson/credits.txt` | |
| The Suter Art Gallery | `nelson/resized/full/the-suter-art-gallery.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | Neat Places | Oct 2026 | `nelson/credits.txt` | |
| Kawatiri Historic Railway Walk | `nelsonlakes/resized/full/kawatiri-historic-railway-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | André Brett, CC BY-SA 4.0, resized | Oct 2026 | `nelsonlakes/credits.txt` | |
| Kerr Bay Short Walks (Bellbird, Honeydew, Brunner Peninsula) | `nelsonlakes/resized/full/kerr-bay-short-walks.webp` | Wikimedia Commons | CC0 | none needed | Oct 2026 | `nelsonlakes/credits.txt` | |
| Lake Rotoiti Jetty, Kerr Bay | `nelsonlakes/resized/full/lake-rotoiti-jetty-kerr-bay.webp` | Nelson Tasman (Brandkit) | Standard License | none needed | Oct 2026 | `nelsonlakes/credits.txt` | |
| Lake Rotoroa | `nelsonlakes/resized/full/lake-rotoroa.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz | Oct 2026 | `nelsonlakes/credits.txt` | |
| Mount Robert Circuit | `nelsonlakes/resized/full/mount-robert-circuit.webp` | Nelson Tasman (Brandkit) | Standard with Attribution License | NelsonTasman.nz & @barekiwi | Oct 2026 | `nelsonlakes/credits.txt` | |
| Bushy Beach Penguin Hide | `oamaru/resized/full/bushy-beach-penguin-hide.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Kātiki Point Lighthouse | `oamaru/resized/full/katiki-point-lighthouse.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Moeraki Boulders | `oamaru/resized/full/moeraki-boulders.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Ōamaru Blue Penguin Colony | `oamaru/resized/full/oamaru-blue-penguin-colony.webp` | Wikimedia Commons | CC BY-SA 3.0 | Avenue, CC BY-SA 3.0, resized | Oct 2026 | `oamaru/credits.txt` | |
| Oamaru Public Garden | `oamaru/resized/full/oamaru-public-garden.webp` | Wikimedia Commons | CC0 | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Oamaru Victorian Precinct | `oamaru/resized/full/oamaru-victorian-precinct.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Shag Point / Matakaea | `oamaru/resized/full/shag-point-matakaea.webp` | Wikimedia Commons | CC0 | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Steampunk HQ | `oamaru/resized/full/steampunk-hq.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `oamaru/credits.txt` | |
| Waitaki Museum & Archive | `oamaru/resized/full/waitaki-museum.webp` | Wikimedia Commons | CC BY-SA 3.0 | Andy king50, CC BY-SA 3.0, resized | Oct 2026 | `oamaru/credits.txt` | |
| Governors Bay | `picton/paid-1.7/resized/full/governors-bay-queen-charlotte-drive.webp` | Wikimedia Commons | CC BY 2.0 | Sid Mosdell, CC BY 2.0, resized | 2026-12-07 | `picton/credits.txt` (owner's pick, 1.7) | |
| Edwin Fox Maritime Museum | `picton/resized/full/edwin-fox-maritime-museum.webp` | Marlborough (Brandkit) | Royalty free | none needed | Oct 2026 | `picton/credits.txt` | |
| Motuara Island Bird Sanctuary Cruise | `picton/resized/full/motuara-island-bird-sanctuary-cruise.webp` | Marlborough (Brandkit) | Royalty Free with Credit | MarlboroughNZ | Oct 2026 | `picton/credits.txt` | |
| Queen Charlotte Track Day Walk | `picton/resized/full/queen-charlotte-track-day-walk.webp` | Marlborough (Brandkit) | Royalty Free with Credit | none needed | Oct 2026 | `picton/credits.txt` | |
| The Snout Track | `picton/resized/full/snout-track-picton.webp` | Marlborough (Brandkit) | Royalty free | none needed | Oct 2026 | `picton/credits.txt` | |
| Toastie Lords | `picton/resized/full/toastie-lords-picton.webp` | Marlborough (Brandkit) | Royalty Free with Credit | MarlboroughNZ | Oct 2026 | `picton/credits.txt` | |
| Pancake Rocks and Blowholes Walk | `punakaiki/paid-1.7-r2/resized/full/pancake-rocks-and-blowholes-walk.webp` | Wikimedia Commons | CC BY 4.0 | Jun Jie Yam, CC BY 4.0, resized | 2026-12-08 | `punakaiki/credits.txt` (owner's pick, 1.7 round 2) | |
| Pororari River Track | `punakaiki/paid-1.7-r2/resized/full/pororari-river-track.webp` | Wikimedia Commons | CC BY 4.0 | Michal Klajban, CC BY 4.0, resized | 2026-12-08 | `punakaiki/credits.txt` (owner's pick, 1.7 round 2) | |
| Punakaiki Cavern | `punakaiki/paid-1.7-r2/resized/full/punakaiki-cavern.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `punakaiki/credits.txt` (owner's pick, 1.7 round 2) | |
| Truman Track | `punakaiki/paid-1.7-r2/resized/full/truman-track.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `punakaiki/credits.txt` (owner's pick, 1.7 round 2) | |
| Around the Basin Bike Hire | `queenstown/paid-1.7/resized/full/around-the-basin-bike-hire.webp` | Wikimedia Commons | CC BY-SA 4.0 | André Richard Chalmers, CC BY-SA 4.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Ben Lomond Track | `queenstown/paid-1.7/resized/full/ben-lomond-track.webp` | Wikimedia Commons | CC BY 3.0 | Cole Bannister, CC BY 3.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Bob's Cove Track | `queenstown/resized/full/bobs-cove-track.webp` | Destination Queenstown (Brandkit) | Destination Queenstown Terms of Use (non-paid) | Destination Queenstown | Oct 2026 | `queenstown/credits.txt` | |
| Deer Park Heights | `queenstown/resized/full/deer-park-heights.webp` | Wikimedia Commons | CC BY 3.0 | Jeff Hitchcock, CC BY 3.0, resized | Oct 2026 | `queenstown/credits.txt` | |
| Devil's Staircase Lookout | `queenstown/resized/full/devils-staircase-lookout.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `queenstown/credits.txt` | |
| Frankton Track and Frankton Beach | `queenstown/paid-1.7/resized/full/frankton-track-and-frankton-beach.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Kawarau Bridge Bungy | `queenstown/paid-1.7/resized/full/kawarau-bridge-bungy.webp` | Wikimedia Commons | CC BY 2.0 | Matthias Klappenbach, CC BY 2.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Kiwi Park Queenstown | `queenstown/paid-1.7/resized/full/kiwi-park-queenstown.webp` | Wikimedia Commons | CC BY 2.0 | Tony Hisgett from Birmingham, UK, CC BY 2.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Moke Lake Campsite | `queenstown/paid-1.7/resized/full/moke-lake-campsite.webp` | Wikimedia Commons | CC BY 2.0 | jokin.lacalle, CC BY 2.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Nevis Bungy | `queenstown/resized/full/nevis-bungy.webp` | Wikimedia Commons | CC BY-SA 3.0 | Che010, CC BY-SA 3.0, resized | Oct 2026 | `queenstown/credits.txt` | |
| Onsen Hot Pools | `queenstown/resized/full/onsen-hot-pools.webp` | Destination Queenstown (Brandkit), per the owner 2026-10-31 | Destination Queenstown Terms of Use (non-paid) | Onsen Hot Pools | Oct 2026 | `queenstown/credits.txt` | |
| Queenstown Bay Beach | `queenstown/paid-1.7/resized/full/queenstown-bay-beach.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Queenstown Gardens | `queenstown/paid-1.7/resized/full/queenstown-gardens.webp` | Wikimedia Commons | CC BY 4.0 | Bjankuloski06, CC BY 4.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Queenstown Hill Time Walk | `queenstown/paid-1.7/resized/full/queenstown-hill-time-walk.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Shotover Jet | `queenstown/resized/full/shotover-jet.webp` | Wikimedia Commons | CC0 | none needed | Oct 2026 | `queenstown/credits.txt` | |
| Skippers Canyon | `queenstown/paid-1.7/resized/full/skippers-canyon.webp` | Wikimedia Commons | CC BY-SA 3.0 | YSander, CC BY-SA 3.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Skyline Queenstown Gondola and Luge | `queenstown/paid-1.7/resized/full/skyline-queenstown-gondola-and-luge.webp` | Wikimedia Commons | CC BY 2.0 | Matthias Klappenbach, CC BY 2.0, resized | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| The Remarkables Road and Lake Alta Track | `queenstown/resized/full/remarkables-road-lake-alta.webp` | Wikimedia Commons | CC BY 2.5 | Onco p53, CC BY 2.5, resized | Oct 2026 | `queenstown/credits.txt` | |
| TSS Earnslaw Cruise | `queenstown/paid-1.7/resized/full/tss-earnslaw-cruise.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `queenstown/credits.txt` (owner's pick, 1.7) | |
| Yonder | `queenstown/resized/full/yonder.webp` | Destination Queenstown (Brandkit) | Destination Queenstown Terms of Use (non-paid) | Destination Queenstown | Oct 2026 | `queenstown/credits.txt` | |
| Murray Creek Track | `reefton/paid-1.7/resized/full/murray-creek-track.webp` | Wikimedia Commons | CC BY 3.0 | Mattinbgn, CC BY 3.0, resized | 2026-12-07 | `reefton/credits.txt` (owner's pick, 1.7) | |
| Blacks Point Museum | `reefton/resized/full/blacks-point-museum.webp` | Wikimedia Commons | CC BY-SA 4.0 | Tom Ackroyd, CC BY-SA 4.0, resized | Oct 2026 | `reefton/credits.txt` | |
| Bottled Lightning Powerhouse Walk | `reefton/resized/full/bottled-lightning-powerhouse-walk.webp` | Wikimedia Commons | CC BY-SA 4.0 | Stewart Nimmo, CC BY-SA 4.0, resized | Oct 2026 | `reefton/credits.txt` | |
| Reefton Heritage Walk and Visitor Centre | `reefton/paid-1.7-r2/resized/full/reefton-heritage-walk-and-visitor-centre.webp` | Wikimedia Commons | CC BY-SA 4.0 | Ulrich Lange, Bochum, Germany, CC BY-SA 4.0, resized | 2026-12-08 | `reefton/credits.txt` (owner's pick, 1.7 round 2) | |
| The Bearded Miners | `reefton/paid-1.7-r2/resized/full/the-bearded-miners.webp` | Wikimedia Commons | CC BY-SA 4.0 | Schwede66, CC BY-SA 4.0, resized | 2026-12-08 | `reefton/credits.txt` (owner's pick, 1.7 round 2) | |
| The Future Dough Co | `reefton/paid-1.7-r2/resized/full/broadway-tearooms-and-bakery.webp` | Wikimedia Commons | CC BY 3.0 | Mattinbgn, CC BY 3.0, resized | 2026-12-08 | `reefton/credits.txt` (owner's pick, 1.7 round 2) | |
| Waiuta Ghost Town | `reefton/paid-1.7-r2/resized/full/waiuta-ghost-town.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `reefton/credits.txt` (owner's pick, 1.7 round 2) | |
| Colac Bay / Ōraka | `riverton/resized/full/colac-bay-oraka.webp` | Great South (Brandkit) | Worldwide Public Use | Sam Deuchrass | Oct 2026 | `riverton/credits.txt` | |
| Colac Bay Freedom Camping | `riverton/resized/full/colac-bay-freedom-camping.webp` | Great South (Brandkit) | Worldwide Public Use | Pink Penguin Studio | Oct 2026 | `riverton/credits.txt` | |
| Howells Point Reserve | `riverton/resized/full/howells-point-reserve.webp` | Great South (Brandkit) | Worldwide Public Use | Sam Deuchrass | Oct 2026 | `riverton/credits.txt` | |
| Te Hikoi Museum | `riverton/resized/full/te-hikoi-museum-riverton.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `riverton/credits.txt` | |
| The Crib Cafe | `riverton/resized/full/the-crib-cafe-riverton.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `riverton/credits.txt` | |
| Doubtful Sound Wilderness Cruise | `te anau/resized/full/doubtful-sound-wilderness-cruise.webp` | Great South (Brandkit) | Worldwide Public Use | Liz Carlson | Oct 2026 | `te anau/credits.txt` | |
| Frasers Beach, Lake Manapōuri | `te anau/resized/full/frasers-beach-manapouri.webp` | Great South (Brandkit) | Worldwide Public Use | Air New Zealand | Oct 2026 | `te anau/credits.txt` | |
| Henry Creek Campsite | `te anau/resized/full/henry-creek-campsite.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `te anau/credits.txt` | |
| Kepler Track: Control Gates to Brod Bay | `te anau/resized/full/kepler-track-brod-bay.webp` | Great South (Brandkit) | Worldwide Public Use | Bas Bergsma \| whatdoesbassee | Oct 2026 | `te anau/credits.txt` | |
| Mavora Lakes Campsite | `te anau/resized/full/mavora-lakes-campsite.webp` | Great South (Brandkit) | Worldwide Public Use | Chris McLennan | Oct 2026 | `te anau/credits.txt` | |
| Punanga Manu o Te Anau Bird Sanctuary | `te anau/resized/full/punanga-manu-o-te-anau-bird-sanctuary.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `te anau/credits.txt` | |
| Redcliff Restaurant & Bar | `te anau/resized/full/redcliff-te-anau.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `te anau/credits.txt` | |
| Te Anau Glowworm Caves | `te anau/resized/full/te-anau-glowworm-caves.webp` | Wikimedia Commons | CC BY-SA 3.0 | MSeses, CC BY-SA 3.0, resized | Oct 2026 | `te anau/credits.txt` | |
| Church of the Good Shepherd | `tekapo/paid-1.7/resized/full/church-of-the-good-shepherd.webp` | Wikimedia Commons | CC0 | none needed | 2026-12-07 | `tekapo/credits.txt` (owner's pick, 1.7) | |
| Dark Sky Project Summit Experience | `tekapo/paid-1.7/resized/full/dark-sky-project-summit-experience.webp` | Wikimedia Commons | CC BY 4.0 | Maki Yanagimachi, CC BY 4.0, resized | 2026-12-07 | `tekapo/credits.txt` (owner's pick, 1.7) | |
| Mt John Summit and Astro Café | `tekapo/paid-1.7/resized/full/mt-john-summit-astro-cafe.webp` | Pexels | Pexels License | none needed | 2026-12-07 | `tekapo/credits.txt` (owner's pick, 1.7) | |
| Tekapo Springs | `tekapo/paid-1.7/resized/full/tekapo-springs.webp` | Wikimedia Commons | CC BY 2.0 | Carlos Pacheco from Toronto, Canada, CC BY 2.0, resized | 2026-12-07 | `tekapo/credits.txt` (owner's pick, 1.7) | |
| Caroline Bay | `timaru/paid-1.7/resized/full/caroline-bay.webp` | Wikimedia Commons | CC BY-SA 2.0 | Joel Wiramu Pauling, CC BY-SA 2.0, resized | 2026-12-07 | `timaru/credits.txt` (owner's pick, 1.7) | |
| Te Ana Māori Rock Art Centre | `timaru/paid-1.7/resized/full/te-ana-maori-rock-art-centre.webp` | Wikimedia Commons | CC BY-SA 4.0 | CHCBOY2, CC BY-SA 4.0, resized | 2026-12-07 | `timaru/credits.txt` (owner's pick, 1.7) | |
| Big Tree Walk, Peel Forest | `timaru/resized/full/big-tree-walk-peel-forest.webp` | Wikimedia Commons | CC BY-SA 4.0 | Tomas Sobek, CC BY-SA 4.0, resized | Oct 2026 | `timaru/credits.txt` | |
| South Canterbury Museum | `timaru/resized/full/south-canterbury-museum.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `timaru/credits.txt` | |
| Talbot Forest Scenic Reserve | `timaru/resized/full/talbot-forest-scenic-reserve.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | Oct 2026 | `timaru/credits.txt` | |
| Timaru Botanic Gardens | `timaru/resized/full/timaru-botanic-gardens.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | Oct 2026 | `timaru/credits.txt` | |
| Clifden Caves | `tuatapere/resized/full/clifden-caves.webp` | Great South (Brandkit) | Worldwide Public Use | Videocopter | Oct 2026 | `tuatapere/credits.txt` | |
| Clifden Suspension Bridge | `tuatapere/resized/full/clifden-suspension-bridge.webp` | Great South (Brandkit) | Worldwide Public Use | Liz Carlson | Oct 2026 | `tuatapere/credits.txt` | |
| Gemstone Beach | `tuatapere/resized/full/gemstone-beach-orepuki.webp` | Great South (Brandkit) | Worldwide Public Use | Gayle Hogue | Oct 2026 | `tuatapere/credits.txt` | |
| Lake Hauroko Lookout Track | `tuatapere/resized/full/lake-hauroko-lookout-track.webp` | Great South (Brandkit) | Worldwide Public Use | Videocopter | Oct 2026 | `tuatapere/credits.txt` | |
| McCracken's Rest | `tuatapere/resized/full/mccrackens-rest.webp` | Great South (Brandkit) | Worldwide Public Use | Liz Carlson | Oct 2026 | `tuatapere/credits.txt` | |
| Monkey Island (Te Puka o Takitimu) | `tuatapere/resized/full/monkey-island-orepuki.webp` | Great South (Brandkit) | Worldwide Public Use | Great South | Oct 2026 | `tuatapere/credits.txt` | |
| Clay Cliffs Omarama | `twizel/resized/full/clay-cliffs-omarama.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `twizel/credits.txt` | |
| Lindis Pass Summit Lookout | `twizel/resized/full/lindis-pass-summit-lookout.webp` | Wikimedia Commons | CC BY-SA 4.0 | Wildman NZ, CC BY-SA 4.0, resized | Oct 2026 | `twizel/credits.txt` | |
| Peters Lookout | `twizel/resized/full/peters-lookout.webp` | Wikimedia Commons | CC BY 2.0 | Francis Vallance (Heritage Warrior), CC BY 2.0, resized | Oct 2026 | `twizel/credits.txt` | |
| Alps 2 Ocean: Otematata to Kurow | `waitakivalley/resized/full/alps-2-ocean-otematata-kurow.webp` | Wikimedia Commons | CC BY 3.0 | Mattinbgn, CC BY 3.0, resized | Oct 2026 | `waitakivalley/credits.txt` | |
| Benmore Dam and Peninsula Track | `waitakivalley/resized/full/benmore-dam-peninsula-track.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `waitakivalley/credits.txt` | |
| Elephant Rocks and Anatini Whale Fossil | `waitakivalley/resized/full/elephant-rocks-anatini.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `waitakivalley/credits.txt` | |
| Kurow Hill Walk | `waitakivalley/resized/full/kurow-hill-walk.webp` | Wikimedia Commons | CC BY 3.0 | Arend Veenhuizen, CC BY 3.0, resized | Oct 2026 | `waitakivalley/credits.txt` | |
| Vanished World Centre | `waitakivalley/resized/full/vanished-world-centre.webp` | Wikimedia Commons | CC BY 2.0 | itravelNZ - New Zealand in your pocket, CC BY 2.0, resized | Oct 2026 | `waitakivalley/credits.txt` | |
| Isthmus Peak Track | `wanaka/paid-1.7/resized/full/isthmus-peak-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Big Fig | `wanaka/resized/full/big-fig-wanaka.webp` | Lake Wānaka Tourism (Brandkit) | probably the LWT Worldwide Licence (not checked) | Lake Wānaka Tourism | Oct 2026 | `wanaka/credits.txt` | |
| Cardrona Hotel | `wanaka/paid-1.7/resized/full/cardrona-hotel.webp` | Pexels | Pexels License | none needed | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Diamond Lake and Rocky Mountain Track | `wanaka/resized/full/diamond-lake-rocky-mountain-track.webp` | Wikimedia Commons | Public domain | none needed | Oct 2026 | `wanaka/credits.txt` | |
| Lake Hāwea Esplanade Reserve | `wanaka/paid-1.7/resized/full/lake-hawea-esplanade-reserve.webp` | Wikimedia Commons | CC BY-SA 4.0 | Michal Klajban, CC BY-SA 4.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Mount Iron Track | `wanaka/paid-1.7/resized/full/mount-iron-track.webp` | Wikimedia Commons | CC BY-SA 4.0 | Hagai Agmon-Snir, CC BY-SA 4.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| National Transport and Toy Museum | `wanaka/paid-1.7/resized/full/national-transport-and-toy-museum.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Paddle Wānaka | `wanaka/paid-1.7/resized/full/paddle-wanaka.webp` | Pexels | Pexels License | none needed | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Puzzling World | `wanaka/paid-1.7/resized/full/puzzling-world.webp` | Wikimedia Commons | CC BY-SA 4.0 | Ulrich Lange, Bochum, Germany, CC BY-SA 4.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Rob Roy Glacier Track | `wanaka/paid-1.7/resized/full/rob-roy-glacier-track.webp` | Wikimedia Commons | CC BY-SA 3.0 | ambo kangaroo, CC BY-SA 3.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Roys Peak Track | `wanaka/paid-1.7/resized/full/roys-peak-track.webp` | Pexels | Pexels License | none needed | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| That Wānaka Tree | `wanaka/resized/full/that-wanaka-tree.webp` | Wikimedia Commons | CC BY-SA 2.0 | Keerti Siag photography, CC BY-SA 2.0, resized | Oct 2026 | `wanaka/credits.txt` | |
| The Neck Lookout | `wanaka/paid-1.7/resized/full/the-neck-lookout.webp` | Wikimedia Commons | CC BY-SA 3.0 | Kowal1964, CC BY-SA 3.0, resized | 2026-12-07 | `wanaka/credits.txt` (owner's pick, 1.7) | |
| Bazil's Hostel & Surf School | `westport/resized/full/bazils-hostel-surf-school.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Stewart Nimmo | Oct 2026 | `westport/credits.txt` | |
| Cape Foulwind Walkway and Seal Colony | `westport/paid-1.7-r2/resized/full/cape-foulwind-walkway-seal-colony.webp` | Wikimedia Commons | CC BY 4.0 | Michal Klajban, CC BY 4.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Charming Creek Walkway to Mangatini Falls | `westport/paid-1.7-r2/resized/full/charming-creek-walkway-mangatini-falls.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Denniston Plateau and Brakehead | `westport/paid-1.7-r2/resized/full/denniston-plateau-brakehead.webp` | Wikimedia Commons | CC BY-SA 4.0 | Mattinbgn, CC BY-SA 4.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Kawatiri Beach Reserve Freedom Camping | `westport/resized/full/kawatiri-beach-reserve-freedom-camping.webp` | West Coast (CrowdRiff), per the owner 2026-10-31 | West Coast CrowdRiff, credit named in the file | not recorded (check the photo's credit on CrowdRiff) | Oct 2026 | `westport/credits.txt` | |
| Kawatiri Coastal Trail | `westport/paid-1.7-r2/resized/full/kawatiri-coastal-trail.webp` | Wikimedia Commons | CC BY 4.0 | Mike Dickison, CC BY 4.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Kōhaihai Campsite | `westport/paid-1.7-r2/resized/full/kohaihai-campsite.webp` | Wikimedia Commons | CC BY 4.0 | Michal Klajban, CC BY 4.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Museum of Kawatiri (Pounamu Pathway) | `westport/resized/full/museum-of-kawatiri.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Clint Trahan | Oct 2026 | `westport/credits.txt` | |
| Ōpārara Arch | `westport/paid-1.7-r2/resized/full/oparara-arch.webp` | Wikimedia Commons | CC BY 3.0 | Pseudopanax at English Wikipedia, CC BY 3.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Scotts Beach Walk (Heaphy Track) | `westport/paid-1.7-r2/resized/full/scotts-beach-walk-heaphy-track.webp` | Wikimedia Commons | Public domain | none needed | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| Tauranga Bay Beach | `westport/paid-1.7-r2/resized/full/tauranga-bay-beach.webp` | Wikimedia Commons | CC BY 4.0 | Michal Klajban, CC BY 4.0, resized | 2026-12-08 | `westport/credits.txt` (owner's pick, 1.7 round 2) | |
| The Wild Pie Co | `westport/resized/full/wild-pie-co-westport.webp` | West Coast (CrowdRiff) | West Coast CrowdRiff, credit named in the file | Clint Trahan | Oct 2026 | `westport/credits.txt` | |
| Underworld Adventures | `westport/resized/full/underworld-adventures-charleston.webp` | West Coast (CrowdRiff), per the owner 2026-10-31 | West Coast CrowdRiff, credit named in the file | probably Liz Carlson (hokitika/credits.txt has her Underworld Adventures photo) | Oct 2026 | `westport/credits.txt` | |

## Store listing

The App Store's Header and Search Results image, in `store/header/`, and the iPhone screenshots, in `store/screenshots/`. They're adverts with nowhere to show a credit, so they use only photos that need none: Pexels, Wikimedia Commons files marked CC0 or public domain, or the owner's own.

| Asset | Photo | Library | Licence | Credit | Downloaded | Original kept |
|---|---|---|---|---|---|---|
| Header and search results, all three sizes | "Road towards Mount Cook", Jean-Pierre Brungs (first published on Unsplash), [file page](https://commons.wikimedia.org/wiki/File:Road_towards_Mount_Cook_(Unsplash).jpg) | Wikimedia Commons | CC0 | none needed | 30 Oct 2026 | `store/header/source/road-towards-mount-cook-5184x2916.jpg` |
| Screenshot 1 (poster background) | "Road towards Mount Cook", as above | Wikimedia Commons | CC0 | none needed | 30 Oct 2026 | `store/screenshots/source/road-towards-mount-cook-5184x2916.jpg` |
| Profile's guide card background on the open Duo (`assets/guide-road.webp`, cropped and resized) | "Road towards Mount Cook", as above | Wikimedia Commons | CC0 | none needed | 30 Oct 2026 | `store/screenshots/source/road-towards-mount-cook-5184x2916.jpg` |
