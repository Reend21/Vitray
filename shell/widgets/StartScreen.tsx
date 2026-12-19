import app from "ags/gtk4/app";
import { For, createState, type Accessor } from "ags";
import { execAsync } from "ags/process";
import { Astal, Gdk, Gtk } from "ags/gtk4";
import GLib from "gi://GLib";
import Gio from "gi://Gio";
import { MusicLiveTile, StaticMetroTile, WeatherLiveTile } from "./LiveTile.tsx";

export interface StartScreenProps {
  visible: Accessor<boolean>;
  setVisible: (v: boolean) => void;
  onOpenSettings: () => void;
}

interface IndexedApp {
  id: string;
  name: string;
  description: string;
  iconName: string;
  launch: () => void;
}

function launchCommand(cmd: string, setVisible: (v: boolean) => void): void {
  setVisible(false);
  execAsync(["sh", "-c", cmd]).catch(() => {});
}

function loadSystemApps(setVisible: (v: boolean) => void): IndexedApp[] {
  const seen = new Set<string>();
  const apps: IndexedApp[] = [];

  for (const info of Gio.AppInfo.get_all()) {
    if (!info.should_show()) continue;
    const id = info.get_id() ?? "";
    const name = info.get_display_name() || info.get_name();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());

    const icon = info.get_icon();
    let iconName = "application-x-executable-symbolic";
    if (icon instanceof Gio.ThemedIcon) {
      const names = icon.get_names();
      if (names.length > 0 && names[0]) {
        iconName = names[0];
      }
    }

    apps.push({
      id,
      name,
      description: info.get_description() ?? "",
      iconName,
      launch: () => {
        setVisible(false);
        try {
          info.launch([], null);
        } catch {
          // fallback if app info cannot be launched directly
        }
      },
    });
  }

  apps.sort((a, b) => a.name.localeCompare(b.name));
  return apps;
}

