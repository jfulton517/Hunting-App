import { camerasForPlace, homeFor, standsForPlace } from './lib/placeStands';
import { useDesktop } from './lib/useDesktop';
import { IconAccount, IconBuck, IconChevron, IconForecast, IconHunt, IconLearn, IconRefresh, IconScout, IconTrailCam, IconTurkey, IconWaypoint } from './components/Icons';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AlertScheduler } from './components/AlertScheduler';
import { InviteSync } from './components/InviteSync';
import { Notifications } from './components/Notifications';
import { daylightBuckAlerts, goodDayAlerts } from './lib/alerts';
import { toNotifications, type NotifItem } from './lib/notifications';
import { rsvpNotifications } from './lib/invites';
import { fetchRsvps } from './lib/inviteSync';
import { sunDay } from './lib/astro';
import { HarvestCelebration } from './components/HarvestCelebration';
import { AuthScreen, NewPasswordForm } from './components/AuthScreen';
import { BestDays } from './components/BestDays';
import { DayDetail } from './components/DayDetail';
import { HeadsUp } from './components/HeadsUp';
import { DayStrip } from './components/DayStrip';
import { LocationPicker } from './components/LocationPicker';
import { TopSits } from './components/TopSits';
import { DataProvider, useData } from './lib/data/store';
import { newId } from './lib/data/types';
import { bestDays, buildForecast } from './lib/forecast';
import type { Place } from './lib/location';
import { load, save } from './lib/storage';
import { useOnline } from './lib/useOnline';
import { prefsFromSettings } from './lib/prefs';
import { formatTime } from './lib/time';
import { useRut } from './lib/useRut';
import { useRegion } from './lib/geoState';
import { ALL_STATES, stateSettings } from './lib/regs';
import { acceptInvite, parseInvite } from './lib/sharing';
import type { HourWeather, Normals, WeatherForecast } from './lib/weather';
import { cachedForecast, cachedNormals, forecastFor, normalsFor, placeKey } from './lib/placeWeather';

// Bigger screens load when first opened (and are saved for offline use in the background).
const Account = lazy(() => import('./components/Account').then((m) => ({ default: m.Account })));
const Gobblers = lazy(() => import('./components/Gobblers').then((m) => ({ default: m.Gobblers })));
const Bucks = lazy(() => import('./components/Bucks').then((m) => ({ default: m.Bucks })));
const CompareSpots = lazy(() => import('./components/CompareSpots').then((m) => ({ default: m.CompareSpots })));
const HuntCoach = lazy(() => import('./components/HuntCoach').then((m) => ({ default: m.HuntCoach })));
const MapView = lazy(() => import('./components/MapView').then((m) => ({ default: m.MapView })));
const LandPlan = lazy(() => import('./components/LandPlan').then((m) => ({ default: m.LandPlan })));
const RegionMap = lazy(() => import('./components/RegionMap').then((m) => ({ default: m.RegionMap })));
const Scout = lazy(() => import('./components/Scout').then((m) => ({ default: m.Scout })));
const TrailCam = lazy(() => import('./components/TrailCam').then((m) => ({ default: m.TrailCam })));
const Learn = lazy(() => import('./components/Learn').then((m) => ({ default: m.Learn })));
const Loading = () => <div className="banner">Loading…</div>;

type Tab = 'forecast' | 'scout' | 'hunt' | 'bucks' | 'cam' | 'learn' | 'account';
type ForecastView = 'sits' | 'day' | 'best' | 'compare' | 'map' | 'land';



export default function App() {
  return (
    <DataProvider>
      <Gate />
    </DataProvider>
  );
}

function Gate() {
  const { auth, passwordRecovery, endPasswordRecovery } = useData();
  if (auth === 'loading')
    return (
      <div className="app">
        <div className="banner">Loading…</div>
      </div>
    );
  if (auth === 'signed-out') return <AuthScreen />;
  return (
    <>
      {passwordRecovery && (
        <div className="app">
          <NewPasswordForm
            onDone={() => {
              endPasswordRecovery();
              history.replaceState(null, '', window.location.pathname);
            }}
          />
        </div>
      )}
      <Main />
    </>
  );
}

