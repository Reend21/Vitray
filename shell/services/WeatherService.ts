import { createState } from "ags";
import { execAsync } from "ags/process";
import GLib from "gi://GLib";

export interface WeatherState {
  location: string;
  temperatureC: number | null;
  condition: string;
  iconName: string;
  highC: number | null;
  lowC: number | null;
  windKmh: number | null;
  updatedAt: string;
}

const DEFAULT_WEATHER: WeatherState = {
  location: "Local Weather",
  temperatureC: null,
  condition: "Loading...",
  iconName: "weather-few-clouds-symbolic",
  highC: null,
  lowC: null,
  windKmh: null,
  updatedAt: "--:--",
};

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

function describeWmoCode(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "Clear Sky", icon: "weather-clear-symbolic" };
  if (code <= 2) return { label: "Partly Cloudy", icon: "weather-few-clouds-symbolic" };
  if (code === 3) return { label: "Overcast", icon: "weather-overcast-symbolic" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "weather-fog-symbolic" };
  if (code >= 51 && code <= 67) return { label: "Rain", icon: "weather-showers-symbolic" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "weather-snow-symbolic" };
  if (code >= 80 && code <= 82) return { label: "Showers", icon: "weather-showers-scattered-symbolic" };
  if (code >= 95) return { label: "Thunderstorm", icon: "weather-storm-symbolic" };
  return { label: "Cloudy", icon: "weather-overcast-symbolic" };
}

class WeatherService {
  // Default coordinates (Istanbul) when no geolocation override is set
  private readonly latitude = 41.0082;
  private readonly longitude = 28.9784;
  private readonly locationLabel = "Istanbul";

  private readonly _state = createState<WeatherState>(DEFAULT_WEATHER);
  public readonly state = this._state[0];
  private readonly setState = this._state[1];

  constructor() {
    this.refresh();
    // Refresh every 15 minutes
    GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 900, () => {
      this.refresh();
      return GLib.SOURCE_CONTINUE;
    });
  }

  public async refresh(): Promise<void> {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${this.latitude}&longitude=${this.longitude}` +
      `&current=temperature_2m,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;

    try {
      const raw = await execAsync(["curl", "-sf", "--max-time", "8", url]);
      const data = JSON.parse(raw) as OpenMeteoResponse;
      const temp = data.current?.temperature_2m ?? null;
      const code = data.current?.weather_code ?? 3;
      const wind = data.current?.wind_speed_10m ?? null;
      const high = data.daily?.temperature_2m_max?.[0] ?? null;
      const low = data.daily?.temperature_2m_min?.[0] ?? null;
      const { label, icon } = describeWmoCode(code);

      const now = GLib.DateTime.new_now_local();
      const updatedAt = now.format("%H:%M") ?? "--:--";

      this.setState({
        location: this.locationLabel,
        temperatureC: temp !== null ? Math.round(temp) : null,
        condition: label,
        iconName: icon,
        highC: high !== null ? Math.round(high) : null,
        lowC: low !== null ? Math.round(low) : null,
        windKmh: wind !== null ? Math.round(wind) : null,
        updatedAt,
      });
    } catch {
      this.setState({
        ...this.state(),
        condition: "Offline",
        iconName: "weather-severe-alert-symbolic",
      });
    }
  }
}

export const weatherService = new WeatherService();