export default function StartScreen({
  visible,
  setVisible,
  onOpenSettings,
}: StartScreenProps) {
  const realName = GLib.get_real_name() || GLib.get_user_name() || "Metro User";
  const userName = GLib.get_user_name() || "user";
  const initials = realName.slice(0, 1).toUpperCase();

  const [viewMode, setViewMode] = createState<"tiles" | "apps">("tiles");
  const [searchQuery, setSearchQuery] = createState("");
  const [allApps, setAllApps] = createState<IndexedApp[]>(
    loadSystemApps(setVisible),
  );

  const filteredApps = searchQuery((q) => {
    const query = q.trim().toLowerCase();
    const list = allApps();
    if (!query) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(query) ||
        a.description.toLowerCase().includes(query),
    );
  });

  const APPS_PER_ROW = 4;
  const filteredAppRows = filteredApps((list) => {
    const rows: Array<Array<IndexedApp | null>> = [];
    for (let i = 0; i < list.length; i += APPS_PER_ROW) {
      const slice: Array<IndexedApp | null> = list.slice(i, i + APPS_PER_ROW);
      while (slice.length < APPS_PER_ROW) {
        slice.push(null);
      }
      rows.push(slice);
    }
    return rows;
  });

  const openAllApps = () => {
    setAllApps(loadSystemApps(setVisible));
    setSearchQuery("");
    setViewMode("apps");
  };

  return (
    <window
      name="metro-start"
      namespace="metro-start"
      application={app}
      anchor={
        Astal.WindowAnchor.TOP |
        Astal.WindowAnchor.BOTTOM |
        Astal.WindowAnchor.LEFT |
        Astal.WindowAnchor.RIGHT
      }
      layer={Astal.Layer.TOP}
      exclusivity={Astal.Exclusivity.IGNORE}
      marginBottom={44}
      keymode={Astal.Keymode.ON_DEMAND}
      visible={visible}
      $={(self) => {
        self.connect("notify::visible", () => {
          if (!self.visible) {
            setViewMode("tiles");
            setSearchQuery("");
          }
        });
        const keyCtrl = new Gtk.EventControllerKey();
        keyCtrl.connect("key-pressed", (_ctrl, keyval) => {
          if (keyval === Gdk.KEY_Escape) {
            if (viewMode() === "apps") {
              setViewMode("tiles");
            } else {
              setVisible(false);
            }
            return true;
          }
          return false;
        });
        self.add_controller(keyCtrl);
      }}
    >
      <box
        cssClasses={["start-screen"]}
        orientation={Gtk.Orientation.VERTICAL}
        hexpand
        vexpand
      >
        {/* Top Header: "Start" / "Apps" (Fira Sans Light 56px) + User Profile Badge */}
        <box
          cssClasses={["start-header"]}
          orientation={Gtk.Orientation.HORIZONTAL}
          hexpand
        >
          <label
            cssClasses={["start-title"]}
            label={viewMode((m) => (m === "apps" ? "Apps" : "Start"))}
            halign={Gtk.Align.START}
            valign={Gtk.Align.CENTER}
            hexpand
          />
          <button
            cssClasses={["start-user-badge"]}
            onClicked={() => {
              setVisible(false);
              onOpenSettings();
            }}
          >
            <box orientation={Gtk.Orientation.HORIZONTAL} spacing={12}>
              <box
                orientation={Gtk.Orientation.VERTICAL}
                valign={Gtk.Align.CENTER}
              >
                <label
                  cssClasses={["start-user-name"]}
                  label={realName}
                  halign={Gtk.Align.END}
                />
                <label
                  cssClasses={["start-user-sub"]}
                  label={userName}
                  halign={Gtk.Align.END}
                />
              </box>
              <label
                cssClasses={["start-user-avatar"]}
                label={initials}
                halign={Gtk.Align.CENTER}
                valign={Gtk.Align.CENTER}
              />
            </box>
          </button>
        </box>

        {/* Main View Switcher: Start Tiles <-> All Apps (Windows 8.1 Slide) */}
        <stack
          transitionType={Gtk.StackTransitionType.SLIDE_UP_DOWN}
          transitionDuration={260}
          visibleChildName={viewMode}
          hexpand
          vexpand
        >
          {/* Page 1: Monochrome Tile Grid */}
          <box
            $type="named"
            name="tiles"
            orientation={Gtk.Orientation.VERTICAL}
            hexpand
            vexpand
          >
            <scrolledwindow
              cssClasses={["start-scroll"]}
              hscrollbarPolicy={Gtk.PolicyType.AUTOMATIC}
              vscrollbarPolicy={Gtk.PolicyType.NEVER}
              hexpand
              vexpand
              $={(sw) => {
                const scrollCtrl = new Gtk.EventControllerScroll({
                  flags: Gtk.EventControllerScrollFlags.VERTICAL,
                });
                scrollCtrl.connect("scroll", (_ctrl, _dx, dy) => {
                  const adj = sw.get_hadjustment();
                  if (adj) {
                    adj.set_value(adj.get_value() + dy * 72);
                  }
                  return true;
                });
                sw.add_controller(scrollCtrl);
              }}
            >
              <box
                cssClasses={["tile-groups-row"]}
                orientation={Gtk.Orientation.HORIZONTAL}
                valign={Gtk.Align.START}
              >
                {/* Group 1: Essentials */}
                <box
                  cssClasses={["tile-group"]}
                  orientation={Gtk.Orientation.VERTICAL}
                >
                  <label
                    cssClasses={["tile-group-title"]}
                    label="Essentials"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                      <StaticMetroTile
                        label="Desktop"
                        iconName="user-desktop-symbolic"
                        size="2x1"
                        onClick={() => setVisible(false)}
                      />
                      <StaticMetroTile
                        label="Terminal"
                        iconName="utilities-terminal-symbolic"
                        size="1x1"
                        onClick={() =>
                          launchCommand("kitty || foot || alacritty", setVisible)
                        }
                      />
                    </box>
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                      <StaticMetroTile
                        label="Files"
                        iconName="system-file-manager-symbolic"
                        size="1x1"
                        onClick={() =>
                          launchCommand("nautilus || thunar || dolphin", setVisible)
                        }
                      />
                      <StaticMetroTile
                        label="Browser"
                        iconName="web-browser-symbolic"
                        size="2x1"
                        onClick={() =>
                          launchCommand("firefox || chromium", setVisible)
                        }
                      />
                    </box>
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                      <StaticMetroTile
                        label="PC Settings"
                        iconName="emblem-system-symbolic"
                        size="2x1"
                        onClick={() => {
                          setVisible(false);
                          onOpenSettings();
                        }}
                      />
                      <StaticMetroTile
                        label="Editor"
                        iconName="accessories-text-editor-symbolic"
                        size="1x1"
                        onClick={() => launchCommand("code || gedit", setVisible)}
                      />
                    </box>
                  </box>
                </box>

                {/* Group 2: Live Tiles (Music & Weather) */}
                <box
                  cssClasses={["tile-group"]}
                  orientation={Gtk.Orientation.VERTICAL}
                >
                  <label
                    cssClasses={["tile-group-title"]}
                    label="Live & Media"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                    <WeatherLiveTile />
                    <MusicLiveTile
                      size="2x2"
                      onOpen={() =>
                        launchCommand("rhythmbox || spotify", setVisible)
                      }
                    />
                  </box>
                </box>

                {/* Group 3: System & Utilities */}
                <box
                  cssClasses={["tile-group"]}
                  orientation={Gtk.Orientation.VERTICAL}
                >
                  <label
                    cssClasses={["tile-group-title"]}
                    label="System"
                    halign={Gtk.Align.START}
                  />
                  <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                      <StaticMetroTile
                        label="System Monitor"
                        iconName="utilities-system-monitor-symbolic"
                        size="2x1"
                        onClick={() =>
                          launchCommand(
                            "gnome-system-monitor || btop",
                            setVisible,
                          )
                        }
                      />
                    </box>
                    <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                      <StaticMetroTile
                        label="Calculator"
                        iconName="accessories-calculator-symbolic"
                        size="1x1"
                        onClick={() =>
                          launchCommand(
                            "gnome-calculator || qalculate-gtk",
                            setVisible,
                          )
                        }
                      />
                      <StaticMetroTile
                        label="Power"
                        iconName="system-shutdown-symbolic"
                        size="1x1"
                        onClick={() => setVisible(false)}
                      />
                    </box>
                  </box>
                </box>
              </box>
            </scrolledwindow>

            {/* Bottom-Left Windows 8.1 Down Arrow Button -> All Apps */}
            <box cssClasses={["start-footer"]} orientation={Gtk.Orientation.HORIZONTAL}>
              <button
                cssClasses={["start-toggle-apps-btn"]}
                tooltipText="All apps"
                onClicked={openAllApps}
              >
                <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                  <image iconName="pan-down-symbolic" pixelSize={20} />
                  <label
                    cssClasses={["start-toggle-apps-label"]}
                    label="All apps"
                  />
                </box>
              </button>
              <box hexpand />
            </box>
          </box>

          {/* Page 2: All Apps Drawer */}
          <box
            $type="named"
            name="apps"
            orientation={Gtk.Orientation.VERTICAL}
            hexpand
            vexpand
          >
            <box
              cssClasses={["all-apps-toolbar"]}
              orientation={Gtk.Orientation.HORIZONTAL}
              spacing={16}
            >
              <entry
                cssClasses={["all-apps-search"]}
                placeholderText="Search apps..."
                text={searchQuery}
                $={(self) => {
                  self.connect("changed", () => setSearchQuery(self.text));
                }}
              />
              <label
                cssClasses={["all-apps-count"]}
                label={filteredApps((list) => `${list.length} apps`)}
                valign={Gtk.Align.CENTER}
              />
            </box>

            <scrolledwindow
              hscrollbarPolicy={Gtk.PolicyType.NEVER}
              vscrollbarPolicy={Gtk.PolicyType.AUTOMATIC}
              hexpand
              vexpand
            >
              <box
                cssClasses={["all-apps-grid"]}
                orientation={Gtk.Orientation.VERTICAL}
                spacing={8}
              >
                <For each={filteredAppRows}>
                  {(row) => (
                    <box
                      orientation={Gtk.Orientation.HORIZONTAL}
                      spacing={8}
                      homogeneous
                    >
                      {row.map((appItem) =>
                        appItem ? (
                          <button
                            cssClasses={["all-app-item"]}
                            onClicked={appItem.launch}
                          >
                            <box
                              orientation={Gtk.Orientation.HORIZONTAL}
                              spacing={12}
                            >
                              <box
                                cssClasses={["all-app-icon-box"]}
                                halign={Gtk.Align.CENTER}
                                valign={Gtk.Align.CENTER}
                              >
                                <image
                                  iconName={appItem.iconName}
                                  pixelSize={22}
                                  halign={Gtk.Align.CENTER}
                                  valign={Gtk.Align.CENTER}
                                />
                              </box>
                              <box
                                orientation={Gtk.Orientation.VERTICAL}
                                valign={Gtk.Align.CENTER}
                                hexpand
                              >
                                <label
                                  cssClasses={["all-app-name"]}
                                  label={appItem.name}
                                  halign={Gtk.Align.START}
                                  ellipsize={3}
                                />
                                <label
                                  cssClasses={["all-app-sub"]}
                                  label={appItem.description || appItem.id}
                                  halign={Gtk.Align.START}
                                  ellipsize={3}
                                />
                              </box>
                            </box>
                          </button>
                        ) : (
                          <box />
                        ),
                      )}
                    </box>
                  )}
                </For>
              </box>
            </scrolledwindow>

            {/* Bottom-Left Up Arrow Button -> Back to Start Tiles */}
            <box cssClasses={["start-footer"]} orientation={Gtk.Orientation.HORIZONTAL}>
              <button
                cssClasses={["start-toggle-apps-btn"]}
                tooltipText="Back to Start"
                onClicked={() => setViewMode("tiles")}
              >
                <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                  <image iconName="pan-up-symbolic" pixelSize={20} />
                  <label
                    cssClasses={["start-toggle-apps-label"]}
                    label="Back to Start"
                  />
                </box>
              </button>
              <box hexpand />
            </box>
          </box>
        </stack>
      </box>
    </window>
  );
}
