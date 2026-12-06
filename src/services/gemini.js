export async function askWeatherAssistant({ apiKey, question, location, weather, unit }) {
  if (!apiKey) {
    throw new Error("A Gemini API key is required.");
  }

  const current = weather?.current;
  const context = current
    ? `Current conditions for ${location.name}: ${Math.round(unit === "F" ? (current.temperature_2m * 9) / 5 + 32 : current.temperature_2m)}°${unit}, ${current.relative_humidity_2m}% humidity, ${Math.round(unit === "F" ? current.wind_speed_10m * 0.621371 : current.wind_speed_10m)} ${unit === "F" ? "mph" : "km/h"} wind, ${current.weather_code}. Forecast: ${describeConditions(weather)}`
    : `The selected place is ${location.name}, but its current forecast has not loaded yet.`;
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{
            text: "You are a concise, friendly weather-planning assistant. Use only the supplied weather data for current conditions. If the data does not answer a question, say so plainly. Keep advice practical and do not invent forecast details.",
          }],
        },
        contents: [{
          parts: [{ text: `${context}\n\nUser question: ${question}` }],
        }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 300 },
      }),
    },
  );
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error?.message || `Gemini returned an error (${response.status}).`);
  }
  const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) {
    throw new Error("Gemini did not return an answer. Please try asking another way.");
  }
  return text;
}

function describeConditions(weather) {
  const daily = weather?.daily;
  if (!daily?.time?.length) return "No additional forecast data is available.";
  return daily.time.slice(0, 3).map((day, index) => {
    const date = day === weather.current.time.slice(0, 10) ? "Today" : day;
    return `${date}: code ${daily.weather_code[index]}, high ${Math.round(daily.temperature_2m_max[index])}°C, low ${Math.round(daily.temperature_2m_min[index])}°C`;
  }).join("; ");
}