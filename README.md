# HuntCoach: Whitetail & Turkey

A mobile-friendly web app that predicts hunting conditions for **whitetail deer** and **wild turkey**, hour by hour, at your current location. It also ranks the best days to hunt up to **8 weeks** ahead.

It runs in any phone browser and can be installed to the home screen ("Add to Home Screen"). It needs no account and no API keys.

## What it considers

| Factor | Deer | Turkey |
| --- | --- | --- |
| Time of day vs. sunrise/sunset | Dawn and dusk peaks; overcast extends movement | Fly-down and strut window, late-morning lonely toms, afternoon lull |
| Barometric pressure (level + 3 h trend) | Rising after a front is best; deer feed ahead of a falling front | High and stable is best; falling quiets gobbling |
| Temperature vs. **historical normal** | Cold snaps and 24 h temperature drops are top triggers; warmth suppresses movement | Very cold delays gobbling; heat shortens activity |
| Cold-front passage (pressure ↑ + temp ↓ over 24 h) | Big bonus | — |
| Wind speed | 3–10 mph ideal; >15 mph poor | Calm is best; >15 mph poor |
| Wind direction | Setup advice + your saved stands that fit each window's wind | — |
| Precipitation | Drizzle and light snow are fine; movement just after rain | Rain sends birds to open fields; heavy rain is poor |
| Sky | Cloud cover | Clear mornings bring the best gobbling; fog delays fly-down |
| Solunar periods | Major (moon overhead/underfoot) and minor (moonrise/set) | Minor effect |
| Moon phase | Bright moon shifts feeding to night and midday | — |
| Season | Rut phase from latitude (or your own peak-rut date): pre-rut, seeking/chasing, peak, post-rut, second rut, late season | Spring breakup, peak gobbling, hens nesting; fall flocks |

Each hour's score is **activity × weather × season** (0–100). Tap any hour to see every factor and why it scored that way. Day scores combine the best 2-hour morning and evening windows during legal light.

