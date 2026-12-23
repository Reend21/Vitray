import app from "ags/gtk4/app";
import { createState, type Accessor } from "ags";
import { execAsync } from "ags/process";
import { Astal, Gtk } from "ags/gtk4";
import GLib from "gi://GLib";

export interface TaskbarProps {
  visible: Accessor<boolean>;
  startVisible: Accessor<boolean>;
  settingsVisible: Accessor<boolean>;
  onToggleStart: () => void;
  onOpenSettings: () => void;
  onToggleCharms: () => void;
  onShowDesktop: () => void;
}

interface PinnedApp {
  id: string;
  tooltip: string;
  iconName: string;
  command: string;
}

const PINNED_APPS: PinnedApp[] = [
  {
    id: "browser",
    tooltip: "Web Browser",
    iconName: "web-browser-symbolic",
    command: "xdg-open https:// || firefox || chromium || google-chrome",
  },
  {
    id: "files",
    tooltip: "File Explorer",
    iconName: "system-file-manager-symbolic",
    command: "nautilus || dolphin || thunar || nemo",
  },
  {
    id: "terminal",
    tooltip: "Terminal",
    iconName: "utilities-terminal-symbolic",
    command: "kitty || foot || alacritty || gnome-terminal",
  },
];

function launchDesktopApp(cmd: string, onShowDesktop: () => void): void {
  onShowDesktop();
  execAsync(["sh", "-c", cmd]).catch(() => {});
}

export default function Taskbar({
  visible,
  startVisible,
  settingsVisible,
  onToggleStart,
  onOpenSettings,
  onToggleCharms,
  onShowDesktop,
}: TaskbarProps) {
  const [timeText, setTimeText] = createState("00:00");
  const [dateText, setDateText] = createState("01.01.2026");

  const updateClock = () => {
    const now = GLib.DateTime.new_now_local();
    setTimeText(now.format("%H:%M") ?? "00:00");
    setDateText(now.format("%d.%m.%Y") ?? "01.01.2026");
  };
  updateClock();
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, () => {
    updateClock();
    return GLib.SOURCE_CONTINUE;
  });

  return (
    <window
      name="metro-taskbar"
      namespace="metro-taskbar"
      application={app}
      anchor={
        Astal.WindowAnchor.BOTTOM |
        Astal.WindowAnchor.LEFT |
        Astal.WindowAnchor.RIGHT
      }
      layer={Astal.Layer.TOP}
      exclusivity={Astal.Exclusivity.EXCLUSIVE}
      keymode={Astal.Keymode.NONE}
      heightRequest={40}
      visible={visible}
    >
      <box
        cssClasses={["metro-taskbar"]}
        orientation={Gtk.Orientation.HORIZONTAL}
        hexpand
      >
        <button
          cssClasses={startVisible((v) =>
            v ? ["taskbar-start-btn", "active"] : ["taskbar-start-btn"],
          )}
          widthRequest={48}
          heightRequest={40}
          tooltipText="Start (Super)"
          onClicked={() => {
            print("[vitray] taskbar start button clicked");
            onToggleStart();
          }}
        >
          <image
            cssClasses={["taskbar-start-icon"]}
            iconName="view-grid-symbolic"
            pixelSize={18}
          />
        </button>

        <box
          cssClasses={["taskbar-pinned-row"]}
          orientation={Gtk.Orientation.HORIZONTAL}
          spacing={2}
        >
          {PINNED_APPS.map((item) => (
            <button
              cssClasses={["taskbar-pinned-btn"]}
              widthRequest={46}
              heightRequest={40}
              tooltipText={item.tooltip}
              onClicked={() => launchDesktopApp(item.command, onShowDesktop)}
            >
              <image
                cssClasses={["taskbar-pinned-icon"]}
                iconName={item.iconName}
                pixelSize={19}
              />
            </button>
          ))}

          <button
            cssClasses={settingsVisible((v) =>
              v ? ["taskbar-pinned-btn", "active"] : ["taskbar-pinned-btn"],
            )}
            widthRequest={46}
            heightRequest={40}
            tooltipText="PC Settings"
            onClicked={() => onOpenSettings()}
          >
            <image
              cssClasses={["taskbar-pinned-icon"]}
              iconName="preferences-system-symbolic"
              pixelSize={19}
            />
          </button>
        </box>

        <box hexpand />

        <box
          cssClasses={["taskbar-tray"]}
          orientation={Gtk.Orientation.HORIZONTAL}
          spacing={2}
        >
          <button
            cssClasses={["taskbar-tray-btn"]}
            widthRequest={24}
            heightRequest={40}
            tooltipText="Charms Bar (Super+C)"
            onClicked={() => onToggleCharms()}
          >
            <image iconName="pan-up-symbolic" pixelSize={12} />
          </button>

          <button
            cssClasses={["taskbar-tray-btn"]}
            widthRequest={26}
            heightRequest={40}
            tooltipText="Network"
            onClicked={() => onOpenSettings()}
          >
            <image iconName="network-wireless-symbolic" pixelSize={14} />
          </button>

          <button
            cssClasses={["taskbar-tray-btn"]}
            widthRequest={26}
            heightRequest={40}
            tooltipText="Audio"
            onClicked={() => onOpenSettings()}
          >
            <image iconName="audio-volume-high-symbolic" pixelSize={14} />
          </button>

          <button
            cssClasses={["taskbar-clock-btn"]}
            heightRequest={40}
            tooltipText="Show Date & Charms"
            onClicked={() => onToggleCharms()}
          >
            <box
              cssClasses={["taskbar-clock-box"]}
              orientation={Gtk.Orientation.VERTICAL}
              valign={Gtk.Align.CENTER}
              halign={Gtk.Align.CENTER}
            >
              <label
                cssClasses={["taskbar-clock"]}
                label={timeText}
                halign={Gtk.Align.CENTER}
              />
              <label
                cssClasses={["taskbar-date"]}
                label={dateText}
                halign={Gtk.Align.CENTER}
              />
            </box>
          </button>

          <button
            cssClasses={["taskbar-show-desktop"]}
            widthRequest={9}
            heightRequest={40}
            tooltipText="Show Desktop"
            onClicked={() => onShowDesktop()}
          />
        </box>
      </box>
    </window>
  );
}
