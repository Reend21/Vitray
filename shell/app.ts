import app from "ags/gtk4/app";
import { createState } from "ags";
import style from "./styles/main.scss";
import Desktop from "./widgets/Desktop.tsx";
import StartScreen from "./widgets/StartScreen.tsx";
import CharmsBar, {
  CharmsHotCorner,
  captureMetroScreenshot,
} from "./widgets/CharmsBar.tsx";
import Taskbar from "./widgets/Taskbar.tsx";
import NotificationToast from "./widgets/NotificationToast.tsx";
import MetroSettings from "./apps/MetroSettings.tsx";

const [startVisible, setStartVisible] = createState(true);
const [charmsVisible, setCharmsVisible] = createState(false);
const [settingsVisible, setSettingsVisible] = createState(false);

function toggleStart(): void {
  print(`[vitray] toggleStart (was ${startVisible()})`);
  setCharmsVisible(false);
  setSettingsVisible(false);
  setStartVisible(!startVisible());
}

function showCharms(): void {
  print("[vitray] showCharms");
  setCharmsVisible(true);
}

function toggleCharms(): void {
  print(`[vitray] toggleCharms (was ${charmsVisible()})`);
  setCharmsVisible(!charmsVisible());
}

function openSettings(): void {
  print("[vitray] openSettings");
  setStartVisible(false);
  setCharmsVisible(false);
  setSettingsVisible(true);
}

function showDesktop(): void {
  print("[vitray] showDesktop");
  setStartVisible(false);
  setCharmsVisible(false);
  setSettingsVisible(false);
}

app.start({
  instanceName: "frutiger-metro-shell",
  css: style,
  requestHandler(argv: string[], res: (response: string) => void) {
    const request = (argv[0] ?? "").trim();
    switch (request) {
      case "toggle-start":
        toggleStart();
        res("ok");
        break;
      case "toggle-charms":
        toggleCharms();
        res("ok");
        break;
      case "show-charms":
        showCharms();
        res("ok");
        break;
      case "open-settings":
        openSettings();
        res("ok");
        break;
      case "show-desktop":
        showDesktop();
        res("ok");
        break;
      case "share-screenshot":
        captureMetroScreenshot();
        res("ok");
        break;
      default:
        res(`unknown-request:${request}`);
        break;
    }
  },
  main() {
    // Map background wallpaper first, then lower layer surfaces so Taskbar and CharmsHotCorner stay above StartScreen
    Desktop();
    StartScreen({
      visible: startVisible,
      setVisible: setStartVisible,
      onOpenSettings: openSettings,
    });
    Taskbar({
      visible: startVisible((v) => !v),
      startVisible,
      settingsVisible,
      onToggleStart: toggleStart,
      onOpenSettings: openSettings,
      onToggleCharms: toggleCharms,
      onShowDesktop: showDesktop,
    });
    MetroSettings({
      visible: settingsVisible,
      setVisible: setSettingsVisible,
    });
    CharmsBar({
      visible: charmsVisible,
      setVisible: setCharmsVisible,
      onToggleStart: toggleStart,
      onOpenSettings: openSettings,
    });
    CharmsHotCorner({
      visible: charmsVisible((v) => !v),
      onTrigger: showCharms,
    });
    NotificationToast();
  },
});
