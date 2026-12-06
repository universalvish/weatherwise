const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const WEATHER_CODES = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Heavy freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Heavy showers",
  82: "Violent showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm",
};

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather service returned an error (${response.status}). Please try again.`);
  }
  return response.json();
}

export function describeWeather(code) {
  return WEATHER_CODES[code] || "Variable conditions";
}

export async function searchCities(query) {
  const url = new URL(GEOCODING_URL);
  url.searchParams.set("name", query);
  url.searchParams.set("count", "6");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  const result = await fetchJson(url);
  return (result.results || []).map((city) => ({
    name: city.name,
    country: city.country || "",
    admin1: city.admin1 || "",
    latitude: city.latitude,
    longitude: city.longitude,
    timezone: city.timezone || "auto",
  }));
}

export async function getForecast(location) {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("current", [
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "is_day",
    "precipitation",
    "weather_code",
    "wind_speed_10m",
  ].join(","));
  url.searchParams.set("hourly", [
    "temperature_2m",
    "precipitation_probability",
    "precipitation",
    "weather_code",
  ].join(","));
  url.searchParams.set("daily", [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "sunrise",
    "sunset",
    "uv_index_max",
  ].join(","));
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("timezone", location.timezone || "auto");
  url.searchParams.set("forecast_days", "6");
  return fetchJson(url);
}

export function findWeatherAlert(forecast) {
  const currentCode = forecast.current?.weather_code;
  const currentTime = forecast.current?.time;
  const nextHour = forecast.hourly?.time?.findIndex((time) => time >= currentTime);
  const start = nextHour >= 0 ? nextHour : 0;
  const codes = forecast.hourly?.weather_code?.slice(start, start + 3) || [];

  if (currentCode >= 95 || codes.some((code) => code >= 95)) {
    return {
      key: `${currentTime?.slice(0, 10)}-thunder`,
      title: "Thunderstorm expected",
      message: "Thunderstorms are in the forecast nearby. Consider delaying outdoor plans.",
    };
  }

  const probabilities = forecast.hourly?.precipitation_probability?.slice(start, start + 3) || [];
  const precipitation = forecast.hourly?.precipitation?.slice(start, start + 3) || [];
  if (probabilities.some((chance, index) => chance >= 70 && precipitation[index] >= 2)) {
    return {
      key: `${currentTime?.slice(0, 10)}-rain`,
      title: "Heavy rain expected",
      message: "Heavy rain is likely in the next few hours. You may want to bring an umbrella.",
    };
  }

  if ([71, 73, 75, 77, 85, 86].includes(currentCode) || codes.some((code) => [71, 73, 75, 77, 85, 86].includes(code))) {
    return {
      key: `${currentTime?.slice(0, 10)}-snow`,
      title: "Snow expected",
      message: "Snow is in the forecast nearby. Take care if you are travelling.",
    };
  }

  return null;
}
