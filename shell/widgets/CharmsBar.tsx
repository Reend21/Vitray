import app from "ags/gtk4/app";
import { createState, type Accessor } from "ags";
import { execAsync } from "ags/process";
import { Astal, Gdk, Gtk } from "ags/gtk4";
import GLib from "gi://GLib";
import { pushMetroToast } from "./NotificationToast.tsx";

export interface CharmsBarProps {
  visible: Accessor<boolean>;
  setVisible: (v: boolean) => void;
  onToggleStart: () => void;
  onOpenSettings: () => void;
}

export async function captureMetroScreenshot(): Promise<void> {
  const picsDir =
    GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ||
    `${GLib.get_home_dir()}/Pictures`;
  const outDir = `${picsDir}/Screenshots`;
  GLib.mkdir_with_parents(outDir, 0o755);

  const stamp = GLib.DateTime.new_now_local().format("%Y%m%d-%H%M%S") ?? "shot";
  const filePath = `${outDir}/metro-${stamp}.png`;

  try {
    await execAsync(["grim", filePath]);
    pushMetroToast("Screenshot Saved", filePath);
  } catch {
    pushMetroToast(
      "Share / Screenshot",
      "Failed to capture screen with grim.",
    );
  }
}

/**
 * Invisible top-right layer-shell hot-corner trigger for Charms Bar.
 * Moving the cursor into the top-right corner opens the Charms Bar directly
 * through AGS/GTK4 without needing a compositor hot-corner plugin.
 */
export function CharmsHotCorner({
  visible,
  onTrigger,
}: {
  visible: Accessor<boolean>;
  onTrigger: () => void;
}) {
  let lastTriggerMs = 0;
  const trigger = () => {
    const now = Date.now();
    if (now - lastTriggerMs < 350) return;
    lastTriggerMs = now;
    print("[vitray] charms hot-corner triggered");
    onTrigger();
  };

  return (
    <window
      name="metro-charms-trigger"
      namespace="metro-charms-trigger"
      application={app}
      anchor={Astal.WindowAnchor.TOP | Astal.WindowAnchor.RIGHT}
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.NONE}
      defaultWidth={24}
      defaultHeight={80}
      visible={visible}
      $={(self) => {
        const motion = new Gtk.EventControllerMotion({
          propagationPhase: Gtk.PropagationPhase.CAPTURE,
        });
        motion.connect("enter", trigger);
        motion.connect("motion", trigger);
        self.add_controller(motion);
      }}
    >
      <button
        cssClasses={["charms-hot-corner"]}
        widthRequest={24}
        heightRequest={80}
        onClicked={trigger}
        $={(self) => {
          const motion = new Gtk.EventControllerMotion({
            propagationPhase: Gtk.PropagationPhase.CAPTURE,
          });
          motion.connect("enter", trigger);
          motion.connect("motion", trigger);
          self.add_controller(motion);
        }}
      />
    </window>
  );
}

export default function CharmsBar({
  visible,
  setVisible,
  onToggleStart,
  onOpenSettings,
}: CharmsBarProps) {
  const [timeText, setTimeText] = createState("00:00");
  const [dateText, setDateText] = createState("Monday, January 1");

  const updateClock = () => {
    const now = GLib.DateTime.new_now_local();
    setTimeText(now.format("%H:%M") ?? "00:00");
    setDateText(now.format("%A, %B %-d") ?? "");
  };
  updateClock();
  GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
    updateClock();
    return GLib.SOURCE_CONTINUE;
  });

  const charms: Array<{
    label: string;
    icon: string;
    action: () => void;
  }> = [
    {
      label: "Search",
      icon: "system-search-symbolic",
      action: () => {
        setVisible(false);
        onToggleStart();
      },
    },
    {
      label: "Share",
      icon: "emblem-shared-symbolic",
      action: () => {
        setVisible(false);
        captureMetroScreenshot();
      },
    },
    {
      label: "Start",
      icon: "view-grid-symbolic",
      action: () => {
        setVisible(false);
        onToggleStart();
      },
    },
    {
      label: "Devices",
      icon: "video-display-symbolic",
      action: () => {
        setVisible(false);
        onOpenSettings();
      },
    },
    {
      label: "Settings",
      icon: "emblem-system-symbolic",
      action: () => {
        setVisible(false);
        onOpenSettings();
      },
    },
  ];

  return (
    <window
      name="metro-charms"
      namespace="metro-charms"
      application={app}
      anchor={
        Astal.WindowAnchor.TOP |
        Astal.WindowAnchor.BOTTOM |
        Astal.WindowAnchor.LEFT |
        Astal.WindowAnchor.RIGHT
      }
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.ON_DEMAND}
      visible={visible}
      $={(self) => {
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
        cssClasses={["charms-backdrop"]}
        orientation={Gtk.Orientation.HORIZONTAL}
        hexpand
        vexpand
      >
        {/* Left/Center area: Click-away dismiss + Bottom-Left Clock Overlay */}
        <box orientation={Gtk.Orientation.VERTICAL} hexpand vexpand>
          <button
            hexpand
            vexpand
            css="background: transparent; border: none;"
            onClicked={() => setVisible(false)}
          />
          <box
            cssClasses={["charms-clock-overlay"]}
            orientation={Gtk.Orientation.VERTICAL}
            halign={Gtk.Align.START}
            valign={Gtk.Align.END}
          >
            <label
              cssClasses={["charms-clock-time"]}
              label={timeText}
              halign={Gtk.Align.START}
            />
            <label
              cssClasses={["charms-clock-date"]}
              label={dateText}
              halign={Gtk.Align.START}
            />
          </box>
        </box>

        {/* Right-Edge 88px Solid Black Charms Bar (Zero Borders, Zero Gaps) */}
        <box
          cssClasses={["charms-bar"]}
          orientation={Gtk.Orientation.VERTICAL}
          valign={Gtk.Align.FILL}
        >
          <box vexpand />
          <box orientation={Gtk.Orientation.VERTICAL} spacing={0}>
            {charms.map((charm) => (
              <button cssClasses={["charm-btn"]} onClicked={charm.action}>
                <box
                  orientation={Gtk.Orientation.VERTICAL}
                  halign={Gtk.Align.CENTER}
                  valign={Gtk.Align.CENTER}
                >
                  <image iconName={charm.icon} pixelSize={38} />
                  <label cssClasses={["charm-label"]} label={charm.label} />
                </box>
              </button>
            ))}
          </box>
          <box vexpand />
        </box>
      </box>
    </window>
  );
}
