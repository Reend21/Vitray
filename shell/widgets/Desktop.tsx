import app from "ags/gtk4/app";
import { Astal, Gtk } from "ags/gtk4";

export default function Desktop() {
  return (
    <window
      name="metro-desktop"
      namespace="metro-desktop"
      application={app}
      anchor={
        Astal.WindowAnchor.TOP |
        Astal.WindowAnchor.BOTTOM |
        Astal.WindowAnchor.LEFT |
        Astal.WindowAnchor.RIGHT
      }
      layer={Astal.Layer.BACKGROUND}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.NONE}
      visible
    >
      <box
        cssClasses={["metro-desktop-bg"]}
        orientation={Gtk.Orientation.VERTICAL}
        hexpand
        vexpand
      />
    </window>
  );
}
