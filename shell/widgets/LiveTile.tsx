import { Gtk } from "ags/gtk4";
import GLib from "gi://GLib";
import { mediaService } from "../services/MediaService.ts";
import { weatherService } from "../services/WeatherService.ts";

export type TileSize = "small" | "1x1" | "2x1" | "2x2";
export type MetroAccent =
  | "teal"
  | "teal-deep"
  | "cyan"
  | "sky"
  | "blue"
  | "navy"
  | "orange"
  | "purple"
  | "plum"
  | "green"
  | "magenta"
  | "crimson"
  | "amber"
  | "dark";

export interface StaticTileProps {
  label?: string;
  iconName: string;
  size?: TileSize;
  accent?: MetroAccent;
  extraClasses?: string[];
  onClick: () => void;
}

export function StaticMetroTile({
  label = "",
  iconName,
  size = "1x1",
  accent = "teal",
  extraClasses = [],
  onClick,
}: StaticTileProps) {
  const iconSize = size === "2x2" ? 64 : size === "small" ? 26 : 44;
  const isSmall = size === "small";
  const showIcon = !extraClasses.includes("desktop-preview-tile");

  return (
    <button
      cssClasses={[
        "metro-tile",
        `size-${size}`,
        `accent-${accent}`,
        ...extraClasses,
      ]}
      tooltipText={label || undefined}
      onClicked={onClick}
    >
      <box
        cssClasses={[isSmall ? "tile-inner-small" : "tile-inner"]}
        orientation={Gtk.Orientation.VERTICAL}
        hexpand
        vexpand
      >
        <box hexpand vexpand valign={Gtk.Align.CENTER} halign={Gtk.Align.CENTER}>
          {showIcon && (
            <image
              cssClasses={["tile-icon"]}
              iconName={iconName}
              pixelSize={iconSize}
            />
          )}
        </box>
        {!isSmall && label && (
          <label
            cssClasses={["tile-label"]}
            label={label}
            halign={Gtk.Align.START}
            ellipsize={3}
          />
        )}
      </box>
    </button>
  );
}

/**
 * Music Live Tile (2x1 or 2x2):
 * Binds to AstalMpris. Displays real-time album art as background with a
 * smooth vertical slide-up transition showing track title and artist.
 */
export function MusicLiveTile({
  size = "2x1",
  onOpen,
}: {
  size?: "2x1" | "2x2";
  onOpen?: () => void;
}) {
  let activeFrame: "cover" | "track" = "track";
  let stackRef: Gtk.Stack | null = null;

  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 4, () => {
    const media = mediaService.state();
    if (!media.hasPlayer) {
      activeFrame = "cover";
    } else {
      activeFrame = activeFrame === "cover" ? "track" : "cover";
    }
    stackRef?.set_visible_child_name(activeFrame);
    return GLib.SOURCE_CONTINUE;
  });

  return (
    <button
      cssClasses={["metro-tile", `size-${size}`, "accent-crimson"]}
      onClicked={() => {
        if (mediaService.state().hasPlayer) {
          mediaService.playPause();
        } else {
          onOpen?.();
        }
      }}
    >
      <box
        cssClasses={["live-tile-bg"]}
        hexpand
        vexpand
        css={mediaService.state((m) =>
          m.coverArt ? `background-image: url("file://${m.coverArt}");` : "",
        )}
      >
        <stack
          transitionType={Gtk.StackTransitionType.SLIDE_UP}
          transitionDuration={420}
          $={(self) => {
            stackRef = self;
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
              self.set_visible_child_name(activeFrame);
              return GLib.SOURCE_REMOVE;
            });
          }}
          hexpand
          vexpand
        >
          {/* Frame 1: Album/Icon Overview */}
          <box
            $type="named"
            name="cover"
            cssClasses={["live-tile-scrim"]}
            orientation={Gtk.Orientation.VERTICAL}
            hexpand
            vexpand
          >
            <box hexpand vexpand valign={Gtk.Align.CENTER} halign={Gtk.Align.CENTER}>
              <image
                cssClasses={["tile-icon"]}
                iconName="audio-x-generic-symbolic"
                pixelSize={size === "2x2" ? 56 : 44}
              />
            </box>
            <label
              cssClasses={["tile-label"]}
              label={mediaService.state((m) =>
                m.hasPlayer ? m.identity : "Music",
              )}
              halign={Gtk.Align.START}
            />
          </box>

          {/* Frame 2: Live Track & Artist Slide-Up */}
          <box
            $type="named"
            name="track"
            cssClasses={["live-tile-scrim"]}
            orientation={Gtk.Orientation.VERTICAL}
            hexpand
            vexpand
          >
            <label
              cssClasses={["live-tile-badge"]}
              label={mediaService.state((m) =>
                m.isPlaying ? "NOW PLAYING" : "MUSIC",
              )}
              halign={Gtk.Align.START}
            />
            <box vexpand />
            <label
              cssClasses={["live-tile-title"]}
              label={mediaService.state((m) => m.title)}
              halign={Gtk.Align.START}
              ellipsize={3}
            />
            <label
              cssClasses={["live-tile-subtitle"]}
              label={mediaService.state((m) => m.artist)}
              halign={Gtk.Align.START}
              ellipsize={3}
            />
          </box>
        </stack>
      </box>
    </button>
  );
}

