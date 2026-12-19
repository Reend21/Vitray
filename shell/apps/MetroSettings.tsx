import app from "ags/gtk4/app";
import { createState, type Accessor } from "ags";
import { execAsync } from "ags/process";
import { Astal, Gdk, Gtk } from "ags/gtk4";
import GLib from "gi://GLib";
import { pushMetroToast } from "../widgets/NotificationToast.tsx";

export interface MetroSettingsProps {
  visible: Accessor<boolean>;
  setVisible: (v: boolean) => void;
}

type SettingsSection =
  | "Personalization"
  | "System"
  | "Network"
  | "Sound"
  | "Display"
  | "Accounts"
  | "Shortcuts";

const ACCENT_SWATCHES = [
  { name: "Metro Teal", hex: "#007A78" },
  { name: "Cobalt Blue", hex: "#1B6EC2" },
  { name: "Monochrome Slate", hex: "#3A3A3A" },
  { name: "Metro Purple", hex: "#603CBA" },
  { name: "Forest Green", hex: "#1E7145" },
  { name: "Crimson", hex: "#B91D47" },
];

const SHORTCUTS = [
  { key: "Super", desc: "Toggle Start Screen" },
  { key: "Top-Right Corner", desc: "Open Charms Bar (AGS invisible hot-corner)" },
  { key: "Super + C", desc: "Toggle Charms Bar" },
  { key: "Super + I", desc: "Open PC Settings" },
  { key: "Super + Left", desc: "Metro Snap window left (25%)" },
  { key: "Super + Right", desc: "Metro Snap window right (75%)" },
  { key: "PrintScreen", desc: "Capture screenshot via grim" },
  { key: "Super + Enter", desc: "Launch terminal" },
  { key: "Escape", desc: "Close active overlay / return to Start tiles" },
];