function useWeather(place: Place | null, reloadTick: number) {
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [normals, setNormals] = useState<Normals | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!place) return;
    const saved = cachedForecast(place);
    setWeather(saved);
    setNormals(cachedNormals(place));
    const ctrl = new AbortController();
    setError(null);
    setLoading(true);
    forecastFor(place, { force: reloadTick > 0, signal: ctrl.signal })
      .then(setWeather)
      .catch((e) => {
        if (e.name === 'AbortError') return;
        setError(
          saved
            ? `Couldn't refresh the weather${navigator.onLine ? '' : ' (no signal)'}, so you're seeing the forecast saved ${new Date(saved.fetchedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
            : `Couldn't load the weather (${e.message}). Showing a sun, moon, and season outlook only.`,
        );
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    normalsFor(place, ctrl.signal)
      .then((n) => n && setNormals(n))
      .catch(() => {});
    return () => ctrl.abort();
  }, [place, reloadTick]);

  return { weather, normals, loading, error };
}

function Main() {
  const { rows, settings, setSettings, save: saveRow, loaded, error: dataError, offline, savedAt, pendingSync } = useData();
  const online = useOnline();
  const [place, setPlace] = useState<Place | null>(() => load<Place | null>('place', null));
  const [tab, setTab] = useState<Tab>('forecast');
  const [view, setView] = useState<ForecastView>('sits');
  const [mapScope, setMapScope] = useState<'land' | 'region'>('land');
  const desktop = useDesktop();
  const [selected, setSelected] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [openDeer, setOpenDeer] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reloadTick, setReloadTick] = useState(0);
  const species = settings.species;

  // Default to the account's primary hunting place when nothing is chosen on this device.
  useEffect(() => {
    if (place || !loaded) return;
    const primary = rows.places.find((p) => p.is_primary) ?? rows.places[0];
    if (primary) setPlace({ lat: primary.lat, lon: primary.lon, name: primary.name, source: 'search' });
  }, [loaded, place, rows.places]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const { weather, normals, loading, error } = useWeather(place, reloadTick);
  const savedPlace = place ? rows.places.find((p) => placeKey(p) === placeKey(place)) : undefined;
  const placeStands = useMemo(() => standsForPlace(rows.stands, savedPlace, place), [rows.stands, savedPlace, place]);
  // File older stands and cameras saved without a property under the property they sit on.
  useEffect(() => {
    if (!loaded || !rows.places.length) return;
    for (const s of rows.stands) {
      const home = homeFor(s, rows.places);
      if (home) void saveRow('stands', { ...s, place_id: home });
    }
    for (const c of rows.cameras) {
      const home = homeFor(c, rows.places);
      if (home) void saveRow('cameras', { ...c, place_id: home });
    }
  }, [loaded, rows.places, rows.stands, rows.cameras, saveRow]);
  // Leave the Land tab when switching to a place you don't manage.
  useEffect(() => {
    if (view === 'land' && !savedPlace?.manager) setView('sits');
  }, [view, savedPlace?.manager]);
  const prefs = useMemo(() => prefsFromSettings(settings, savedPlace?.land), [settings, savedPlace?.land]);
  const rut = useRut(place?.lat ?? null, place?.lon ?? null);
  // Invite links (?join=CODE): join the partner's place once signed in, then reload with it.
  const { auth } = useData();
  const [joinMsg, setJoinMsg] = useState<string | null>(() => {
    const name = sessionStorage.getItem('huntcoach:joined');
    if (name) sessionStorage.removeItem('huntcoach:joined');
    return name ? `You joined ${name}. Its stands, map marks and partners' hunts now show here.` : null;
  });
  useEffect(() => {
    const code = parseInvite(new URLSearchParams(location.search).get('join') ?? '');
    if (!code || auth !== 'signed-in') return;
    acceptInvite(code)
      .then((name) => {
        sessionStorage.setItem('huntcoach:joined', name);
        location.replace(location.pathname);
      })
      .catch((e: Error) => {
        setJoinMsg(e.message);
        history.replaceState(null, '', location.pathname);
      });
  }, [auth]);
  // First time: set the hunter's state from where they hunt (they can change it in Account).
  const region = useRegion(place?.lat ?? null, place?.lon ?? null);
  useEffect(() => {
    if (!loaded || settings.stateCode || !region?.state || !ALL_STATES[region.state]) return;
    setSettings({ ...settings, ...stateSettings(region.state) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, region?.state, settings.stateCode]);

  // This property's own trail-cam sightings, to calibrate the score to what you actually see here.
  const placeSightings = useMemo(() => {
    if (!place) return [];
    const camIds = new Set(camerasForPlace(rows.cameras, savedPlace, place).map((c) => c.id));
    return rows.sightings.filter((s) => s.camera_id == null || camIds.has(s.camera_id));
  }, [rows.sightings, rows.cameras, savedPlace, place]);
  const placeName = savedPlace?.name ?? place?.name ?? 'this spot';
  const forecast = useMemo(() => {
    if (!place) return null;
    return buildForecast({ lat: place.lat, lon: place.lon, species, weather, normals, days: settings.weeks * 7, now, rutPeak: rut.peak, gobblePeak: settings.gobblePeak, prefs, sightings: placeSightings });
  }, [place, species, weather, normals, settings.weeks, rut.peak, settings.gobblePeak, prefs, now, placeSightings]);
  // Target-buck recommendations are always for deer, whichever species the forecast tab shows.
  const deerForecast = useMemo(() => {
    if (!place) return null;
    if (species === 'deer') return forecast;
    return buildForecast({ lat: place.lat, lon: place.lon, species: 'deer', weather, normals, days: 16, now, rutPeak: rut.peak, prefs });
  }, [place, species, forecast, weather, normals, now, rut.peak, prefs]);

  const wxMap = useMemo(() => new Map<number, HourWeather>((weather?.hours ?? []).map((h) => [h.time, h])), [weather]);
  const topKeys = useMemo(() => new Set(forecast ? bestDays(forecast.days.filter((d) => !d.estimated), 3).map((d) => d.key) : []), [forecast]);
  const selectedDay = forecast?.days.find((d) => d.key === selected) ?? forecast?.days[0] ?? null;
  const tz = forecast?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pendingCount = rows.sightings.filter((s) => s.status === 'pending').length;
  // Partner RSVPs ("I'm in"), pulled in for the bell. Refreshes periodically with `now`.
  const [rsvpItems, setRsvpItems] = useState<NotifItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchRsvps()
      .then((r) => !cancelled && setRsvpItems(rsvpNotifications(r)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [now, settings.inviteFeed, settings.inviteEmailWeekly]);
  // In-app notification feed (partner RSVPs, good days coming up, daylight bucks) for the header bell.
  const notifItems = useMemo(() => {
    if (!forecast || !place) return rsvpItems;
    const good = goodDayAlerts(forecast.days, tz, species, placeName, settings.alertTime, now);
    const bucks =
      species === 'deer'
        ? daylightBuckAlerts({
            sightings: rows.sightings,
            deer: rows.deer,
            cameras: rows.cameras,
            stands: placeStands,
            matureAge: settings.matureAge,
            now,
            isDaylight: (t) => {
              const s = sunDay(t, place.lat, place.lon);
              return t >= s.sunrise - 30 * 60_000 && t <= s.sunset + 30 * 60_000;
            },
          })
        : [];
    return toNotifications([...good, ...bucks], rsvpItems);
  }, [forecast, place, tz, species, placeName, settings.alertTime, settings.matureAge, rows.sightings, rows.deer, rows.cameras, placeStands, now, rsvpItems]);
  const huntLive = rows.hunts.some((h) => !h.ended_at);
  const savedHere = place && rows.places.find((p) => placeKey(p) === placeKey(place));

  const pickPlace = (p: Place) => {
    setPlace(p);
    save('place', p);
    setPicking(false);
    setSelected(null);
  };

  if (!place || picking) {
    const saved = rows.places;
    return (
      <div className={`app mode-${species}`}>
        <div className="camo-bg" aria-hidden />
        <div className="status-shield" aria-hidden />
        <header className="app-header">
          <h1 className="brand">
            <IconWaypoint className="logo" size={26} /> HuntCoach
          </h1>
          {place && (
            <button className="btn ghost small" onClick={() => setPicking(false)}>
              Back
            </button>
          )}
        </header>
        {!place && (
          <div className="intro">
            <h2>HuntCoach: whitetail & turkey</h2>
            <p>Hourly 1–10 Huntability scores from weather, wind, barometric pressure, moon phase, solunar periods, and rut or gobbling season. It also ranks the best days up to 8 weeks out and tracks your target bucks on trail cameras.</p>
          </div>
        )}
        {saved.length > 0 && (
          <div className="card">
            <h3>My hunting places</h3>
            {saved.map((p) => {
              const current = !!place && Math.abs(place.lat - p.lat) < 1e-4 && Math.abs(place.lon - p.lon) < 1e-4;
              return (
                <button key={p.id} className={`list-row as-button${current ? ' current' : ''}`} onClick={() => pickPlace({ lat: p.lat, lon: p.lon, name: p.name, source: 'search' })}>
                  <strong>{p.name}</strong>
                  {current && <span className="pill">Current</span>}
                  {p.is_primary && <span className="pill phase">Primary</span>}
                </button>
              );
            })}
          </div>
        )}
        {saved.length > 0 && <h3 className="add-place-head">Add a new place</h3>}
        <LocationPicker onPick={pickPlace} onCancel={place ? () => setPicking(false) : undefined} autoFocus={saved.length === 0 && !!place} />
      </div>
    );
  }

  return (
    <div className={`app with-nav mode-${species}${desktop ? ' desktop' : ''}`}>
      <div className="camo-bg" aria-hidden />
      <div className="status-shield" aria-hidden />
      <aside className="side">
      <header className="app-header">
        <button
          className="place-btn"
          onClick={() => {
            setPicking(true);
            window.scrollTo({ top: 0 });
          }}
          title="Change location"
        >
          <IconWaypoint className="logo" size={26} />
          <span className="place-text">
            <span className="place-name">{place.name}</span>
            <span className="place-grid">
              {Math.abs(place.lat).toFixed(3)}°{place.lat >= 0 ? 'N' : 'S'} {Math.abs(place.lon).toFixed(3)}°{place.lon >= 0 ? 'E' : 'W'}
            </span>
          </span>
          <IconChevron className="place-chev" size={16} />
        </button>
        <div className="header-actions">
          <div className="mode-switch" role="group" aria-label="Hunting for">
            <button className={species === 'deer' ? 'active' : ''} onClick={() => setSettings({ ...settings, species: 'deer' })} aria-pressed={species === 'deer'} title="Whitetail deer">
              <IconBuck size={22} />
              <span>Deer</span>
            </button>
            <button className={species === 'turkey' ? 'active' : ''} onClick={() => setSettings({ ...settings, species: 'turkey' })} aria-pressed={species === 'turkey'} title="Turkey">
              <IconTurkey size={22} />
              <span>Turkey</span>
            </button>
          </div>
          {!savedHere && (
            <button
              className="btn ghost small"
              title="Save as a hunting place"
              onClick={() => saveRow('places', { id: newId(), name: place.name, lat: place.lat, lon: place.lon, is_primary: rows.places.length === 0 })}
            >
              ☆ Save
            </button>
          )}
          <Notifications items={notifItems} />
          <button className="btn ghost icon" onClick={() => setReloadTick((t) => t + 1)} disabled={loading} aria-label="Refresh forecast" title="Refresh">
            <IconRefresh size={20} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>
      <nav className="top-nav" aria-label="Sections">
        {(
          [
            ['forecast', <IconForecast />, 'Forecast'],
            ['scout', <IconScout />, 'Scout'],
            ['hunt', <IconHunt />, 'Hunt'],
            ['bucks', species === 'turkey' ? <IconTurkey /> : <IconBuck />, species === 'turkey' ? 'Gobblers' : 'Bucks'],
            ['cam', <IconTrailCam />, 'Trail Cam'],
            ['learn', <IconLearn />, 'Learn'],
            ['account', <IconAccount />, 'Account'],
          ] as const
        ).map(([key, icon, label]) => (
          <button
            key={key}
            className={tab === key ? 'active' : ''}
            onClick={() => {
              setTab(key);
              window.scrollTo({ top: 0 });
            }}
          >
            <span className="nav-icon">{icon}</span>
            <span>{label}</span>
            {key === 'cam' && pendingCount > 0 && <span className="badge">{pendingCount}</span>}
            {key === 'hunt' && huntLive && <span className="badge live">LIVE</span>}
          </button>
        ))}
      </nav>
      </aside>

      <main className="main">
      <HarvestCelebration tempF={wxMap.get(Math.floor(now / 3600e3) * 3600e3)?.tempF ?? null} />
      {joinMsg && (
        <div className="banner" onClick={() => setJoinMsg(null)}>
          🤝 {joinMsg}
        </div>
      )}
      {dataError && <div className="banner warn">{dataError}</div>}
      {(offline || !online) && (
        <div className="banner offline">
          📵 No signal. Using what's saved on this phone{savedAt ? ` (updated ${new Date(savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })})` : ''}.
          {pendingSync > 0 ? ` ${pendingSync} change${pendingSync === 1 ? '' : 's'} will sync when you have service.` : ' Everything you log is saved and will sync later.'}
        </div>
      )}
      {online && !offline && pendingSync > 0 && <div className="banner">Syncing {pendingSync} change{pendingSync === 1 ? '' : 's'}…</div>}

      {forecast && (settings.alertNightBefore || settings.alertDaylightBuck) && (
        <AlertScheduler species={species} days={forecast.days} wx={wxMap} tz={tz} place={place} prefs={prefs} hasWeather={!!weather} />
      )}
      {forecast && <InviteSync days={forecast.days} species={species} placeName={placeName} />}
      {tab === 'forecast' && (
        <>
          {error && <div className="banner warn">{error}</div>}
          {loading && !weather && <div className="banner">Loading the forecast…</div>}
          {forecast && (
            <>
              <DayStrip
                days={forecast.days}
                tz={tz}
                selected={selectedDay?.key ?? ''}
                topKeys={topKeys}
                onSelect={(k) => {
                  setSelected(k);
                  if (!(desktop && view === 'sits')) setView('day');
                }}
              />
              <HeadsUp
                days={forecast.days}
                tz={tz}
                species={species}
                placeName={placeName}
                sharing={settings.inviteFeed || settings.inviteEmailWeekly}
                onOpenDay={(k) => {
                  setSelected(k);
                  setView('day');
                }}
              />
              <div className="seg tabs">
                <button className={view === 'sits' ? 'active' : ''} onClick={() => setView('sits')}>
                  Sits
                </button>
                <button className={view === 'day' ? 'active' : ''} onClick={() => setView('day')}>
                  Day
                </button>
                <button className={view === 'map' ? 'active' : ''} onClick={() => setView('map')}>
                  Map
                </button>
                <button className={view === 'best' ? 'active' : ''} onClick={() => setView('best')}>
                  Best
                </button>
                <button className={view === 'compare' ? 'active' : ''} onClick={() => setView('compare')}>
                  Spots
                </button>
                {savedPlace?.manager && (
                  <button className={view === 'land' ? 'active' : ''} onClick={() => setView('land')}>
                    Land
                  </button>
                )}
              </div>
              {view === 'land' && savedPlace?.manager && (
                <Suspense fallback={<Loading />}>
                  <LandPlan place={savedPlace} species={species} />
                </Suspense>
              )}
              {view === 'sits' && (
                <div className={desktop ? 'forecast-split' : undefined}>
                  <TopSits
                    species={species}
                    days={forecast.days}
                    wx={wxMap}
                    tz={tz}
                    place={place}
                    prefs={prefs}
                    onOpenDay={(k) => {
                      setSelected(k);
                      if (desktop) return; // the day shows in the side panel
                      setView('day');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                  {desktop && selectedDay && (
                    <div className="day-pane">
                      <DayDetail day={selectedDay} tz={tz} species={species} wx={wxMap} now={now} stands={placeStands} />
                    </div>
                  )}
                </div>
              )}
              {view === 'map' && (
                <>
                  <div className="seg map-scope">
                    <button className={mapScope === 'land' ? 'active' : ''} onClick={() => setMapScope('land')}>
                      My land
                    </button>
                    <button className={mapScope === 'region' ? 'active' : ''} onClick={() => setMapScope('region')}>
                      {species === 'turkey' ? 'Gobbling & public land' : 'Rut & public land'}
                    </button>
                  </div>
                  <Suspense fallback={<Loading />}>
                    {mapScope === 'land' ? <MapView days={forecast.days} wx={wxMap} tz={tz} place={place} /> : <RegionMap place={place} species={species} />}
                  </Suspense>
                </>
              )}
              {view === 'day' && selectedDay && <DayDetail day={selectedDay} tz={tz} species={species} wx={wxMap} now={now} stands={placeStands} />}
              <Suspense fallback={<Loading />}>
              {view === 'compare' && (
                <CompareSpots
                  species={species}
                  onOpen={(p, dayKey) => {
                    setPlace(p);
                    save('place', p);
                    setSelected(dayKey);
                    setView('day');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}
              </Suspense>
              {view === 'best' && (
                <BestDays
                  days={forecast.days}
                  tz={tz}
                  onOpen={(k) => {
                    setSelected(k);
                    setView('day');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}
            </>
          )}
          <footer className="footer small muted">
            {weather && <div>Weather updated {formatTime(weather.fetchedAt, tz)} · Open-Meteo</div>}
            <div>*Legal hours are typical only. Always follow your state's regulations and season dates.</div>
          </footer>
        </>
      )}

<Suspense fallback={<Loading />}>
      {tab === 'bucks' && species === 'turkey' && (
        <Gobblers
          tz={tz}
          place={place}
          onOpenMap={() => {
            setTab('forecast');
            setView('map');
          }}
        />
      )}
      {tab === 'bucks' && species === 'deer' && deerForecast && <Bucks fc={{ days: deerForecast.days, wx: wxMap, tz, place }} openId={openDeer} onOpen={setOpenDeer} />}
      {tab === 'scout' && <Scout place={place} savedPlace={savedPlace} species={species} />}
      {tab === 'hunt' && <HuntCoach fc={forecast ? { days: forecast.days, wx: wxMap, tz, place, fetchedAt: weather?.fetchedAt ?? null } : null} />}
      {tab === 'cam' && <TrailCam tz={tz} place={place} fc={deerForecast ? { days: deerForecast.days, wx: wxMap, tz, place } : null} />}
      {tab === 'learn' && <Learn initialCategory={species === 'turkey' ? 'turkey' : 'deer'} />}
      {tab === 'account' && <Account lat={place.lat} lon={place.lon} />}
      </Suspense>
      </main>
    </div>
  );
}