/**
 * Weather Live Tile (2x1 or 2x2):
 * Fetches current temperature & forecast from Open-Meteo and cycles between
 * current temperature and daily high/low using a Metro slide transition.
 */
export function WeatherLiveTile({
  size = "2x2",
}: {
  size?: "2x1" | "2x2";
} = {}) {
  let activeFrame: "current" | "forecast" = "current";
  let stackRef: Gtk.Stack | null = null;
  const isLarge = size === "2x2";

  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
    activeFrame = activeFrame === "current" ? "forecast" : "current";
    stackRef?.set_visible_child_name(activeFrame);
    return GLib.SOURCE_CONTINUE;
  });

  return (
    <button
      cssClasses={["metro-tile", `size-${size}`, "accent-blue"]}
      onClicked={() => weatherService.refresh()}
    >
      <stack
        transitionType={Gtk.StackTransitionType.SLIDE_UP_DOWN}
        transitionDuration={420}
        $={(self) => {
          stackRef = self;
          GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            self.set_visible_child_name(activeFrame);
            return GLib.SOURCE_REMOVE;
          });
        }}
        hexpand
        vexpand
      >
        {/* Frame 1: Current Temperature & Condition */}
        <box
          $type="named"
          name="current"
          cssClasses={["tile-inner"]}
          orientation={Gtk.Orientation.VERTICAL}
          hexpand
          vexpand
        >
          {isLarge ? (
            <box
              orientation={Gtk.Orientation.VERTICAL}
              hexpand
              vexpand
              valign={Gtk.Align.CENTER}
              halign={Gtk.Align.CENTER}
              spacing={6}
            >
              <image
                cssClasses={["tile-icon"]}
                iconName={weatherService.state((w) => w.iconName)}
                pixelSize={64}
                halign={Gtk.Align.CENTER}
              />
              <label
                cssClasses={["live-tile-hero"]}
                label={weatherService.state((w) =>
                  w.temperatureC !== null ? `${w.temperatureC}°` : "--°",
                )}
                halign={Gtk.Align.CENTER}
              />
              <label
                cssClasses={["live-tile-subtitle"]}
                label={weatherService.state((w) =>
                  w.condition ? `${w.condition} · ${w.location}` : w.location,
                )}
                halign={Gtk.Align.CENTER}
                ellipsize={3}
              />
            </box>
          ) : (
            <box orientation={Gtk.Orientation.HORIZONTAL} spacing={12} vexpand>
              <label
                cssClasses={["live-tile-hero"]}
                label={weatherService.state((w) =>
                  w.temperatureC !== null ? `${w.temperatureC}°` : "--°",
                )}
                valign={Gtk.Align.CENTER}
              />
              <box
                orientation={Gtk.Orientation.VERTICAL}
                valign={Gtk.Align.CENTER}
                hexpand
              >
                <label
                  cssClasses={["live-tile-title"]}
                  label={weatherService.state((w) => w.condition)}
                  halign={Gtk.Align.START}
                  ellipsize={3}
                />
                <label
                  cssClasses={["live-tile-subtitle"]}
                  label={weatherService.state((w) => w.location)}
                  halign={Gtk.Align.START}
                />
              </box>
              <image
                cssClasses={["tile-icon"]}
                iconName={weatherService.state((w) => w.iconName)}
                pixelSize={36}
                valign={Gtk.Align.START}
              />
            </box>
          )}
          <label
            cssClasses={["tile-label"]}
            label="Weather"
            halign={Gtk.Align.START}
          />
        </box>

        {/* Frame 2: Daily High/Low Forecast */}
        <box
          $type="named"
          name="forecast"
          cssClasses={["tile-inner"]}
          orientation={Gtk.Orientation.VERTICAL}
          hexpand
          vexpand
        >
          <label
            cssClasses={["live-tile-badge"]}
            label="TODAY FORECAST"
            halign={Gtk.Align.START}
          />
          <box vexpand valign={Gtk.Align.CENTER}>
            <label
              cssClasses={["live-tile-title"]}
              label={weatherService.state((w) =>
                w.highC !== null && w.lowC !== null
                  ? `High ${w.highC}°  /  Low ${w.lowC}°`
                  : "Forecast unavailable",
              )}
              halign={Gtk.Align.START}
            />
          </box>
          <label
            cssClasses={["live-tile-subtitle"]}
            label={weatherService.state((w) =>
              w.windKmh !== null
                ? `Wind ${w.windKmh} km/h · Updated ${w.updatedAt}`
                : "Tap to refresh",
            )}
            halign={Gtk.Align.START}
          />
        </box>
      </stack>
    </button>
  );
}