export default function MetroSettings({
  visible,
  setVisible,
}: MetroSettingsProps) {
  const [activeSection, setActiveSection] =
    createState<SettingsSection>("Personalization");
  const [selectedAccent, setSelectedAccent] = createState<string>("#007A78");
  const [bgPattern, setBgPattern] = createState<"waves" | "stripes" | "solid">(
    "waves",
  );
  const [networkStatus, setNetworkStatus] = createState<string>(
    "Checking network interfaces...",
  );
  const [wifiEnabled, setWifiEnabled] = createState<boolean>(true);
  const [volumeLevel, setVolumeLevel] = createState<number>(65);
  const [isMuted, setIsMuted] = createState<boolean>(false);
  const [displayInfo, setDisplayInfo] = createState<string>(
    "Wayfire Output · 100% Scale",
  );
  const [systemInfo, setSystemInfo] = createState<string>("Loading system info...");
  const [memoryInfo, setMemoryInfo] = createState<string>("...");

  const refreshSystemInfo = async () => {
    try {
      const uname = await execAsync(["uname", "-sr"]);
      const host = GLib.get_host_name();
      const up = await execAsync(["uptime", "-p"]).catch(() => "uptime unknown");
      setSystemInfo(`${host} · ${uname.trim()} · ${up.trim()}`);
    } catch {
      setSystemInfo(GLib.get_host_name());
    }

    try {
      const mem = await execAsync([
        "sh",
        "-c",
        "free -h | awk '/^Mem:/ {print $3 \" used / \" $2 \" total\"}'",
      ]);
      setMemoryInfo(mem.trim() || "Unavailable");
    } catch {
      setMemoryInfo("Unavailable");
    }

    try {
      const net = await execAsync([
        "nmcli",
        "-t",
        "-f",
        "DEVICE,TYPE,STATE,CONNECTION",
        "dev",
      ]);
      setNetworkStatus(net.trim() || "No active interfaces");
      const radio = await execAsync(["nmcli", "radio", "wifi"]);
      setWifiEnabled(radio.trim() === "enabled");
    } catch {
      setNetworkStatus("NetworkManager (nmcli) unavailable");
    }

    try {
      const vol = await execAsync([
        "wpctl",
        "get-volume",
        "@DEFAULT_AUDIO_SINK@",
      ]);
      const m = vol.match(/Volume:\s+([0-9.]+)/);
      if (m?.[1]) {
        setVolumeLevel(Math.round(parseFloat(m[1]) * 100));
      }
      setIsMuted(vol.includes("MUTED"));
    } catch {
      // keep default
    }

    try {
      const out = await execAsync(["wlr-randr"]);
      const summary = out
        .split("\n")
        .filter((l) => l.trim().length > 0)
        .slice(0, 6)
        .join("\n");
      if (summary.trim()) {
        setDisplayInfo(summary.trim());
      }
    } catch {
      // keep default
    }
  };

  const sections: SettingsSection[] = [
    "Personalization",
    "System",
    "Network",
    "Sound",
    "Display",
    "Accounts",
    "Shortcuts",
  ];

  const userName = GLib.get_user_name() || "user";
  const realName = GLib.get_real_name() || userName;
  const homeDir = GLib.get_home_dir();
  const sessionType = GLib.getenv("XDG_SESSION_TYPE") || "wayland";

  return (
    <window
      name="metro-settings"
      namespace="metro-settings"
      application={app}
      anchor={
        Astal.WindowAnchor.TOP |
        Astal.WindowAnchor.BOTTOM |
        Astal.WindowAnchor.LEFT |
        Astal.WindowAnchor.RIGHT
      }
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
      visible={visible}
      $={(self) => {
        self.connect("notify::visible", () => {
          if (self.visible) {
            refreshSystemInfo();
          }
        });
        const keyCtrl = new Gtk.EventControllerKey();
        keyCtrl.connect("key-pressed", (_ctrl, keyval) => {
          if (keyval === Gdk.KEY_Escape) {
            setVisible(false);
            return true;
          }
          return false;
        });
        self.add_controller(keyCtrl);
      }}
    >
      <box
        cssClasses={["metro-settings"]}
        orientation={Gtk.Orientation.HORIZONTAL}
        hexpand
        vexpand
      >
        {/* Left Metro Purple Sidebar */}
        <box
          cssClasses={["settings-sidebar"]}
          orientation={Gtk.Orientation.VERTICAL}
        >
          <label
            cssClasses={["settings-sidebar-title"]}
            label="PC settings"
            halign={Gtk.Align.START}
          />
          {sections.map((sec) => (
            <button
              cssClasses={activeSection((cur) =>
                cur === sec
                  ? ["settings-nav-item", "active"]
                  : ["settings-nav-item"],
              )}
              onClicked={() => setActiveSection(sec)}
            >
              <label label={sec} halign={Gtk.Align.START} />
            </button>
          ))}
          <box vexpand />
          <box css="padding: 0 28px;">
            <button
              cssClasses={["settings-close-btn"]}
              label="Close Settings"
              onClicked={() => setVisible(false)}
            />
          </box>
        </box>

        {/* Right Content Pane */}
        <box
          cssClasses={["settings-content"]}
          orientation={Gtk.Orientation.VERTICAL}
          hexpand
          vexpand
        >
          <label
            cssClasses={["settings-page-title"]}
            label={activeSection}
            halign={Gtk.Align.START}
          />

          <scrolledwindow
            hscrollbarPolicy={Gtk.PolicyType.NEVER}
            vscrollbarPolicy={Gtk.PolicyType.AUTOMATIC}
            hexpand
            vexpand
          >
            <stack
              transitionType={Gtk.StackTransitionType.SLIDE_UP_DOWN}
              transitionDuration={220}
              visibleChildName={activeSection}
              hexpand
              vexpand
            >
              {/* Personalization */}
              <box
                $type="named"
                name="Personalization"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={10}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Accent color (Monochrome Tile Theme)"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button
                        cssClasses={["settings-swatch"]}
                        css={`background-color: ${swatch.hex};`}
                        tooltipText={swatch.name}
                        label={selectedAccent((cur) =>
                          cur === swatch.hex ? "✓" : "",
                        )}
                        onClicked={() => {
                          setSelectedAccent(swatch.hex);
                          pushMetroToast(
                            "Personalization",
                            `Accent selected: ${swatch.name} (${swatch.hex})`,
                          );
                        }}
                      />
                    ))}
                  </box>
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={10}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Start Screen Vector Pattern"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    {(["waves", "stripes", "solid"] as const).map((mode) => (
                      <button
                        cssClasses={bgPattern((cur) =>
                          cur === mode
                            ? ["settings-action-btn", "active"]
                            : ["settings-action-btn"],
                        )}
                        label={mode.charAt(0).toUpperCase() + mode.slice(1)}
                        onClicked={() => {
                          setBgPattern(mode);
                          pushMetroToast(
                            "Personalization",
                            `Pattern preference set to ${mode}`,
                          );
                        }}
                      />
                    ))}
                  </box>
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={4}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Visual Constitution"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label="Corners: 0px Sharp · Borders: None · Blur & Shadows: Disabled"
                    halign={Gtk.Align.START}
                  />
                </box>
              </box>

              {/* System */}
              <box
                $type="named"
                name="System"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Device & Kernel"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={systemInfo}
                    halign={Gtk.Align.START}
                    wrap
                  />
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Memory"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={memoryInfo}
                    halign={Gtk.Align.START}
                  />
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Environment"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label="Wayfire Compositor · AGS 3.1.0 (GTK4) · Frutiger Metro DE v0.1"
                    halign={Gtk.Align.START}
                  />
                </box>

                <button
                  cssClasses={["settings-action-btn"]}
                  label="Refresh System Info"
                  halign={Gtk.Align.START}
                  onClicked={() => refreshSystemInfo()}
                />
              </box>

              {/* Network */}
              <box
                $type="named"
                name="Network"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={10}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Wi-Fi Radio"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <button
                      cssClasses={wifiEnabled((en) =>
                        en
                          ? ["settings-action-btn", "active"]
                          : ["settings-action-btn"],
                      )}
                      label={wifiEnabled((en) =>
                        en ? "Wi-Fi: ON" : "Wi-Fi: OFF",
                      )}
                      onClicked={() => {
                        const next = !wifiEnabled();
                        setWifiEnabled(next);
                        execAsync([
                          "nmcli",
                          "radio",
                          "wifi",
                          next ? "on" : "off",
                        ])
                          .then(() => refreshSystemInfo())
                          .catch(() => {});
                      }}
                    />
                    <button
                      cssClasses={["settings-action-btn"]}
                      label="Refresh Network"
                      onClicked={() => refreshSystemInfo()}
                    />
                  </box>
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Active Interfaces"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={networkStatus}
                    halign={Gtk.Align.START}
                    wrap
                  />
                </box>
              </box>

              {/* Sound */}
              <box
                $type="named"
                name="Sound"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={12}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label={volumeLevel((v) =>
                      isMuted()
                        ? `Master Output Volume: ${v}% (Muted)`
                        : `Master Output Volume: ${v}%`,
                    )}
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    {[-10, -5, 5, 10].map((delta) => (
                      <button
                        cssClasses={["settings-action-btn"]}
                        label={delta > 0 ? `+${delta}%` : `${delta}%`}
                        onClicked={() => {
                          const next = Math.max(
                            0,
                            Math.min(100, volumeLevel() + delta),
                          );
                          setVolumeLevel(next);
                          execAsync([
                            "wpctl",
                            "set-volume",
                            "@DEFAULT_AUDIO_SINK@",
                            `${next}%`,
                          ]).catch(() => {});
                        }}
                      />
                    ))}
                    <button
                      cssClasses={isMuted((m) =>
                        m
                          ? ["settings-action-btn", "active"]
                          : ["settings-action-btn"],
                      )}
                      label={isMuted((m) => (m ? "Unmute" : "Mute"))}
                      onClicked={() => {
                        setIsMuted(!isMuted());
                        execAsync([
                          "wpctl",
                          "set-mute",
                          "@DEFAULT_AUDIO_SINK@",
                          "toggle",
                        ]).catch(() => {});
                      }}
                    />
                  </box>
                </box>
              </box>

              {/* Display */}
              <box
                $type="named"
                name="Display"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Connected Outputs"
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={displayInfo}
                    halign={Gtk.Align.START}
                    wrap
                  />
                </box>

                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={10}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label="Backlight Brightness"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <button
                      cssClasses={["settings-action-btn"]}
                      label="Dim (-10%)"
                      onClicked={() => {
                        execAsync(["brightnessctl", "set", "10%-"]).catch(
                          () => {},
                        );
                      }}
                    />
                    <button
                      cssClasses={["settings-action-btn"]}
                      label="Brighten (+10%)"
                      onClicked={() => {
                        execAsync(["brightnessctl", "set", "+10%"]).catch(
                          () => {},
                        );
                      }}
                    />
                  </box>
                </box>
              </box>

              {/* Accounts */}
              <box
                $type="named"
                name="Accounts"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={12}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={6}
                >
                  <label
                    cssClasses={["settings-section-label"]}
                    label={realName}
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={`Username: ${userName}`}
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={`Home directory: ${homeDir}`}
                    halign={Gtk.Align.START}
                  />
                  <label
                    cssClasses={["settings-value-text"]}
                    label={`Session type: ${sessionType}`}
                    halign={Gtk.Align.START}
                  />
                </box>
              </box>

              {/* Shortcuts */}
              <box
                $type="named"
                name="Shortcuts"
                orientation={Gtk.Orientation.VERTICAL}
                spacing={8}
              >
                <box
                  cssClasses={["settings-card"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={10}
                >
                  {SHORTCUTS.map((s) => (
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={16}>
                      <label
                        cssClasses={["settings-shortcut-key"]}
                        label={s.key}
                        halign={Gtk.Align.START}
                      />
                      <label
                        cssClasses={["settings-value-text"]}
                        label={s.desc}
                        halign={Gtk.Align.START}
                      />
                    </box>
                  ))}
                </box>
              </box>
            </stack>
          </scrolledwindow>
        </box>
      </box>
    </window>
  );
}
