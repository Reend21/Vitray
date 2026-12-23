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
      marginBottom={0}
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
        {/* Top Header: "Start" / "Apps" (Fira Sans Light) + User, Power, Search */}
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
          <box
            cssClasses={["start-header-actions"]}
            orientation={Gtk.Orientation.HORIZONTAL}
            valign={Gtk.Align.CENTER}
            spacing={6}
          >
            <button
              cssClasses={["start-user-badge"]}
              tooltipText={`${realName} (${userName})`}
              onClicked={() => {
                setVisible(false);
                onOpenSettings();
              }}
            >
              <box orientation={Gtk.Orientation.HORIZONTAL} spacing={12}>
                <label
                  cssClasses={["start-user-name"]}
                  label={userName}
                  valign={Gtk.Align.CENTER}
                />
                <box
                  cssClasses={["start-user-avatar"]}
                  halign={Gtk.Align.CENTER}
                  valign={Gtk.Align.CENTER}
                >
                  <image
                    iconName="avatar-default-symbolic"
                    pixelSize={24}
                    halign={Gtk.Align.CENTER}
                    valign={Gtk.Align.CENTER}
                  />
                </box>
              </box>
            </button>

            <button
              cssClasses={["start-action-btn"]}
              widthRequest={40}
              heightRequest={40}
              tooltipText="Power"
              onClicked={() =>
                launchCommand("systemctl poweroff || loginctl poweroff", setVisible)
              }
            >
              <image iconName="system-shutdown-symbolic" pixelSize={20} />
            </button>

            <button
              cssClasses={["start-action-btn"]}
              widthRequest={40}
              heightRequest={40}
              tooltipText="Search apps"
              onClicked={openAllApps}
            >
              <image iconName="system-search-symbolic" pixelSize={20} />
            </button>
          </box>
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
                {/* Group 1: Main Start Grid (5x1x1 width, matching Start-Screen.png) */}
                <box
                  cssClasses={["tile-group"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={8}
                >
                  {/* Rows 1 & 2: [Mail + Music] | [Weather 2x2] | [Health 1x1] */}
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                      <StaticMetroTile
                        label="Mail"
                        iconName="mail-unread-symbolic"
                        size="2x1"
                        accent="cyan"
                        onClick={() =>
                          launchCommand("thunderbird || geary || xdg-open mailto:", setVisible)
                        }
                      />
                      <MusicLiveTile
                        size="2x1"
                        onOpen={() =>
                          launchCommand("rhythmbox || spotify", setVisible)
                        }
                      />
                    </box>

                    <WeatherLiveTile size="2x2" />

                    <box orientation={Gtk.Orientation.VERTICAL} valign={Gtk.Align.START}>
                      <StaticMetroTile
                        label="Health"
                        iconName="emblem-favorite-symbolic"
                        size="1x1"
                        accent="orange"
                        onClick={() =>
                          launchCommand("gnome-system-monitor || btop", setVisible)
                        }
                      />
                    </box>
                  </box>

                  {/* Row 3: [People] [Chat] [Browser] [Mini Cluster: Video/Audio/Games/Camera] */}
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="People"
                      iconName="system-users-symbolic"
                      size="1x1"
                      accent="orange"
                      onClick={() =>
                        launchCommand("gnome-contacts || thunderbird", setVisible)
                      }
                    />
                    <StaticMetroTile
                      label="Chat"
                      iconName="user-available-symbolic"
                      size="1x1"
                      accent="sky"
                      onClick={() =>
                        launchCommand("discord || telegram-desktop || element-desktop", setVisible)
                      }
                    />
                    <StaticMetroTile
                      label="Browser"
                      iconName="web-browser-symbolic"
                      size="1x1"
                      accent="blue"
                      onClick={() =>
                        launchCommand("firefox || chromium || google-chrome", setVisible)
                      }
                    />
                    <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                      <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                        <StaticMetroTile
                          label="Video"
                          iconName="video-x-generic-symbolic"
                          size="small"
                          accent="crimson"
                          onClick={() =>
                            launchCommand("vlc || mpv || totem", setVisible)
                          }
                        />
                        <StaticMetroTile
                          label="Audio"
                          iconName="audio-headphones-symbolic"
                          size="small"
                          accent="orange"
                          onClick={() =>
                            launchCommand("rhythmbox || spotify", setVisible)
                          }
                        />
                      </box>
                      <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                        <StaticMetroTile
                          label="Games"
                          iconName="input-gaming-symbolic"
                          size="small"
                          accent="green"
                          onClick={() =>
                            launchCommand("steam || lutris", setVisible)
                          }
                        />
                        <StaticMetroTile
                          label="Camera"
                          iconName="camera-photo-symbolic"
                          size="small"
                          accent="magenta"
                          onClick={() =>
                            launchCommand("snapshot || cheese", setVisible)
                          }
                        />
                      </box>
                    </box>
                  </box>

                  {/* Row 4: [Desktop preview] [Mini Cluster: Settings/Terminal/Files/Editor] [Help] [Cloud] */}
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="Desktop"
                      iconName="user-desktop-symbolic"
                      size="1x1"
                      accent="amber"
                      extraClasses={["desktop-preview-tile"]}
                      onClick={() => setVisible(false)}
                    />
                    <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                      <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                        <StaticMetroTile
                          label="PC Settings"
                          iconName="preferences-system-symbolic"
                          size="small"
                          accent="purple"
                          onClick={() => {
                            setVisible(false);
                            onOpenSettings();
                          }}
                        />
                        <StaticMetroTile
                          label="Terminal"
                          iconName="utilities-terminal-symbolic"
                          size="small"
                          accent="navy"
                          onClick={() =>
                            launchCommand("kitty || foot || alacritty", setVisible)
                          }
                        />
                      </box>
                      <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                        <StaticMetroTile
                          label="Files"
                          iconName="system-file-manager-symbolic"
                          size="small"
                          accent="cyan"
                          onClick={() =>
                            launchCommand("nautilus || thunar || dolphin", setVisible)
                          }
                        />
                        <StaticMetroTile
                          label="Editor"
                          iconName="accessories-text-editor-symbolic"
                          size="small"
                          accent="orange"
                          onClick={() =>
                            launchCommand("code || gedit", setVisible)
                          }
                        />
                      </box>
                    </box>
                    <StaticMetroTile
                      label="Help & Tips"
                      iconName="dialog-question-symbolic"
                      size="1x1"
                      accent="orange"
                      onClick={() => {
                        setVisible(false);
                        onOpenSettings();
                      }}
                    />
                    <StaticMetroTile
                      label="Cloud"
                      iconName="weather-overcast-symbolic"
                      size="1x1"
                      accent="navy"
                      onClick={() =>
                        launchCommand("nautilus || thunar || dolphin", setVisible)
                      }
                    />
                  </box>

                  {/* Row 5: [Calendar 2x1] [Notes 1x1] [Photos 1x1] */}
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="Calendar"
                      iconName="x-office-calendar-symbolic"
                      size="2x1"
                      accent="purple"
                      onClick={() =>
                        launchCommand("gnome-calendar || thunderbird", setVisible)
                      }
                    />
                    <StaticMetroTile
                      label="Notes"
                      iconName="accessories-text-editor-symbolic"
                      size="1x1"
                      accent="plum"
                      onClick={() =>
                        launchCommand("obsidian || code || gedit", setVisible)
                      }
                    />
                    <StaticMetroTile
                      label="Photos"
                      iconName="image-x-generic-symbolic"
                      size="1x1"
                      accent="teal-deep"
                      onClick={() =>
                        launchCommand("loupe || eog || gwenview", setVisible)
                      }
                    />
                  </box>

                  {/* Row 6: [System Monitor 2x1] [News 2x1] */}
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="System"
                      iconName="utilities-system-monitor-symbolic"
                      size="2x1"
                      accent="green"
                      onClick={() =>
                        launchCommand(
                          "gnome-system-monitor || btop",
                          setVisible,
                        )
                      }
                    />
                    <StaticMetroTile
                      label="News"
                      iconName="document-open-recent-symbolic"
                      size="2x1"
                      accent="crimson"
                      onClick={() =>
                        launchCommand("firefox || chromium", setVisible)
                      }
                    />
                  </box>
                </box>

                {/* Group 2: Right Secondary Group (2x2 width, matching Start-Screen.png) */}
                <box
                  cssClasses={["tile-group"]}
                  orientation={Gtk.Orientation.VERTICAL}
                  spacing={8}
                >
                  <StaticMetroTile
                    label="Store"
                    iconName="system-software-install-symbolic"
                    size="2x2"
                    accent="green"
                    onClick={() =>
                      launchCommand(
                        "gnome-software || discover || pamac-manager",
                        setVisible,
                      )
                    }
                  />
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="Calculator"
                      iconName="accessories-calculator-symbolic"
                      size="1x1"
                      accent="teal-deep"
                      onClick={() =>
                        launchCommand(
                          "gnome-calculator || qalculate-gtk",
                          setVisible,
                        )
                      }
                    />
                    <StaticMetroTile
                      label="Maps"
                      iconName="mark-location-symbolic"
                      size="1x1"
                      accent="magenta"
                      onClick={() =>
                        launchCommand("gnome-maps || firefox", setVisible)
                      }
                    />
                  </box>
                  <box orientation={Gtk.Orientation.HORIZONTAL} spacing={8}>
                    <StaticMetroTile
                      label="Reading"
                      iconName="accessories-dictionary-symbolic"
                      size="1x1"
                      accent="crimson"
                      onClick={() =>
                        launchCommand("evince || okular", setVisible)
                      }
                    />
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
