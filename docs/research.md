# The research behind the hunt score

The hourly hunt score (`src/lib/scoring.ts`) is weighted by published field research on white-tailed
deer and wild turkeys: mostly GPS-collar studies of deer and audio-recorder (ARU) studies of
gobbling. This page lists each finding, what the app does with it, and where it came from. Where
studies disagree, the app leans toward the larger, newer GPS and ARU studies, and it leaves an
effect small when the evidence is weak.

## White-tailed deer

| Finding | What the score does |
|---|---|
| **The moon barely matters.** 48 GPS-collared bucks in Mississippi showed moon phase and position (overhead/underfoot) changed movement by only a few yards an hour. Oklahoma (Webb et al. 2010, 32 deer, 15-minute fixes, 7 years), Penn State and South Carolina collar studies agree. | Moon phase and solunar periods now move the score by only a few percent (they used to be one of the larger inputs). The moon-setting-at-dawn penalty was removed. |
| **The rut is the biggest driver.** Bucks in the rut traveled 100+ yards per hour more and spent about 10% less of the daylight bedded (Mississippi State). Their rut movement peaked about **two hours after sunrise**, with a midday flurry. Males moved ~20% more per day in the rut than after it (Webb 2010). | During seeking/chasing and peak breeding, mid-morning (about 2 h after sunrise) now scores nearly as high as dawn, and the coach says to stay on stand through mid-morning. Rut midday boosts stay. |
| **Weekend hunting pressure.** In Alabama GPS-collar research (Wiskirchen, Auburn), daylight movement fell about 17% from Friday to Sunday, and the drop lasted until Wednesday. Thursday and Friday had the most daylight movement. Nighttime movement didn't change. | During any open deer season (the hunter's dates or the built-in state dates), each day gets a day-of-week factor: Thu/Fri 1.0, Sat 0.97, Sun 0.85, Mon 0.87, Tue 0.90, Wed 0.95. Full strength on public land, about 60% on private land, and lighter outside gun season. |
| **Deer don't go fully nocturnal under pressure.** Penn State found hunted deer stay crepuscular, most active about 6–8 AM and 5–7 PM, but move less overall. In Alabama, does used areas near stands less at midday after the stands were hunted. | Hunting pressure now costs more at midday than at dawn and dusk. The gun-season advice no longer says mature deer "go nocturnal." The opening-day midday bump is smaller. |
| **Weather matters most outside the peaks.** Responses to weather were weaker than daily rhythms and showed up mostly at non-peak times (Goethlich 2019, South Carolina; Webb 2010). | At dawn and dusk peaks, so-so weather is pulled partway toward neutral. Severe weather (storms, gales) still counts fully. |
| **Temperature relative to normal is the most consistent weather signal.** Mississippi State found a small rise in daylight buck movement below about 40°F, and cooler-than-normal days help. | Temperature, compared with the area's normal for the date, is now the largest weather weight (37%). The barometer dropped to 14%. |
| **Fronts are not a sure trigger.** Penn State collared deer showed no reliable change before, during or after fronts, and didn't feed ahead of winter storms. | Rapidly falling pressure no longer scores as a feeding bonus for deer. The post-cold-front bonus was halved, with wording that says fronts can help but aren't guaranteed. |
| **No dependable wind threshold.** Mississippi DWFP's summary of the GPS research says no wind speed reliably shuts deer down. In Oklahoma light winds were best and movement fell sharply at 15–19 mph. | Breezes up to 12 mph score fully and 12–18 mph only slightly lower. Strong wind (19–24 mph) is moderate, and gales (25+) still count as severe. Swirling wind is still flagged for scent. |
| **Rain.** Penn State bucks traveled about 0.4 mile less a day in rain; does didn't change. Light rain doesn't stop movement. | Light rain stays mild; steady and heavy rain still cut the score. |

## Wild turkeys (spring)

