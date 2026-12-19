import app from "ags/gtk4/app";
import { For, createState } from "ags";
import { Astal, Gtk } from "ags/gtk4";

export interface ToastItem {
  id: number;
  title: string;
  body: string;
}

const [toasts, setToasts] = createState<ToastItem[]>([]);
let nextToastId = 1;

export function pushMetroToast(title: string, body: string, timeoutMs = 4500): void {
  const id = nextToastId++;
  setToasts([{ id, title, body }, ...toasts()].slice(0, 4));

  setTimeout(() => {
    dismissMetroToast(id);
  }, timeoutMs);
}

export function dismissMetroToast(id: number): void {
  setToasts(toasts().filter((t) => t.id !== id));
}

export default function NotificationToast() {
  return (
    <window
      name="metro-notifications"
      namespace="metro-notifications"
      application={app}
      anchor={Astal.WindowAnchor.TOP | Astal.WindowAnchor.RIGHT}
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      marginTop={20}
      marginRight={20}
      visible={toasts((list) => list.length > 0)}
    >
      <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
        <For each={toasts}>
          {(item) => (
            <box
              cssClasses={["metro-toast"]}
              orientation={Gtk.Orientation.VERTICAL}
            >
              <box orientation={Gtk.Orientation.HORIZONTAL} spacing={12}>
                <label
                  cssClasses={["toast-title"]}
                  label={item.title}
                  halign={Gtk.Align.START}
                  hexpand
                />
                <button
                  cssClasses={["toast-close"]}
                  label="✕"
                  onClicked={() => dismissMetroToast(item.id)}
                />
              </box>
              <label
                cssClasses={["toast-body"]}
                label={item.body}
                halign={Gtk.Align.START}
                wrap
              />
            </box>
          )}
        </For>
      </box>
    </window>
  );
}
