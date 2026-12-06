import { useCallback, useEffect, useMemo, useState } from "react";
import {
  describeWeather,
  findWeatherAlert,
  getForecast,
  searchCities,
} from "./services/weather";
import {
  getNotificationPermission,
  sendWeatherNotification,
} from "./services/notifications";
import { askWeatherAssistant } from "./services/gemini";

const DEFAULT_LOCATION = {
  name: "London",
  country: "United Kingdom",
  latitude: 51.5072,
  longitude: -0.1276,
  timezone: "Europe/London",
};

const storedLocation = () => {
  try {
    const saved = localStorage.getItem("weatherwise-location");
    return saved ? JSON.parse(saved) : DEFAULT_LOCATION;
  } catch {
    return DEFAULT_LOCATION;
  }
};

function WeatherIcon({ code, isDay = true, large = false }) {
  const icon = code === 0 ? (isDay ? "☀️" : "🌙")
    : code <= 2 ? (isDay ? "🌤️" : "☁️")
      : code === 3 ? "☁️"
        : code === 45 || code === 48 ? "🌫️"
          : code >= 95 ? "⛈️"
            : code >= 71 ? "❄️"
              : code >= 51 ? "🌧️"
                : "🌦️";
  return <span className={large ? "weather-icon weather-icon-large" : "weather-icon"} aria-hidden="true">{icon}</span>;
}

function formatDay(value, options = { weekday: "short" }) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(`${value}T12:00:00`));
}