| Finding | What the score does |
|---|---|
| **When they gobble.** Gobbling is highest from 30 minutes before sunrise to about 2½ hours after, with roughly 70–75% in the first hour around sunrise (Wightman et al. 2022; South Carolina chronology). | The morning curve is flat-topped from 30 min before sunrise to 1 h after, then tapers to about 2½ hours. |
| **Wind.** Gobbling fell most once wind passed ~10 km/h (about 6 mph) (Wightman et al. 2022). | Full wind score only up to 6 mph; 7–10 mph is now 0.7 (was 0.85). |
| **Rain is the biggest suppressor**, cutting gobbling about in half. | Morning rain in spring applies an extra 20% cut on top of the weather average, with a note to hunt open fields once it lets up. |
| **Heat lowers gobbling; rising pressure raises it** (Wightman et al. 2022). | Cool mornings (32–55°F) score best and warm mornings taper down. The barometer weight rose to 20%, and a rising barometer says so. |
| **Cloud cover** has only older support (a 1973 South Carolina study). | Sky weight lowered to 10% and overcast is penalized less. |
| **Gobbling peaks when hens start laying**, about 10 days before mean incubation, and not when incubation starts (Chamberlain lab, Georgia/South Carolina). | Phase notes explain the laying peak. The nesting phase no longer gets an above-normal multiplier. |
| **Hunting pressure quiets gobbling** more than anything else, and gobbling peaks were greater outside the season (Wightman et al. 2019; Georgia). Gobblers didn't move less on hunted days (Gross & Chamberlain 2015, Louisiana). Hunters bunch near roads and parking, with 75% of activity on under 10% of the land. | During the spring season the score drops about 6% on private land and 10% on public land, and 16% on public-land weekends, with advice to call softly and walk farther in. |

## Season-aware emphasis: what matters changes through the season (`deerActivity`, `scoreHour`)

Early- and late-season whitetails are food-driven and move most in the afternoon — they feed at night and bed early, then get up to feed before dark. During the rut, bucks are on their feet at first light regardless of weather, and daylight movement is driven by breeding, not conditions. The model now reflects both:

| Finding | Change |
| --- | --- |
| **Late/early season leans to the afternoon; the rut favors first light.** The "October lull" and late-season feeding patterns both push daylight movement toward evening; rut mornings are the exception. | A per-phase dawn/dusk balance (`phaseAmPm`) scales the morning and evening peaks: late season weights the morning 0.72× and the evening 1.12×, early season 0.85×/1.0×, post-rut 0.9×/1.05×, and the rut phases 1.0×/1.0× (first light preserved). This corrects a case where a cold, calm **late-December morning** scored like a rut morning even though late-season mornings hunt slow. |
| **Weather matters more when movement is weather-driven (food phases) and less in the rut.** Cold and cold fronts trigger late-season feeding; rut bucks move in almost any weather. | The deer weather sub-weights now shift by phase. Food-driven early/late season: temperature **0.48**, precip 0.24, wind 0.16, barometer 0.12. Rut (seeking/peak): temperature 0.30, precip 0.33, wind 0.22, barometer 0.15 (timing dominates, and the peak lift already de-emphasizes weather at dawn/dusk). Other phases keep the baseline 0.37/0.29/0.20/0.14. |

## Other changes
- Scores above 80 now bend toward 100 instead of capping at it. The best days still rank by weather, so a calm peak-gobbling morning beats a breezy one, instead of both showing 10.0.

