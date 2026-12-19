import { createState } from "ags";
import Mpris from "gi://AstalMpris";

export interface MediaState {
  hasPlayer: boolean;
  title: string;
  artist: string;
  album: string;
  coverArt: string;
  isPlaying: boolean;
  identity: string;
}

const DEFAULT_MEDIA: MediaState = {
  hasPlayer: false,
  title: "Music",
  artist: "No media playing",
  album: "",
  coverArt: "",
  isPlaying: false,
  identity: "Media Player",
};

class MediaService {
  private mpris = Mpris.get_default();
  private activePlayer: Mpris.Player | null = null;
  private playerSignalIds: number[] = [];

  private readonly _state = createState<MediaState>(DEFAULT_MEDIA);
  public readonly state = this._state[0];
  private readonly setState = this._state[1];

  constructor() {
    this.mpris.connect("player-added", () => this.syncPlayers());
    this.mpris.connect("player-closed", () => this.syncPlayers());
    this.syncPlayers();
  }

  private clearPlayerSignals(): void {
    if (!this.activePlayer) return;
    for (const id of this.playerSignalIds) {
      this.activePlayer.disconnect(id);
    }
    this.playerSignalIds = [];
  }

  private syncPlayers(): void {
    const players = this.mpris.get_players();
    const playing = players.find(
      (p) => p.playbackStatus === Mpris.PlaybackStatus.PLAYING,
    );
    const chosen = playing ?? players[0] ?? null;

    if (chosen !== this.activePlayer) {
      this.clearPlayerSignals();
      this.activePlayer = chosen;

      if (this.activePlayer) {
        const props = [
          "notify::title",
          "notify::artist",
          "notify::album",
          "notify::cover-art",
          "notify::playback-status",
        ];
        for (const sig of props) {
          this.playerSignalIds.push(
            this.activePlayer.connect(sig, () => this.emitState()),
          );
        }
      }
    }

    this.emitState();
  }

  private emitState(): void {
    const p = this.activePlayer;
    if (!p) {
      this.setState(DEFAULT_MEDIA);
      return;
    }

    this.setState({
      hasPlayer: true,
      title: p.title || "Unknown Track",
      artist: p.artist || p.identity || "Unknown Artist",
      album: p.album || "",
      coverArt: p.coverArt || "",
      isPlaying: p.playbackStatus === Mpris.PlaybackStatus.PLAYING,
      identity: p.identity || "Media Player",
    });
  }

  public playPause(): void {
    this.activePlayer?.play_pause();
  }

  public next(): void {
    this.activePlayer?.next();
  }

  public previous(): void {
    this.activePlayer?.previous();
  }
}

export const mediaService = new MediaService();
