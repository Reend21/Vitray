import app from "ags/gtk4/app";
import { createState } from "ags";
import { Astal, Gtk } from "ags/gtk4";
import GLib from "gi://GLib";

export interface TaskbarProps {
  onToggleStart: () => void;
}

export default function Taskbar({ onToggleStart }: TaskbarProps) {
  const [clock, setClock] = createState("00:00");

  const updateClock = () => {
    setClock(GLib.DateTime.new_now_local().format("%H:%M") ?? "00:00");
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
      heightRequest={44}
      visible
    >
      <box
        cssClasses={["metro-taskbar"]}
        orientation={Gtk.Orientation.HORIZONTAL}
        hexpand
      >
        <button
          cssClasses={["taskbar-start-btn"]}
          widthRequest={48}
          heightRequest={44}
          tooltipText="Start (Super)"
          onClicked={() => {
            print("[vitray] taskbar start button clicked");
            onToggleStart();
          }}
        >
          <image iconName="view-grid-symbolic" pixelSize={20} />
        </button>

        <box hexpand />

        <label cssClasses={["taskbar-clock"]} label={clock} />
      </box>
    </window>
  );
}