## Sources
- Penn State: How deer respond to changes in moon phase and weather. https://www.psu.edu/news/research/story/research-focus-how-deer-respond-changes-moon-phase-weather
- Penn State Deer-Forest Study: deer and hunting pressure. https://www.deer.psu.edu/?p=4607
- Penn State Deer-Forest Study: Cold, wet winds of change. https://www.deer.psu.edu/cold-wet-winds-of-change/
- Mississippi State University Extension: Lunar Legends, Does the Moon Influence Buck Activity? https://extension.msstate.edu/publications/lunar-legends-does-the-moon-influence-buck-activity (PDF: https://extension.msstate.edu/sites/default/files/publications/P4068_Lunar_web.pdf)
- MSU Extension Outdoors: Research sheds light on best times to hunt bucks. https://extension.msstate.edu/news/extension-outdoors/2020/research-sheds-light-best-times-hunt-bucks
- Mississippi DWFP: Weather conditions that influence deer movement. https://www.mdwfp.com/wildlife-hunting/private-lands-program/habitat-and-wildlife-information/weather-conditions-influence-deer-movement
- Realtree summary of Mississippi State rut-movement research. https://realtree.com/deer-hunting/brow-tines-and-backstrap/articles/5-killer-tactics-for-the-southern-rut
- Webb, S. L., et al. 2010. Effects of reproductive phase, moon phase and weather on white-tailed deer movement. *International Journal of Ecology*. https://doaj.org/article/98c06121b2744793be79f44614fcd27f
- Goethlich, J. 2019. M.S. thesis, Auburn University (abiotic factors and deer activity, South Carolina). https://etd.auburn.edu/handle/10415/7077
- Wiskirchen, K., et al. 2022. *Wildlife Research*. https://deerlab.auburn.edu/files/2022/08/2022-Wildlife-Research-Wiskirchen-et-al.-ONLINE-version.pdf
- Wiskirchen, K. M.S. thesis, Auburn University (movement relative to temporal patterns of predation risk). https://etd.auburn.edu/bitstream/handle/10415/5574/Wiskirchen.%20M.S.%20Thesis.%20Survival%20of%20adult%20white-tailed%20deer%20and%20movement%20relative%20to%20temporal%20patterns%20of%20predation%20risk.pdf
- Wightman, P. H., et al. 2022. Gobbling activity and weather. https://pmc.ncbi.nlm.nih.gov/articles/PMC9204850/
- Gobbling chronology of eastern wild turkeys (OSTI). https://www.osti.gov/pages/biblio/1512082
- Hunting and nesting phenology influence gobbling of wild turkeys (LSU). https://repository.lsu.edu/agrnr_pubs/174
- Latitude and daily weather effects on gobbling activity of wild turkeys in Mississippi (USGS). https://www.usgs.gov/publications/latitude-and-daily-weather-effects-gobbling-activity-wild-turkeys-mississippi
- Gross, J. T., et al. 2015. Hunting and movements of male wild turkeys. *Wildlife Society Bulletin*. https://wildlife.onlinelibrary.wiley.com/doi/abs/10.1002/j.2328-5540.2015.tb00395.x
- Movements of wild turkey hunters during spring in Louisiana. https://www.wlf.louisiana.gov/assets/Resources/Publications/Turkey/movements_of_wild_turkey_hunters.pdf
- NWTF: Hunting with a wild turkey researcher. https://www.nwtf.org/content-hub/hunting-with-a-wild-turkey-researcher

Several of these papers could only be read through their abstracts and university or agency summaries. Where summaries gave conflicting numbers (for example how much faster rutting bucks travel), the app uses the direction of the effect and keeps the size moderate.

## Barometric pressure: trend over absolute value

The GPS-collar studies above consistently find that the *absolute* barometer reading is a weak predictor of deer movement; what little signal there is comes from the trend (a steady or rising barometer means settled weather). Weather APIs also report sea-level-adjusted pressure, which shifts with the air mass, so a reading in the high 29s on a cold, clear morning is normal — not a storm. `pressureFactor` therefore weights the 3-hour trend more than the absolute level, treats anything from the mid-29s up as fine, and only scores genuinely low *and falling* pressure (an incoming front) down. A steady or rising barometer is floored so a calm, clear day isn't dragged down by a merely below-average reading. (This corrects a case where a 29.64 inHg steady, clear, 25 °F morning with heavy observed deer movement was scored as "stormy low pressure.")

## Learning from your own trail cameras (`src/lib/calibration.ts`)

The published model is a starting point; every property is different (elevation and station pressure, local food, how deer here respond to cold). When a property has at least ten daylight deer sightings with weather logged, the app learns which barometer-trend and temperature-trend conditions actually produce daylight movement there (reusing the per-deer pattern code in `patterns.ts`) and nudges the Huntability score toward that. The nudge is capped at ±12%, applies only to legal daylight hours, and is shown to the hunter as a "Your activity" factor with a plain-language reason, so the score stays explainable and can't be swung by one photo.