### Forecast range
- **Days 1–16**: hourly weather forecast ([Open-Meteo](https://open-meteo.com)). Confidence is shown (high → moderate).
- **Days 17–56**: long-range outlook scored from sun, moon, solunar, and rut or season timing only. These are marked as estimates and ranked separately.
- Temperature normals come from the last 5 years of observations (Open-Meteo archive).

## Deer mode and turkey mode

The 🦌 / 🦃 switch at the top changes the whole app:
- **Turkey mode** gets its own red accent and turkey-specific screens:
  - **Gobblers** (replaces Bucks): scouting (roost, gobbles this week, strut zones), named gobblers with beard and spur length and age (jake, 2-year-old, longbeard, estimated from spurs or beard), and turkey activity per camera.
  - **Trail cam tags:** Tom, Jake, Hen and Poults.
  - **Hunt → Setup:** a turkey setup card (fly-down time, roost distance and approach, the sun at your back, wind for hearing and calling) in place of the deer scent compass.
  - **Map:** no scent cones; turkey marks come first.
  - **Settings:** turkey weapon and calls, and gobbling and roost settings.
- **Deer mode** keeps Bucks, the scent compass, rut timing, mature-buck settings and buck alerts.

## Top sits (Forecast tab)

The first thing you see: the **3 best sits this week** for a mature buck (3.5+ years by default) or a spring gobbler, ranked for how you hunt.

- Each sit covers a day, a morning, midday or evening window, and a stand. Its score combines the forecast Huntability for those hours, whether the wind suits the stand, stand rest, food and thermals, what you've seen there in your hunt log, and **where mature bucks have actually shown up on that stand's cameras**. Daylight and recent visits count most, and a burst of photos counts as one visit.
- Each sit lists why it ranked, any cautions (wrong wind, gun-season pressure), and a short **plan** for your weapon and tactics: shooting lanes, rattling or grunting, decoy placement and shot distance.
- **Buck ages**: set each buck's age (1.5–6.5 years) on the Bucks tab. The AI upgrade estimates age from body shape.
- **How I hunt** (Account): weapon (compound bow, recurve, longbow, crossbow, rifle, muzzleloader or shotgun for deer; compound, recurve, longbow, crossbow or shotgun for turkey; shotgun means slugs for deer). Each weapon gets its own tips (shot placement and range, setup, gear, practice, recovery), its own plan on each Top sit, and its own in-the-moment advice in the coach. Seasons closed to that weapon are skipped. Also set longest shot, tactics (rattling, grunts, decoys, scents, mock scrapes, box/slate/mouth/locator calls, blind, run and gun), calling experience and scent control. The coach's calling plan and tips follow these settings.
- **Every US state**: HuntCoach detects your state from your hunting spot (or pick it in Account → Season & property). Tennessee's 2026–27 TWRA dates and legal hours are built in. For any other state, add your archery, muzzleloader, gun and turkey season dates (and whether crossbows are allowed in archery season), or tap **Look up dates with AI**, which searches the state agency's regulations and lists its sources. Days closed for your weapon are skipped, gun-season dates drive hunting-pressure scoring, and state scent/bait law notes appear in the wind coach. Always confirm dates in your state's official guide.
- **Bow hunting tips** for whitetail and spring turkey: shot placement, stand and blind setup, calling with a bow, decoys, gear, practice and blood trailing. They're filtered by season phase, your tactics and your experience, and shown under Top sits, in the coach's planning screen, and as rotating tips during a hunt.
- **Alerts** (Account → Alerts, needs an account): a push notification the night before with tomorrow's top sit, and one when a mature or target buck shows up on camera in daylight. On iPhone, add the app to the Home Screen first (iOS 16.4+).

## Map (Forecast tab)

- **Satellite** (Esri World Imagery) or **topo** (USGS) map of your hunting spot.
- **Wind by hour:** slide through the next 48 hours. A wind badge shows direction and speed, and each stand shows its **scent cone**: wider when the wind is light or gusty, longer when it's strong. Cones are orange when the wind works for that stand and red when it doesn't, and pins are outlined green or red. The hour's Huntability score is shown too.
- **Drop stands and blinds:** tap **+ Stand / blind**, then tap the map. Name it, choose tree stand or ground blind, and set the direction it faces; the best winds are worked out for you. **Drag** a pin to move it, or **tap** it to edit or delete. Stands saved without a location can be placed at the crosshair.
- Trail cameras with locations appear too, and 📍 shows where you are.
- **◎ Range rings** around your stands for your weapon (e.g. 20/30 yd compound, 10/15/18 yd longbow, 100/200/250 yd rifle, 20/30/40 yd turkey shotgun); your longest shot is the yellow ring. **📏 Measure:** tap two points for yards and direction.
- **Offline topo:** **⬇ Save topo map for offline** stores the USGS topo map about a mile around your spot; with no signal the map opens on topo from the phone.
- **Turkey scouting:** mark roost trees 🌲, gobbles heard 📣 (where you were listening plus the direction), strut zones 🦃 and dusting/feeding areas 🪶. Two gobbles from different spots are triangulated into a **likely roost**. Turkey Top sits favor setups 80–300 yards from a roost for fly-down, strut zones late morning, and dusting areas in the afternoon, and the live coach uses the nearest roost.
- **Mark key spots:** scrapes, rubs, beds, food, trails, crossings, water, parking and more. Tap one to add a note, or drag it to move it.
- **🩸 Track a shot** (shot recovery), step by step, using GPS (📍 Here) or by tapping the map:
  - where you shot from, and where the animal stood (the shot distance is shown in yards)
  - the direction it ran: tap the map or pick N/NE/E…, drawn as a yellow arrow
  - the arrow or bolt
  - each blood spot (heavy, steady or drops), connected as a red trail with its total yardage
  - last blood, and recovered
- **Wait timer:** pick what the arrow showed (heart, lungs, liver, gut, muscle) and it shows when to start tracking (30 minutes for a heart hit, 3–4 hours for liver, 8–12 hours for gut). The next steps update as you go, including a widening-loop search if you lose the trail. Past shots are kept.

## Automatic rut timing

Pre-rut, seeking & chasing, peak breeding, post-rut and second-rut dates are set automatically. The app looks up your state and region from your location (BigDataCloud's free reverse geocoder) and uses average peak-breeding dates from state wildlife agency breeding studies and published summaries (`src/lib/rut.ts`):
- regional splits where the rut varies within a state (Tennessee west, middle and east; Alabama and Mississippi breeding maps; Texas, Arkansas, Louisiana, Florida and others)
- a latitude estimate elsewhere

The source and confidence are shown, and you can still enter your own local peak date in Account.

## Wind & scent coach (Hunt tab)

- **Live wind** at your spot or your GPS location (Open-Meteo current conditions, refreshed every 10 minutes; the hourly forecast is used offline).
- **Phone compass dial:** hold the phone flat and point it where you're looking. The dial turns with you and shows:
  - the wind
  - your scent cone, wider when the wind is light, gusty or shifting
  - the upwind zone deer can safely come from
  - your nearby stands

  It also tells you how far to turn to face into the wind.
- Which way to hunt, how to walk in, thermals for the time of day (falling, switching or rising) and your stand's terrain, and which of your stands work on this wind.
- **Scent control tips and tricks** (home, getting there, on stand, reading the wind, gear), plus **scent and bait laws** for your state. Tennessee's reported natural-urine ban and its new 2026 Deer Bait Privilege License rules are included, with links to confirm.

## Harvest celebration & meat care

Logging a harvest (the coach's **Harvest!** button, ending a hunt with a buck, doe or tom, or **Recovered** in shot tracking) shows a confetti burst (skipped when the phone's reduce-motion setting is on) and a **take-care-of-the-meat checklist**:
- **Right now:** tag and check in, photos, field dressing (or breasting out a turkey).
- **Within a few hours:** how fast to cool it for the current temperature (1–2 hours on warm days, hang overnight only if it stays 34–40°F), keeping meat clean and dry, and CWD carcass-transport rules.
- **Processing:** aging, butchering, trimming, and freezing.

## Season recap (Hunt → Log)

- **Totals:** sits, hours, animals seen and seen per hour, the bucks/does/fawns (or toms/hens) tally, harvests and misses.
- **Patterns:** a stand table (🏆 best stand by deer seen per hour), morning vs. evening, and your best week.
- **Forecast check:** how Huntability 7+ days compared with lower days on your property.
- **Cameras and shots:** trail-cam totals with mature-buck daylight visits and your most-seen buck, and shots tracked or recovered.
- **📤 Share recap** copies or shares a text summary.
- Deer seasons run July–June; spring turkey seasons are their own recap. Pick past seasons from the menu.

## Partner sharing

- **Invite:** Account → Hunting places → **Share** creates an invite code and link for one of your places (valid 14 days). A partner signs in and enters the code under **Join a partner's place**, or just opens the link.
- **What partners can do:** see that place, its stands and blinds, map marks (scrapes, roosts, blood trails) and shot tracks, and add or edit stands and marks there.
- **Who's sitting where:** stands a partner is sitting in right now show **🔴 Partner here** in the Hunt stand picker, the live switcher, the map and Top sits.
- **Kept private:** trail-cam photos, bucks, your hunt log and settings.
- **Control:** only the owner can rename or move the place or remove partners. A partner can **Leave** at any time.
- **Security:** enforced in the database with row-level security. Nobody can add stands, marks or hunts to a place they don't own or belong to.

## Real-time hunting coach (Hunt tab)

Start a hunt when you reach your stand, and the coach updates every 20 seconds until you walk out:
- **Phase-by-phase guidance** for deer (prep, walk-in, settling in, morning prime, midday, evening, last light, walk-out) and spring or fall turkey (roost, fly-down, strut zone, late morning, afternoon, fly-up).
- **Calling plan with a timer**, matched to the rut or gobbling phase (rattling, grunts, bleats, tree yelps, cackles, cutting), how often to call, and what to do when a buck or tom hangs up. Tap **I just called** to reset the timer.
- **Stand advice:** ranks your stands for the live wind and keeps your scent off your target buck's camera area. It warns ahead of a wind shift and suggests where and when to move.
- **Approach route, thermals, scent control, attractants and decoys** (with legality reminders), and safety.
- **One-tap logging** (saw does, buck, target, hung up, bumped, gobble, harvest) that changes the advice, saved as a hunt log.
- **Keep screen on** and a **red low-light mode** for the stand. **Ask the coach** (an AI chat) is part of the optional AI upgrade.

### Works without cell service
- The app itself is saved on the phone (service worker). It opens with no signal, and with one bar it gives up on the network after a few seconds and uses the saved copy.
- The 16-day hourly forecast, your stands, cameras, deer, and settings are kept on the phone, so the coach, calling timer, stand and wind advice, and hunt log all work offline.
- Anything logged without signal is queued on the phone and syncs to your account automatically when service returns. Repeated edits collapse into one, and nothing is dropped if your login expired in the woods.
- The Hunt tab's **Ready for no service?** checklist confirms that the app, forecast, and your data are saved before you head out. **Ask the coach** (AI) is the only part that needs signal.

## What goes into the prediction

**Hourly Huntability:** time of day around sunrise and sunset, solunar periods and moon phase (including a bright moon setting at dawn), barometric pressure and its trend, temperature against the historical normal and day-to-day drops, cold fronts, wind speed, **gusty or shifting (swirling) wind**, rain, **fresh snow and snow cover**, **fog and heavy overcast** (which stretch morning movement), rut or gobbling phase (with your local dates), **gun-season pressure** (opening days, the rest of the season, public-land weekends), and your **legal shooting minutes**.

**Stand choice (coach and recommendations):** the wind against the direction each stand faces, keeping scent off your target buck's camera and **out of the bedding area**, your **walk-in route**, **how recently the stand was hunted**, **the food nearby** weighted by season, time of day and cold, **terrain thermals** (ridge, hillside, bottom), **the stand's camera activity trend**, and **deer seen per hour from your hunt log**.

**Coaching:** calling adjusted for **deer numbers and buck-to-doe ratio**, turkey setups from **where birds roost**, plus pressure, snow, and fog tips.

## Accounts, trail cameras & target bucks

- **1–10 Huntability** scores, hour by hour and per day, in the style of HuntWise's HuntCast. 8 or higher is a great time to hunt.
- **Personal accounts** (Supabase): saved hunting places, stands and blinds with their good winds, trail cameras, and deer profiles, synced across devices. Each user can only see their own data, enforced by row-level security in `supabase/schema.sql`.
- **Trail cam log** (free): add photos saved from the Browning **Strike Force Wireless** app and tag which buck is in each.
- **AI upgrade** (optional, paid per photo through your own Anthropic account): **Basic** (Claude Haiku) sorts photos and reads the date and time stamp. **Pro** (Claude Opus) also matches bucks against your known deer and flags new bucks. The API key stays in a Supabase Edge Function, and you confirm every suggestion.
- **Compare spots with area harvest data**: for each hunting spot, add last season's county harvest (deer taken, bucks vs. does, county size, trend, big-buck reputation, and CWD/EHD news) by hand or with the AI lookup, which searches state agency reports and news and lists its sources. More deer per square mile, a rising harvest, and big bucks raise a spot's scores by up to 15%; a die-off or falling harvest lowers them. The day's weather still decides most of the score.
- **Target bucks**: for each deer, the app looks up the actual weather at every sighting, learns his pattern (time of day, wind, pressure trend, temperature change, moon, and favorite cameras), compares it with what conditions were common over the same period, then ranks upcoming forecast windows. Each window comes with a stand that suits the wind and keeps your scent off his camera area.

Setup steps for accounts and AI: **[SETUP.md](SETUP.md)**. Without them the app runs in device-only mode.

## Running it

```bash
npm install
npm run dev       # local dev server
npm test          # scoring/astronomy unit tests
npm run build     # production build in dist/ (static files, host anywhere)
```

Location uses the browser's geolocation, which requires HTTPS (or localhost). You can also search for a town.
The last forecast is cached on the device, so the app still opens with weak or no signal in the field.

## Project layout

```
src/lib/astro.ts      sun times, moon phase, moonrise/set & transits, solunar periods
src/lib/weather.ts    Open-Meteo forecast + historical normals
src/lib/season.ts     rut phases, turkey breeding phases
src/lib/scoring.ts    hourly scoring model for both species
src/lib/forecast.ts   builds days, best windows, highlights, rankings
src/lib/patterns.ts   learns a deer's pattern from sightings; target-buck recommendations
src/lib/history.ts    past hourly weather for each sighting
src/lib/photos.ts     trail-cam photo import (EXIF time, resize, AI identify)
src/lib/data/         accounts and storage (Supabase or on-device)
supabase/             database schema and the identify-deer Edge Function
src/components/       React UI
```

## Disclaimer
Legal shooting hours shown are typical defaults (deer: 30 min before sunrise to 30 min after sunset; turkey: to sunset). Always check your state's regulations and season dates.

## Live site

The app is published automatically to GitHub Pages at
**https://jfulton517.github.io/Hunting-App/** every time `main` changes
(see `.github/workflows/deploy.yml`).