function App() {
  const [location, setLocation] = useState(storedLocation);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [unit, setUnit] = useState(() => localStorage.getItem("weatherwise-unit") || "C");
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    () => localStorage.getItem("weatherwise-notifications") === "on",
  );
  const [notificationError, setNotificationError] = useState("");
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("weatherwise-gemini-key") || "");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [now, setNow] = useState(new Date());

  const temperature = useCallback((value) => (
    unit === "F" ? Math.round((value * 9) / 5 + 32) : Math.round(value)
  ), [unit]);

  const loadWeather = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    setWeatherError("");
    try {
      const forecast = await getForecast(location);
      setWeather(forecast);
      if (notificationsEnabled) {
        const alert = findWeatherAlert(forecast);
        if (alert) {
          const alertKey = `weatherwise-alert:${location.latitude}:${alert.key}`;
          if (localStorage.getItem(alertKey) !== "sent") {
            try {
              await sendWeatherNotification(alert.title, alert.message);
              localStorage.setItem(alertKey, "sent");
              setNotificationError("");
            } catch (error) {
              setNotificationError(error.message || "Could not show the weather alert.");
            }
          }
        }
      }
    } catch (error) {
      setWeatherError(error.message || "Could not load the forecast. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location, notificationsEnabled]);

  useEffect(() => {
    localStorage.setItem("weatherwise-location", JSON.stringify(location));
    setLoading(true);
    loadWeather();
    const timer = window.setInterval(() => loadWeather(), 15 * 60 * 1000);
    const handleOnline = () => loadWeather(true);
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", handleOnline);
    };
  }, [location, loadWeather]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    localStorage.setItem("weatherwise-unit", unit);
  }, [unit]);

  const current = weather?.current;
  const daily = weather?.daily;
  const hourly = weather?.hourly;
  const hourlyStart = hourly?.time && current?.time
    ? Math.max(0, hourly.time.findIndex((time) => time >= current.time))
    : 0;
  const currentDescription = current ? describeWeather(current.weather_code) : "";

  const todayLabel = useMemo(() => new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now), [now]);

  async function handleSearch(event) {
    event.preventDefault();
    const text = query.trim();
    if (!text) {
      setSearchError("Enter a city or town to search.");
      return;
    }
    setSearching(true);
    setSearchError("");
    setCities([]);
    try {
      const results = await searchCities(text);
      if (!results.length) {
        setSearchError("No matching places found. Try another city name.");
      } else {
        setCities(results);
      }
    } catch (error) {
      setSearchError(error.message || "City search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function chooseCity(city) {
    setLocation(city);
    setQuery("");
    setCities([]);
    setSearchError("");
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setWeatherError("Location access is not available in this browser.");
      return;
    }
    setWeatherError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({
          name: "My location",
          country: "",
          latitude: coords.latitude,
          longitude: coords.longitude,
          timezone: "auto",
        });
      },
      (error) => {
        setWeatherError(error.message || "Location permission was denied.");
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function toggleNotifications() {
    setNotificationError("");
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      localStorage.setItem("weatherwise-notifications", "off");
      return;
    }
    try {
      const permission = await getNotificationPermission();
      if (permission !== "granted") {
        throw new Error("Notification permission was not granted. Change it in your device or browser settings.");
      }
      setNotificationsEnabled(true);
      localStorage.setItem("weatherwise-notifications", "on");
      await sendWeatherNotification("Weather alerts are on", "We'll let you know when notable weather is on the way.");
    } catch (error) {
      setNotificationError(error.message || "Could not enable notifications.");
    }
  }

  async function handleAsk(event) {
    event.preventDefault();
    if (!question.trim()) return;
    if (!apiKey.trim()) {
      setAssistantError("Add your Gemini API key in Settings to use the weather assistant.");
      setShowSettings(true);
      return;
    }
    setAssistantLoading(true);
    setAssistantError("");
    setAnswer("");
    try {
      const result = await askWeatherAssistant({
        apiKey: apiKey.trim(),
        question: question.trim(),
        location,
        weather,
        unit,
      });
      setAnswer(result);
      setQuestion("");
    } catch (error) {
      setAssistantError(error.message || "The assistant could not answer. Please try again.");
    } finally {
      setAssistantLoading(false);
    }
  }

  function saveApiKey(value) {
    setApiKey(value);
    if (value) localStorage.setItem("weatherwise-gemini-key", value);
    else localStorage.removeItem("weatherwise-gemini-key");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Weatherwise home">
          <span className="brand-mark">W</span>
          <span>weatherwise<span className="brand-dot">.</span></span>
        </a>
        <div className="topbar-actions">
          <button className="icon-button" onClick={toggleNotifications} aria-label={notificationsEnabled ? "Turn off weather alerts" : "Turn on weather alerts"} title="Weather alerts">
            {notificationsEnabled ? "🔔" : "♧"}
          </button>
          <button className="settings-button" onClick={() => setShowSettings(true)}>
            <span className="settings-glyph">⚙</span><span>Settings</span>
          </button>
        </div>
      </header>

      <main className="main-content">
        <section className="intro-row">
          <div>
            <div className="eyebrow"><span className="live-dot" /> LIVE WEATHER</div>
            <h1>Your day,<br /><span>in the forecast.</span></h1>
          </div>
          <div className="date-chip">{todayLabel}</div>
        </section>

        <section className="search-panel" aria-label="Find a location">
          <form className="search-form" onSubmit={handleSearch}>
            <span className="search-glyph" aria-hidden="true">⌕</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search any city..."
              aria-label="Search any city"
            />
            <button type="button" className="locate-button" onClick={useMyLocation} title="Use my location" aria-label="Use my location">◎</button>
            <button className="search-button" type="submit" disabled={searching}>{searching ? "Searching..." : "Search"}</button>
          </form>
          {searchError && <p className="inline-error">{searchError}</p>}
          {cities.length > 0 && (
            <div className="city-results">
              {cities.map((city) => (
                <button key={`${city.latitude}-${city.longitude}`} onClick={() => chooseCity(city)}>
                  <span>{city.name}{city.admin1 ? `, ${city.admin1}` : ""}</span>
                  <span className="result-country">{city.country}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {weatherError && <div className="error-banner" role="alert">{weatherError}<button onClick={() => loadWeather(true)}>Retry</button></div>}

        <section className="dashboard-grid">
          <div className="weather-column">
            <article className="current-card">
              <div className="current-card-top">
                <div>
                  <div className="location-label"><span className="pin">⌖</span> {location.name}{location.country ? `, ${location.country}` : ""}</div>
                  <div className="weather-summary">{currentDescription || "Fetching your forecast"}</div>
                </div>
                <div className="unit-toggle" role="group" aria-label="Temperature units">
                  <button className={unit === "C" ? "selected" : ""} onClick={() => setUnit("C")}>°C</button>
                  <button className={unit === "F" ? "selected" : ""} onClick={() => setUnit("F")}>°F</button>
                </div>
              </div>
              {loading && !current ? (
                <div className="loading-state"><span className="spinner" /> Loading forecast...</div>
              ) : current ? (
                <>
                  <div className="current-main">
                    <div className="temperature">{temperature(current.temperature_2m)}<span>°</span></div>
                    <WeatherIcon code={current.weather_code} isDay={current.is_day === 1} large />
                  </div>
                  <div className="feels-like">Feels like {temperature(current.apparent_temperature)}°</div>
                  <div className="weather-stats">
                    <div className="stat"><span className="stat-icon">💧</span><div><span className="stat-label">Humidity</span><strong>{current.relative_humidity_2m}%</strong></div></div>
                    <div className="stat"><span className="stat-icon">↗</span><div><span className="stat-label">Wind</span><strong>{Math.round(unit === "F" ? current.wind_speed_10m * 0.621371 : current.wind_speed_10m)} {unit === "F" ? "mph" : "km/h"}</strong></div></div>
                    <div className="stat"><span className="stat-icon">☔</span><div><span className="stat-label">Rain today</span><strong>{daily?.precipitation_sum?.[0] ?? 0} mm</strong></div></div>
                  </div>
                  <div className="data-footer">
                    <span>Updated {weather?.current?.time ? new Date(weather.current.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "just now"}</span>
                    <button className="refresh-button" onClick={() => loadWeather(true)} disabled={refreshing} aria-label="Refresh weather">↻ {refreshing ? "Updating" : "Refresh"}</button>
                  </div>
                </>
              ) : (
                <div className="loading-state">No forecast available yet.</div>
              )}
            </article>

            <article className="forecast-card">
              <div className="section-heading">
                <div><span className="section-kicker">THE NEXT FEW HOURS</span><h2>Hourly forecast</h2></div>
                <span className="subtle-label">Next 24 hours</span>
              </div>
              <div className="hourly-list">
                {hourly?.time?.slice(hourlyStart, hourlyStart + 24).filter((_, index) => index % 3 === 0).map((time, index) => {
                  const hourIndex = hourlyStart + index * 3;
                  const hour = time.slice(11, 16);
                  return (
                    <div className="hour-item" key={time}>
                      <span className="hour-time">{index === 0 ? "Now" : hour}</span>
                      <WeatherIcon code={hourly.weather_code[hourIndex]} />
                      <strong>{temperature(hourly.temperature_2m[hourIndex])}°</strong>
                      <span className="hour-rain">{hourly.precipitation_probability[hourIndex]}% rain</span>
                    </div>
                  );
                })}
                {!hourly && <div className="loading-state">Hourly forecast will appear here.</div>}
              </div>
            </article>

            <article className="forecast-card weekly-card">
              <div className="section-heading">
                <div><span className="section-kicker">PLAN AHEAD</span><h2>5-day outlook</h2></div>
              </div>
              <div className="daily-list">
                {daily?.time?.slice(0, 5).map((day, index) => (
                  <div className="day-row" key={day}>
                    <span className="day-name">{index === 0 ? "Today" : formatDay(day)}</span>
                    <WeatherIcon code={daily.weather_code[index]} />
                    <span className="day-condition">{describeWeather(daily.weather_code[index])}</span>
                    <div className="day-range"><span>{temperature(daily.temperature_2m_max[index])}°</span><span>{temperature(daily.temperature_2m_min[index])}°</span></div>
                  </div>
                ))}
                {!daily && <div className="loading-state">Your outlook is on its way.</div>}
              </div>
            </article>
          </div>

          <aside className="side-column">
            <article className="assistant-card">
              <div className="assistant-header">
                <div className="assistant-mark">✳</div>
                <div><span className="section-kicker">YOUR WEATHER GUIDE</span><h2>Ask Gemini</h2></div>
              </div>
              <p className="assistant-copy">Get a little help planning around the weather. Ask about what to wear, when to head out, or what the forecast means.</p>
              <div className="suggestion-list">
                {["What should I wear today?", "Is this weekend good for a walk?"].map((suggestion) => (
                  <button className="suggestion" key={suggestion} onClick={() => setQuestion(suggestion)}>{suggestion}<span>↗</span></button>
                ))}
              </div>
              <form className="assistant-form" onSubmit={handleAsk}>
                <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a weather question..." aria-label="Ask Gemini a weather question" />
                <button type="submit" disabled={assistantLoading} aria-label="Send question">{assistantLoading ? "…" : "↑"}</button>
              </form>
              {assistantLoading && <p className="assistant-status">Thinking about the forecast...</p>}
              {assistantError && <p className="inline-error">{assistantError}</p>}
              {answer && <div className="assistant-answer">{answer}</div>}
              <button className="assistant-settings-link" onClick={() => setShowSettings(true)}>
                {apiKey ? "Gemini connected · Manage key" : "Connect your Gemini API key"} <span>→</span>
              </button>
            </article>

            <article className="alerts-card">
              <div className="alerts-top">
                <span className="alert-icon">⌁</span>
                <span className={`alert-status ${notificationsEnabled ? "active" : ""}`}>{notificationsEnabled ? "ON" : "OFF"}</span>
              </div>
              <h2>Weather alerts</h2>
              <p>Get a heads-up for thunderstorms, heavy rain, or snow while the app is open.</p>
              {notificationError && <p className="inline-error">{notificationError}</p>}
              <button className={notificationsEnabled ? "alerts-button enabled" : "alerts-button"} onClick={toggleNotifications}>
                {notificationsEnabled ? "Turn alerts off" : "Enable alerts"} <span>{notificationsEnabled ? "✓" : "→"}</span>
              </button>
            </article>

            <div className="source-note"><span className="source-dot" /> Forecast data by Open-Meteo</div>
          </aside>
        </section>
      </main>

      {showSettings && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSettings(false); }}>
          <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <button className="modal-close" onClick={() => setShowSettings(false)} aria-label="Close settings">×</button>
            <span className="section-kicker">PREFERENCES</span>
            <h2 id="settings-title">Settings</h2>
            <label className="settings-label" htmlFor="gemini-key">Gemini API key</label>
            <p className="settings-help">Your key is stored on this device and sent directly to Google when you ask a question. It is not sent to Weatherwise.</p>
            <input id="gemini-key" className="settings-input" type="password" autoComplete="off" value={apiKey} onChange={(event) => saveApiKey(event.target.value)} placeholder="Paste your Gemini API key" />
            <div className="settings-warning">For personal use. Do not enter a key on a shared device.</div>
            <button className="search-button modal-done" onClick={() => setShowSettings(false)}>Done</button>
          </section>
        </div>
      )}
      <footer className="page-footer">Made for wherever the day takes you <span>✳</span></footer>
    </div>
  );
}

export default App;
