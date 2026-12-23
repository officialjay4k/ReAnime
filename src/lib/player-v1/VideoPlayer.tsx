import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { 
  Play, Pause, Volume2, Volume1, VolumeX, Maximize, 
  Loader2, AlertCircle, RotateCcw, RotateCw, 
  Subtitles, Captions, CaptionsOff, SkipForward, Settings, ArrowLeft, RotateCcw as ResetIcon,
  Monitor, Check, Gauge, PictureInPicture2, Cast, Camera
} from 'lucide-react';
import GlassSlider from './GlassSlider';
import { loadPlayerLibs } from './playerLibs';
import { cueAt, loadSpriteSheet, type SpriteCue } from './seekPreview';

declare global {
  interface Window {
    Artplayer: any;
    Hls: any;
    artplayerPluginLibass: any;
  }
}

export interface VideoPlayerHandle {
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  isPaused: () => boolean;
  /** End of the buffered range, in seconds. */
  getBuffered: () => number;
  getVolume: () => number;
  setVolume: (value: number) => void;
  isMuted: () => boolean;
  toggleMute: () => void;
  /** Cycles captions off -> remembered track -> next -> off. */
  toggleCaptions: () => void;
  captionsOn: () => boolean;
}

interface VideoPlayerProps {
  streamUrl: string;
  isMp4: boolean;
  isIframe?: boolean;
  // Which audio rendition to prefer. Providers ship one manifest carrying both
  // Japanese and English tracks, and the Japanese one is marked DEFAULT=YES, so
  // hls.js picks it unless we override. Without this the DUB toggle is a no-op.
  audio?: 'sub' | 'dub';
  /**
   * Languages of the renditions the loaded manifest actually carries ("jpn", "eng").
   * The watch page uses it to tell a source that plays the requested track from one
   * that only has the other, so it can keep a playing source instead of swapping it.
   */
  onAudioTracks?: (langs: string[]) => void;
  subtitles?: { url: string; label: string; lang: string }[];
  intro?: { start: number; end: number };
  outro?: { start: number; end: number };
  /** WebVTT sprite sheet the provider publishes for the seek preview. */
  thumbnails?: string;
  autoPlay?: boolean;
  autoSkip?: boolean;
  autoNext?: boolean;
  /** Race playback pauses the moment the tab becomes hidden. */
  pauseOnHidden?: boolean;
  initialTime?: number;
  userId?: string;
  onProgress?: (time: number, immediate?: boolean) => void;
  onTimeUpdate?: (time: number, duration: number) => void;
  onEnded?: (position: number, duration: number) => void;
  onHeartbeat?: (position: number) => void;
  /** The 60-second payout ping, separate from the 10-second anti-cheat sampler. */
  onWatchMinute?: (position: number, duration: number) => void;
  /** Rendered in the top bar while the player is fullscreen (episode switcher). */
  episodeSwitcher?: ReactNode;
  /**
   * Element to make fullscreen. Defaults to the player root. Watch passes its
   * stage wrapper so the player can unmount during an episode swap without
   * removing the fullscreen element from the document.
   */
  fullscreenTargetRef?: RefObject<HTMLDivElement | null>;
  /**
   * Hides the player's own control overlay entirely (and its skip-intro pill).
   * The immersive watch page draws its own transport bar through `playerRef`.
   */
  hideChrome?: boolean;
  /** Still shown under the chrome until playback starts. */
  poster?: string;
  /** Guests are capped below 1080p to keep anonymous playback cheap. */
  maxHeight?: number;
  onError?: () => void;
  /** Server-stamped playhead that a non-host party member follows. */
  partySync?: {
    position: number;
    isPlaying: boolean;
    seq: number;
    snapshotAtMs?: number;
    serverNowMs?: number;
    receivedAtMs?: number;
    /** Legacy client-clock field kept for old callers. */
    sentAt?: number;
  } | null;
  /**
   * Server time (ms) of this viewer's own last playback write. Any snapshot at
   * or before it predates that write, so applying it would drag the viewer back
   * to the position the room had a moment ago — the "it keeps jumping back"
   * fight. Only the room knows when its own write landed.
   */
  partySyncFloorMs?: number;
  /** Fired on play, pause and seek so a party host can broadcast immediately. */
  /** `intent` is the viewer's play intent: it stays true across a source swap
   *  (where the element pauses with nothing buffered) and only a real pause clears it. */
  onPlaybackStateChange?: (position: number, isPlaying: boolean, intent: boolean) => void;
  /** Room-wide caption choice followed by every member. */
  subtitleSync?: { enabled: boolean; index?: number; label?: string; lang?: string } | null;
  /** Fired only for a local caption action, never when applying subtitleSync. */
  onSubtitleChange?: (state: { enabled: boolean; index?: number; label?: string; lang?: string }) => void;
  /** Party members without control see the player controls but cannot use playback actions. */
  playbackLocked?: boolean;
  /** Imperative controls for a dedicated room UI. */
  playerRef?: RefObject<VideoPlayerHandle | null>;
}

// Pick the audio rendition that matches the SUB/DUB toggle.
//
// Providers hand back one manifest holding several audio tracks (typically
// Japanese and English) and mark Japanese DEFAULT=YES, so hls.js plays Japanese
// no matter which toggle is active. We force the wanted track:
//   dub -> English
//   sub -> Japanese (or, if absent, the manifest's own default)
// Returns true when a switch was made.
function selectAudioTrack(hls: any, audio: 'sub' | 'dub'): boolean {
  const tracks = hls?.audioTracks || [];
  if (!tracks.length) return false;

  const langOf = (t: any) => String(t.lang || t.language || '').toLowerCase();
  const nameOf = (t: any) => String(t.name || t.label || '').toLowerCase();

  const isEnglish = (t: any) =>
    /^en/.test(langOf(t)) || /eng|english|dub/.test(langOf(t)) || /eng|english|dub/.test(nameOf(t));
  const isJapanese = (t: any) =>
    /^ja/.test(langOf(t)) || /jpn|japanese|native|jap/.test(langOf(t)) || /jpn|japanese|native|jap/.test(nameOf(t));

  const wanted = audio === 'dub'
    ? tracks.findIndex(isEnglish)
    : tracks.findIndex(isJapanese);

  // Fall back to the manifest default when the wanted language is not present
  // (e.g. a sub-only release has no English track).
  const target = wanted >= 0 ? wanted : tracks.findIndex((t: any) => t.default);

  if (target < 0) return false;

  // Assigned unconditionally: hls.js rebuilds the audio group when the level changes,
  // and its own equality check keeps a loaded track a no-op, while an unloaded one
  // (the case after our opening level pin) is reloaded. Skipping the assignment when
  // the index looked unchanged is what left multi-variant sources playing silent.
  hls.audioTrack = target;
  return true;
}

interface SubSettings {
  size: number;
  color: string;
  bg: string;
  font: string;
}

const DEFAULT_SUB_SETTINGS: SubSettings = {
  size: 24,
  color: '#ffffff',
  bg: 'rgba(0,0,0,0.5)',
  font: 'sans-serif'
};

const VOLUME_KEY = 'ch_volume';
const MUTED_KEY = 'ch_muted';
const QUALITY_KEY = 'ch_quality';

/** The rendition a viewer picked, kept across the remount a source swap causes:
 *  someone who dropped to 480p on mobile data should not be handed 1080p again
 *  because the host under them failed. `null` is ABR. */
function readQualityPref(): number | null {
  try {
    const raw = localStorage.getItem(QUALITY_KEY);
    const height = Number(raw);
    return raw && Number.isFinite(height) && height >= 144 ? height : null;
  } catch {
    return null;
  }
}

function persistQuality(height: number | null) {
  try {
    if (height === null) localStorage.removeItem(QUALITY_KEY);
    else localStorage.setItem(QUALITY_KEY, String(height));
  } catch {
    /* storage may be blocked */
  }
}

function persistVolume(level: number, muted: boolean) {
  try {
    localStorage.setItem(VOLUME_KEY, String(level));
    localStorage.setItem(MUTED_KEY, String(muted));
  } catch {
    /* storage may be blocked */
  }
}

const SUBTITLE_ENABLED_KEY = 'ch_subtitles_enabled';
const SUBTITLE_TRACK_KEY = 'ch_subtitle_track';

interface SubtitleTrackPreference {
  index: number;
  lang?: string;
  label?: string;
}

// iPhone Safari exposes no Fullscreen API for arbitrary elements, only the
// video element's native `webkitEnterFullscreen`. Keep the type here so the
// fallback is explicit rather than an `any` cast at the call site.
type IOSVideoElement = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

function isNativeVideoFullscreen(video?: HTMLVideoElement | null): boolean {
  return !!(video as IOSVideoElement | null)?.webkitDisplayingFullscreen;
}

function enterNativeVideoFullscreen(video?: HTMLVideoElement | null): boolean {
  const iosVideo = video as IOSVideoElement | null;
  if (!iosVideo?.webkitEnterFullscreen) return false;
  try {
    iosVideo.webkitEnterFullscreen();
    return true;
  } catch (err) {
    console.warn('Native video fullscreen failed:', err);
    return false;
  }
}

function readSubtitleEnabled(): boolean {
  try {
    return localStorage.getItem(SUBTITLE_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readSubtitleTrack(): SubtitleTrackPreference | null {
  try {
    const raw = localStorage.getItem(SUBTITLE_TRACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.index !== 'number') return null;
    return {
      index: parsed.index,
      lang: typeof parsed.lang === 'string' ? parsed.lang : undefined,
      label: typeof parsed.label === 'string' ? parsed.label : undefined,
    };
  } catch {
    return null;
  }
}

function saveSubtitlePreference(enabled: boolean, track?: SubtitleTrackPreference) {
  try {
    localStorage.setItem(SUBTITLE_ENABLED_KEY, String(enabled));
    if (track) localStorage.setItem(SUBTITLE_TRACK_KEY, JSON.stringify(track));
  } catch {
    // Storage can be unavailable in private mode; the in-memory refs still
    // carry the preference for this session.
  }
}

function resolveSubtitleIndex(
  subtitles: { url: string; label: string; lang: string }[],
  preference: SubtitleTrackPreference | null,
): number {
  if (!preference || subtitles.length === 0) return 0;
  // Providers often mark every English track with lang "en"; the label is the
  // only thing that distinguishes the release the viewer picked.
  if (preference.label) {
    const byLabel = subtitles.findIndex((sub) => sub.label === preference.label);
    if (byLabel >= 0) return byLabel;
  }
  if (preference.lang) {
    const byLang = subtitles.findIndex((sub) => sub.lang === preference.lang);
    if (byLang >= 0) return byLang;
  }
  return Math.min(Math.max(preference.index, 0), subtitles.length - 1);
}

function safeCss(value: unknown, property: string, fallback: string): string {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  return typeof CSS !== 'undefined' && CSS.supports(property, value) ? value : fallback;
}

export default function VideoPlayer({ 
  streamUrl, isMp4, isIframe, audio = 'sub', onAudioTracks, subtitles = [], intro, outro,
  autoPlay, autoSkip, autoNext, pauseOnHidden, initialTime, userId, thumbnails, onProgress, onTimeUpdate, onEnded, onHeartbeat, onWatchMinute, episodeSwitcher, hideChrome = false, poster, fullscreenTargetRef, maxHeight, onError, partySync, partySyncFloorMs = 0, onPlaybackStateChange, subtitleSync, onSubtitleChange, playbackLocked = false, playerRef
}: VideoPlayerProps) {
  const artContainerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<any>(null);
  const hlsRef = useRef<any>(null);
  const volTrackRef = useRef<HTMLDivElement>(null);
  const volMenuRef = useRef<HTMLDivElement>(null);
  const workerBlobUrlRef = useRef<string | null>(null);
  const wasmBlobUrlRef = useRef<string | null>(null);
  const nativeTrackRef = useRef<HTMLTrackElement | null>(null);
  const colorTrackRef = useRef<HTMLDivElement>(null);
  // The scrub preview: a hidden <video> fed the same source, seeked to the hovered
  // time and painted into a <canvas>. Providers ship no sprite sheet, so the frame
  // is grabbed live. It is created lazily on the first hover and torn down with the
  // player, so a viewer who never scrubs pays nothing.
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewHlsRef = useRef<any>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewSeekTimerRef = useRef<number | null>(null);
  const previewPendingTimeRef = useRef<number | null>(null);
  // Sprite cues for this source. Present for most providers, and when they are
  // the preview paints from an <img> offset instead of a seeked frame.
  const spriteCuesRef = useRef<SpriteCue[]>([]);
  const [previewTile, setPreviewTile] = useState<SpriteCue | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // The player's keyboard shortcuts read the live handlers through this ref, so
  // the single keydown listener never needs to be re-registered when a handler's
  // closure changes (and never captures a stale `isPlaying`, etc.).
  const keyHandlersRef = useRef<{
    togglePlay: () => void;
    skip: (amount: number) => void;
    toggleMute: () => void;
    toggleCaptions: () => void;
    toggleFullscreen: () => void;
    setVolume: (value: number) => void;
    getVolume: () => number;
    seekTo: (fraction: number) => void;
    setSpeed: (value: number) => void;
    getSpeed: () => number;
    togglePip: () => void;
  } | null>(null);
  const lastSavedTimeRef = useRef<number>(0);
  // The imperative handle is created once, when Artplayer starts, so it cannot
  // close over state that changes later. Everything stateful it needs is read
  // through this ref, which is refreshed on every render.
  const liveApiRef = useRef<{
    toggleMute: () => void;
    setVolume: (value: number) => void;
    toggleCaptions: () => void;
    getVolume: () => number;
    isMuted: () => boolean;
    captionsOn: () => boolean;
    getBuffered: () => number;
  } | null>(null);
  const lastDurationRef = useRef<number>(0);
  // Where this episode should resume, and whether that seek has landed yet.
  // `MANIFEST_PARSED` fires while the media is still unseekable, so a
  // `currentTime` assigned there is discarded and playback restarts at zero —
  // which then overwrote the stored position with the first few seconds played.
  const resumeTargetRef = useRef<number>(initialTime && initialTime > 0 ? initialTime : 0);
  const resumePendingRef = useRef<boolean>(!!(initialTime && initialTime > 0));
  // The anti-cheat sampler: the latest heartbeat callback and the newest known
  // position, so the 10-second interval below always reports fresh values
  // without needing to be re-created on every render.
  const onHeartbeatRef = useRef<((position: number) => void) | undefined>(onHeartbeat);
  const latestPositionRef = useRef<number>(initialTime || 0);
  onHeartbeatRef.current = onHeartbeat;
  // The payout sampler reads the same position but runs on its own 60-second
  // clock, so anti-cheat tuning and payout ticking stay independent.
  const onWatchMinuteRef = useRef<((position: number, duration: number) => void) | undefined>(onWatchMinute);
  onWatchMinuteRef.current = onWatchMinute;
  // The unload flush runs from a listener registered once per stream, so it
  // reads the handler through a ref rather than capturing the first closure.
  // v1 calls hide() unguarded; the plugin dereferences its libass instance, which
  // is null until the worker has produced a canvas. Swallow that early call.
  const hideLibass = () => {
    try {
      artRef.current?.plugins?.artplayerPluginLibass?.hide();
    } catch {
      /* libass not initialised yet */
    }
  };

  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  // The ended listener is registered once per stream, so it must read the
  // newest handler. Otherwise toggling Auto Next after the player mounts leaves
  // the listener calling an old closure that still thinks auto-next is off.
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);
  onPlaybackStateChangeRef.current = onPlaybackStateChange;
  // Auto-skip is read on every timeupdate, so it lives in a ref: keeping it in
  // the setup effect's dependency list rebuilt ArtPlayer on each toggle, which
  // blanked the picture and reloaded the stream for a switch that only decides
  // whether the intro marker jumps the playhead.
  const autoSkipRef = useRef(!!autoSkip);
  autoSkipRef.current = !!autoSkip;
  const lastLocalPlaybackActionRef = useRef(0);
  
  useEffect(() => {
		// party sync is not part of this port
  }, [partySync?.seq, partySync?.snapshotAtMs, partySync?.serverNowMs, partySync?.receivedAtMs]);

  const subtitleEnabledRef = useRef(readSubtitleEnabled());
  const subtitleTrackRef = useRef<SubtitleTrackPreference | null>(readSubtitleTrack());

  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => {
    const target = fullscreenTargetRef?.current ?? containerRef.current;
    return !!target && (document.fullscreenElement === target || isNativeVideoFullscreen(artRef.current?.video));
  });
  const [isLoading, setIsLoading] = useState(true);
  // What the spinner is waiting on. A generic "Loading" says nothing when a source takes
  // four seconds: the manifest fetch, the subtitle tracks and the first buffer are three
  // different waits and only one of them is slow at a time.
  const [stage, setStage] = useState<'manifest' | 'subtitles' | 'buffering'>('manifest');
  const [error, setError] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!audioNotice) return;
    const timer = window.setTimeout(() => setAudioNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [audioNotice]);
  
  const [currentTime, setCurrentTime] = useState(initialTime || 0);
  const [duration, setDuration] = useState(0);
  // Read synchronously so the first paint already carries the viewer's level;
  // a post-mount effect would flash the default 100% and then jump.
  const [volume, setVolume] = useState(() => {
    try {
      const raw = localStorage.getItem(VOLUME_KEY);
      if (raw === null) return 1;
      const value = Number(raw);
      return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
    } catch {
      return 1;
    }
  });
  const [isMuted, setIsMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  
  // Mirrors for the Artplayer callbacks, which are registered once.
  const stallTimerRef = useRef<number | null>(null);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(isMuted);
  volumeRef.current = volume;
  mutedRef.current = isMuted;

  const [showControls, setShowControls] = useState(true);
  // A paused player is not a black rectangle: the episode still stays over the
  // video until someone presses play, because a stream often opens on a black
  // fade and browsers decode no frame until playback starts.
  const [started, setStarted] = useState(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const showSubsMenuRef = useRef(false);
  const showQualityMenuRef = useRef(false);
  const showVolMenuRef = useRef(false);
  const showSpeedMenuRef = useRef(false);
  const scrubbingRef = useRef(false);
  
  const [showSkipBtn, setShowSkipBtn] = useState<{label: string, time: number} | null>(null);
  const [showSubsMenu, setShowSubsMenu] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showVolMenu, setShowVolMenu] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('ch_playback_rate'));
      return saved > 0 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [pipActive, setPipActive] = useState(false);
  const [canPip, setCanPip] = useState(false);
  const [canCast, setCanCast] = useState(false);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingVol, setIsDraggingVol] = useState(false);
  const [isDraggingColor, setIsDraggingColor] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [activeSubIndex, setActiveSubIndex] = useState<number | null>(null);
  // English leads the list: the reference player lists it first, and the index is
  // kept alongside so a click still addresses the original track.
  const subtitleOptions = useMemo(() => {
    const rank = (sub: { label?: string; lang?: string }) => {
      const key = `${sub.lang ?? ''} ${sub.label ?? ''}`.toLowerCase();
      if (/\b(en|eng|english)\b/.test(key)) return 0;
      if (/\b(ja|jp|jpn|japanese)\b/.test(key)) return 2;
      return 1;
    };
    return subtitles
      .map((sub: { url: string; label: string; lang: string }, index: number) => ({ sub, index }))
      .sort((a, b) => rank(a.sub) - rank(b.sub) || a.index - b.index);
  }, [subtitles]);

  const [qualityLevels, setQualityLevels] = useState<{ height: number; index: number }[]>([]);
  const [currentQuality, setCurrentQuality] = useState<'auto' | number>('auto');

  const [showSubSettings, setShowSubSettings] = useState(false);
  const [subSettings, setSubSettings] = useState<SubSettings>(() => {
    try {
      const saved = localStorage.getItem('ch_sub_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_SUB_SETTINGS, ...parsed };
      }
    } catch (e) {}
    return DEFAULT_SUB_SETTINGS;
  });
  const lastSavedSubSettingsRef = useRef(JSON.stringify(subSettings));
  const remoteSubSettingsRef = useRef(false);
  const subSettingsSaveTimerRef = useRef<number | null>(null);

  // Listen for realtime sync from other devices
  useEffect(() => {
    const handleSync = () => {
      try {
        const saved = localStorage.getItem('ch_sub_settings');
        if (!saved) return;
        const next = { ...DEFAULT_SUB_SETTINGS, ...JSON.parse(saved) };
        setSubSettings(prev => {
          if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
          remoteSubSettingsRef.current = true;
          return next;
        });
      } catch (e) {}
    };
    window.addEventListener('ch-settings-updated', handleSync);
    return () => window.removeEventListener('ch-settings-updated', handleSync);
  }, []);

  useEffect(() => () => {
    if (subSettingsSaveTimerRef.current) window.clearTimeout(subSettingsSaveTimerRef.current);
  }, []);

  // The 10-second anti-cheat heartbeat. It only samples while the video is
  // actually playing, so pausing does not inflate coverage. Each ping reports
  // the current position; the database buckets it and rejects the reward at the
  // end of the episode if the buckets do not cover the runtime.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!isPlaying) return;
      const pos = latestPositionRef.current;
      if (pos > 0) onHeartbeatRef.current?.(pos);
    }, 10000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // The 60-second payout tick. Every tick reports where playback actually is and
  // the server pays for each minute newly marked. It pauses with the video, so
  // time spent paused never counts as watched.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!isPlaying) return;
      const pos = latestPositionRef.current;
      const dur = lastDurationRef.current;
      if (pos > 0 && dur > 0) {
        onWatchMinuteRef.current?.(pos, dur);
      }
    }, 60000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const formatTime = (time: number) => {
    if (isNaN(time) || !isFinite(time) || time < 0) return '0:00';
    const m = Math.floor(time / 60);
    const s = Math.floor(time % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  useEffect(() => {
    showSubsMenuRef.current = showSubsMenu;
    showQualityMenuRef.current = showQualityMenu;
    showVolMenuRef.current = showVolMenu;
    showSpeedMenuRef.current = showSpeedMenu;
    scrubbingRef.current = isScrubbing;
  }, [showSubsMenu, showQualityMenu, showVolMenu, showSpeedMenu, isScrubbing]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (volMenuRef.current && !volMenuRef.current.contains(event.target as Node)) {
        setShowVolMenu(false);
      }
      if (speedMenuRef.current && !speedMenuRef.current.contains(event.target as Node)) {
        setShowSpeedMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(subSettings);
      localStorage.setItem('ch_sub_settings', serialized);

      // Only persist a user edit, never the echo of a remote profile update.
      // A 500 ms debounce collapses slider drags into one write.
      lastSavedSubSettingsRef.current = serialized;
      remoteSubSettingsRef.current = false;
      
      let styleEl = document.getElementById('ch-sub-style-override');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'ch-sub-style-override';
        document.head.appendChild(styleEl);
      }
      
      const libassScale = Math.max(0.5, Math.min(3, (Number(subSettings.size) || 24) / 24));
      const cueSize = Math.max(12, Math.min(48, Number(subSettings.size) || 24));
      const cueColor = safeCss(subSettings.color, 'color', '#ffffff');
      const cueBg = safeCss(subSettings.bg, 'background-color', 'rgba(0,0,0,0.5)');
      const cueFont = safeCss(subSettings.font, 'font-family', 'sans-serif');

      styleEl.innerHTML = `
        video::cue {
          font-size: ${cueSize}px !important;
          color: ${cueColor} !important;
          background-color: ${cueBg} !important;
          font-family: ${cueFont} !important;
          text-shadow: 0 2px 4px rgba(0,0,0,0.8) !important;
        }

        .art-libass canvas {
          transform: scale(${libassScale}) !important;
          transform-origin: bottom center !important;
        }
      `;
    } catch (e) {
      console.warn('Failed to apply subtitle styles:', e);
    }
  }, [subSettings, userId]);

  useEffect(() => {
    const container = artContainerRef.current;
    if (!container || isIframe) return;

    const styleId = 'artplayer-custom-override';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.innerHTML = `
        .art-video-player { z-index: 1 !important; pointer-events: auto !important; }
        .art-bottom { display: none !important; }
        .art-controls { display: none !important; }
        .art-layers { display: none !important; }
        .art-mask { display: none !important; }
        .art-state { display: none !important; }
        .art-libass, .art-libass * { pointer-events: none !important; }
        .art-video { pointer-events: auto !important; }
      `;
      document.head.appendChild(style);
    }

    let isMounted = true;
    let progressFlushCleanup: (() => void) | null = null;
    // A resume can only land once the media is seekable. `MANIFEST_PARSED` runs
    // before that, so the seek is retried from the media element's own events
    // until it succeeds or the grace period runs out.
    const resumeDeadline = Date.now() + 20000;

    // A provider switch tears the player down and builds a new media element, so
    // the position has to be carried into the new source by hand: otherwise the
    // episode restarts at zero and the switch reads as lost progress.
    const carried = latestPositionRef.current;
    if (carried > 0.5) {
      resumeTargetRef.current = carried;
      resumePendingRef.current = true;
    }

    function tryResume(video: HTMLVideoElement | null | undefined) {
      if (!video || !resumePendingRef.current) return;
      const target = resumeTargetRef.current;
      if (!(target > 0)) { resumePendingRef.current = false; return; }
      if (Date.now() > resumeDeadline) { resumePendingRef.current = false; return; }
      if (video.readyState < 1) return;

      // A position at (or past) the end would finish the episode instantly.
      if (Number.isFinite(video.duration) && video.duration > 0 && target >= video.duration - 1) {
        resumePendingRef.current = false;
        return;
      }

      let seekableEnd = 0;
      try {
        seekableEnd = video.seekable.length ? video.seekable.end(video.seekable.length - 1) : 0;
      } catch { seekableEnd = 0; }
      if (seekableEnd <= 0 || target > seekableEnd) return;

      video.currentTime = target;
      resumePendingRef.current = false;
      // Treat the resume point as already reported, so the first progress save
      // does not rewrite the stored position with the same value.
      lastSavedTimeRef.current = target;
      latestPositionRef.current = target;
    }
    
    async function initPlayer() {
      setIsLoading(true);
      setError(null);

      // hls.js, Artplayer and the libass plugin load on demand (see
      // lib/playerLibs.ts); the first player on a page waits for them here.
      await loadPlayerLibs();
      if (!isMounted) return;

      let wasmBlobUrl = null;
      let workerBlobUrl = null;
      
      // Vendored under static/libass: no jsdelivr at runtime.
      const CDN_BASE = '/libass';
      
      try {
        const wRes = await fetch(`${CDN_BASE}/subtitles-octopus-worker.wasm`);
        if (wRes.ok) {
          const buf = await wRes.arrayBuffer();
          wasmBlobUrl = URL.createObjectURL(new Blob([buf], { type: 'application/wasm' }));
          wasmBlobUrlRef.current = wasmBlobUrl;
        }
      } catch (e) { console.warn('WASM fetch failed', e); }

      try {
        const wRes = await fetch(`${CDN_BASE}/subtitles-octopus-worker.js`);
        if (wRes.ok) {
          let wt = await wRes.text();
          if (wasmBlobUrl) {
            wt = wt.replace(/"subtitles-octopus-worker\.wasm"/g, `"${wasmBlobUrl}"`)
                   .replace(/'subtitles-octopus-worker\.wasm'/g, `'${wasmBlobUrl}'`)
                   .replace(/subtitles-octopus-worker\.wasm/g, wasmBlobUrl);
          }
          workerBlobUrl = URL.createObjectURL(new Blob([wt], { type: 'application/javascript' }));
          workerBlobUrlRef.current = workerBlobUrl;
        }
      } catch (e) { console.warn('Worker fetch failed', e); }

      if (!isMounted) return;

      try {
        const artConfig = {
          container: container,
          url: streamUrl,
          type: isMp4 ? 'mp4' : 'm3u8',
          autoplay: autoPlay,
          muted: false,
          volume: 1,
          setting: false,
          playbackRate: false,
          aspectRatio: false,
          fullscreen: false,
          fullscreenWeb: false,
          pip: false,
          hotkey: false,
          theme: '#3b82f6',
          lang: 'en',
          contextmenu: [],
          controls: [],
          moreVideoAttr: {
            crossOrigin: 'anonymous',
            playsInline: true,
            'webkit-playsinline': true,
          },
          customType: {
            m3u8: function (video: HTMLVideoElement, url: string, artInstance: any) {
              if (!window.Hls || !window.Hls.isSupported()) {
                if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = url;
                return;
              }
              if (hlsRef.current) { try { hlsRef.current.destroy(); } catch (e) {} hlsRef.current = null; }
              
              // Tuned for fast start and steady playback: keep a short buffer
              // ahead, pre-fetch the next segment, and drop played data so long
              // episodes do not grow memory unbounded.
              // A dead segment host answers 502 forever, and hls.js keeps calling back
              // with fatal network errors, so `startLoad()` on each one never ends. The
              // retries are counted, and after that the source is handed to the page,
              // which owns the list of other servers to try.
              let networkRetries = 0;
              let mediaRetries = 0;
              const failOver = () => {
                if (!isMounted) return;
                setError('Stream failed');
                setIsLoading(false);
                onError?.();
              };
              const myHls = new window.Hls({
                enableWorker: true,
                lowLatencyMode: false,
                backBufferLength: 30,
                maxBufferLength: 30,
                maxMaxBufferLength: 60,
                maxBufferSize: 60 * 1000 * 1000,
                // A source labelled HD should open at HD. ABR still downshifts when the
                // measured throughput cannot hold it, but the first frame is not 480p.
                startLevel: -1,
                abrEwmaDefaultEstimate: 8_000_000,
                fragLoadingMaxRetry: 4,
                // A host that blackholes its playlist must reach the failover ladder
                // quickly: it probes every remaining source in parallel, which is a far
                // better use of the wait than retrying the dead one.
                manifestLoadingTimeOut: 8_000,
                manifestLoadingMaxRetry: 1,
                levelLoadingMaxRetry: 2,
              });
              hlsRef.current = myHls;
              myHls.loadSource(url);
              myHls.attachMedia(video);
              
              // Apply the SUB/DUB choice as soon as the tracks are known, and
              // again on every update so a reload cannot silently reset it.
              const applyAudio = () => {
                if (!isMounted) return;
                selectAudioTrack(myHls, audio);
                onAudioTracks?.(
                  (myHls.audioTracks ?? []).map((track: any) => String(track.lang || track.name || ''))
                );
              };
              myHls.on(window.Hls.Events.AUDIO_TRACKS_UPDATED, applyAudio);
              // A level switch swaps in that variant's own audio group, so the choice has
              // to be re-applied once the switch lands or the new group plays silent.
              myHls.on(window.Hls.Events.LEVEL_SWITCHED, applyAudio);
              myHls.on(window.Hls.Events.LEVEL_LOADED, applyAudio);

              myHls.on(window.Hls.Events.MANIFEST_PARSED, (event: any, data: any) => {
                // The spinner stays up until the first frame plays: a parsed manifest
                // still has a fragment to fetch, and dropping the overlay here put the
                // play button back over a black screen.
                if (isMounted) setStage(subtitles.length ? 'subtitles' : 'buffering');
                applyAudio();
                // The manifest is not the episode: a host can hand back a playlist and
                // then never deliver a fragment. Give the first frame fifteen seconds
                // before calling the source broken.
                setTimeout(() => {
                  if (!isMounted) return;
                  if (video.readyState >= 2 || video.currentTime > 0) return;
                  failOver();
                }, 10_000);

                // ABR alone opens a multi-rendition source at its lowest level and then
                // never climbs while the buffer stays full, so the first fragment is taken
                // from the best rendition and ABR is handed back once it is measured.
                const rendered = myHls.levels ?? [];
                const preferredHeight = readQualityPref();
                if (rendered.length > 1 && !preferredHeight) {
                  const top = rendered.reduce((best: number, level: any, i: number) =>
                    (level.height ?? 0) > (rendered[best]?.height ?? 0) ? i : best, 0);
                  if (top > 0) {
                    myHls.currentLevel = top;
                    myHls.once(window.Hls.Events.FRAG_BUFFERED, () => {
                      if (hlsRef.current === myHls && myHls.currentLevel === top) myHls.currentLevel = -1;
                    });
                  }
                }
                // Retried on the media events below; assigning here is a no-op
                // because the element is not seekable yet.
                tryResume(artInstance?.video);

                const levels = data.levels
                  .map((level: any, i: number) => ({ height: level.height, index: i }))
                  .filter((l: any) => l.height);

                const uniqueLevels: { height: number; index: number }[] = [];
                const seen = new Set();
                levels.forEach((l: any) => {
                  if (!seen.has(l.height)) {
                    seen.add(l.height);
                    uniqueLevels.push(l);
                  }
                });
                uniqueLevels.sort((a, b) => b.height - a.height);

                if (maxHeight) {
                  const allowed = data.levels
                    .map((level: any, i: number) => ({ height: level.height, index: i }))
                    .filter((l: any) => l.height && l.height <= maxHeight);
                  if (allowed.length > 0) {
                    const cap = Math.max(...allowed.map((l: any) => l.index));
                    myHls.autoLevelCapping = cap;
                    if (myHls.currentLevel > cap) myHls.currentLevel = cap;
                  }
                }

                // The menu lists every rendition the stream offers. A guest cap only
                // moves the starting level; filtering the list by it hid the button
                // entirely on single-rendition streams.
                if (isMounted) setQualityLevels(uniqueLevels);

                // A host may not carry the exact rendition that was picked (a ladder can
                // be 360/720/1080 where the other was 480). Drop to the closest step at or
                // below it instead of handing a 480p viewer 1080p.
                const eligible = uniqueLevels.filter((l) => !maxHeight || l.height <= maxHeight);
                const preferred = preferredHeight
                  ? (eligible.find((l) => l.height === preferredHeight) ??
                    eligible.filter((l) => l.height < preferredHeight).sort((a, b) => b.height - a.height)[0])
                  : undefined;
                if (preferred) {
                  myHls.currentLevel = preferred.index;
                  if (isMounted) setCurrentQuality(preferred.height);
                }
              });

              myHls.on(window.Hls.Events.LEVEL_SWITCHED, () => {
                if (myHls.autoLevelEnabled && isMounted) {
                  setCurrentQuality('auto');
                }
              });

              myHls.on(window.Hls.Events.ERROR, (event: any, data: any) => {
                if (!data.fatal) return;
                if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
                  // One blip is worth a reload; a dead host is not, because the page
                  // is already probing every other row while this retry runs.
                  if (networkRetries < 1) {
                    networkRetries += 1;
                    myHls.startLoad();
                  } else failOver();
                } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
                  if (mediaRetries < 3) {
                    mediaRetries += 1;
                    myHls.recoverMediaError();
                  } else failOver();
                } else failOver();
              });
            }
          },
          plugins: [
            window.artplayerPluginLibass({
              fallbackFont: '/libass/roboto-latin-400.woff2',
              workerUrl: workerBlobUrl,
              wasmUrl: wasmBlobUrl,
              legacyWorkerUrl: workerBlobUrl,
            })
          ]
        };

        const art = new window.Artplayer(artConfig);
        artRef.current = art;
        if (playerRef) {
          playerRef.current = {
            play: () => { void art.video?.play().catch(() => {}); },
            pause: () => { art.video?.pause(); },
            seek: (time: number) => { if (art.video) art.video.currentTime = Math.max(0, time); },
            getCurrentTime: () => art.video?.currentTime || 0,
            getDuration: () => art.video?.duration || 0,
            isPaused: () => Boolean(art.video?.paused),
            getBuffered: () => liveApiRef.current?.getBuffered() ?? 0,
            getVolume: () => liveApiRef.current?.getVolume() ?? 1,
            setVolume: (value: number) => liveApiRef.current?.setVolume(value),
            isMuted: () => liveApiRef.current?.isMuted() ?? false,
            toggleMute: () => liveApiRef.current?.toggleMute(),
            toggleCaptions: () => liveApiRef.current?.toggleCaptions(),
            captionsOn: () => liveApiRef.current?.captionsOn() ?? false,
          };
        }
        art.video?.setAttribute('playsinline', '');
        art.video?.setAttribute('webkit-playsinline', '');

        // iOS native fullscreen bypasses `fullscreenchange`, so mirror the
        // video's own events into the same state used by the custom controls.
        const onNativeFullscreenBegin = () => setIsFullscreen(true);
        const onNativeFullscreenEnd = () => setIsFullscreen(false);
        art.video?.addEventListener('webkitbeginfullscreen', onNativeFullscreenBegin);
        art.video?.addEventListener('webkitendfullscreen', onNativeFullscreenEnd);

        art.on('click', () => {
          setShowControls((prev) => !prev);
        });

        art.on('ready', () => {
          // Apply the restored level to the element itself: the state was read
          // before the media existed.
          try {
            art.video.volume = volumeRef.current;
            art.video.muted = mutedRef.current;
          } catch {
            /* element may be detached during teardown */
          }
          if (isMp4) {
            setIsLoading(false);
            tryResume(art.video);
          }

          if (subtitles.length > 0 && subtitleEnabledRef.current) {
            const index = resolveSubtitleIndex(subtitles, subtitleTrackRef.current);
            toggleSubtitle(subtitles[index], index, false);
          }
        });

        // The resume seek has to wait for real seekability, which arrives with
        // metadata and buffered ranges rather than with the manifest.
        const onSeekable = () => tryResume(art.video);
        const seekableEvents = ['loadedmetadata', 'durationchange', 'canplay', 'progress'];
        seekableEvents.forEach((evt) => art.video?.addEventListener(evt, onSeekable));
        art.on('destroy', () => {
          seekableEvents.forEach((evt) => art.video?.removeEventListener(evt, onSeekable));
          art.video?.removeEventListener('webkitbeginfullscreen', onNativeFullscreenBegin);
          art.video?.removeEventListener('webkitendfullscreen', onNativeFullscreenEnd);
          art.video?.removeEventListener('seeked', reportPlayback);
        });

        art.on('video:timeupdate', () => {
          if (art.video) {
            setCurrentTime(art.video.currentTime);
            setDuration(art.video.duration);
            if (Number.isFinite(art.video.duration) && art.video.duration > 0) {
              lastDurationRef.current = art.video.duration;
            }

            const t = art.video.currentTime;
            latestPositionRef.current = t;

            onTimeUpdate?.(t, art.video.duration);

            // While a resume is still pending the position is the start of the
            // file, not where the viewer left off; reporting it would overwrite
            // the stored position with zero.
            if (onProgress && !resumePendingRef.current && Math.abs(t - lastSavedTimeRef.current) >= 5) {
              onProgress(t);
              lastSavedTimeRef.current = t;
            }

            if (autoSkipRef.current) {
              if (intro && t >= intro.start && t < intro.end) art.video.currentTime = intro.end;
              if (outro && t >= outro.start && t < outro.end) art.video.currentTime = outro.end;
            }

            if (intro && t >= intro.start && t < intro.end) {
              setShowSkipBtn({ label: 'Skip Intro', time: intro.end });
            } else if (outro && t >= outro.start && t < outro.end) {
              setShowSkipBtn({ label: 'Skip Outro', time: outro.end });
            } else {
              setShowSkipBtn(null);
            }
          }
        });

        // A refresh or a closed tab can land between the five-second progress
        // ticks, and a stalled player may not tick at all. Flush the newest
        // position so the viewer resumes where they actually stopped.
        const flushProgress = () => {
          if (resumePendingRef.current) return;
          const position = latestPositionRef.current;
          if (position > 0) onProgressRef.current?.(position, true);
        };
        const flushOnHidden = () => {
          if (document.visibilityState === 'hidden') flushProgress();
        };
        window.addEventListener('pagehide', flushProgress);
        document.addEventListener('visibilitychange', flushOnHidden);
        progressFlushCleanup = () => {
          window.removeEventListener('pagehide', flushProgress);
          document.removeEventListener('visibilitychange', flushOnHidden);
        };

        const reportPlayback = () => {
          lastLocalPlaybackActionRef.current = Date.now();
          const video = art.video;
          if (video) onPlaybackStateChangeRef.current?.(video.currentTime, !video.paused, wantsPlayRef.current);
        };
        // Pausing or landing a seek is the moment a viewer leaves: write through
        // instead of waiting for the next five-second tick.
        const flushPosition = () => {
          const video = art.video;
          if (!video || resumePendingRef.current) return;
          const position = video.currentTime;
          if (position > 0) onProgressRef.current?.(position, true);
        };
        art.video?.addEventListener('loadstart', () => {
          stallSince = 0;
          silentSince = 0;
          triedOtherTrack = false;
        });
        art.on('video:play', () => {
          pendingPlayRef.current = false;
          wantsPlayRef.current = true;
          setIsPlaying(true);
          reportPlayback();
        });
        art.on('video:pause', () => {
          // A pause on a video that has nothing buffered is the source being swapped, not the
          // viewer stopping: keeping the intent is what lets the next element start on its own.
          const element = art.video as HTMLVideoElement | undefined;
          if (element && element.readyState >= 2) wantsPlayRef.current = false;
          setIsPlaying(false);
          reportPlayback();
          flushPosition();
        });
        art.video?.addEventListener('seeked', reportPlayback);
        art.video?.addEventListener('seeked', flushPosition);
        art.on('video:ended', () => {
          const video = art.video;
          // Report the final position and the runtime. Some providers report a
          // duration of Infinity until enough of the stream has buffered, so fall
          // back to the last finite duration we saw before handing it over.
          const duration = video && Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : (Number.isFinite(lastDurationRef.current) ? lastDurationRef.current : 0);
          const position = video ? video.currentTime : 0;
          onEndedRef.current?.(position, duration);
        });
        art.on('video:error', () => { setError('Video error'); setIsLoading(false); onError?.(); });
        // `waiting` is the browser saying it ran dry mid-playback: that is buffering, not
        // a manifest fetch, and the label should say so.
        // A source that stops delivering segments mid-episode leaves the spinner turning with
        // nothing to say: `waiting` is the browser asking for data it never gets. Twelve silent
        // seconds is a dead source, not a slow one, so the page is handed the failure and it
        // can move to another row and, when every row is dead, say so.
        const armStall = () => {
          if (stallTimerRef.current !== null) return;
          stallTimerRef.current = window.setTimeout(() => {
            stallTimerRef.current = null;
            const video = artRef.current?.video;
            if (!isMounted || !video || video.paused || video.readyState >= 3) return;
            setAudioNotice('This server stopped answering — switching to another');
            void onError?.();
          }, 12000);
        };
        const clearStall = () => {
          if (stallTimerRef.current !== null) {
            window.clearTimeout(stallTimerRef.current);
            stallTimerRef.current = null;
          }
        };
        art.on('video:playing', clearStall);
        art.on('video:canplay', clearStall);
        art.on('video:seeked', clearStall);
        art.on('video:pause', clearStall);
        art.on('video:waiting', () => {
          if (isMounted) { setStage('buffering'); setIsLoading(true); }
          armStall();
        });
        art.on('video:playing', () => {
          if (isMounted) setIsLoading(false);
          setStarted(true);
        });
        // `canplay` also clears it: an autoplay-blocked tab never fires `playing`, and
        // the spinner must not sit on top of a play button that is waiting for a click.
        art.on('video:canplay', () => {
          if (isMounted) setIsLoading(false);
          if (pendingPlayRef.current || (wantsPlayRef.current && art.video?.paused)) {
            pendingPlayRef.current = false;
            try {
              const played = art.play?.();
              if (played && typeof played.catch === 'function') played.catch(() => {});
            } catch {
              /* the user can press play again */
            }
          }
        });
      } catch (err) {
        console.error('Player init failed:', err);
        setError('Failed to initialize video player.');
        setIsLoading(false);
      }
    }

    initPlayer();

    // Some renditions ship video with a silent or unreachable audio group: the
    // picture plays and the decoder never produces a sample. Nothing in the HLS
    // events reports that, so it is measured here — the other audio rendition is
    // tried first, and a source that stays silent hands off to the next server.
    let silencePoll: number | null = null;
    let silentSince = 0;
    let triedOtherTrack = false;
    // A source whose host is dead never fires an error: the manifest request fails and the
    // loader retries, leaving the element at readyState 0 with no metadata and no message.
    // The same poll watches for that, because a black frame is not a diagnosis.
    let stallSince = 0;
    const decodedAudio = (video: HTMLVideoElement | null | undefined): number | null => {
      if (!video) return null;
      const el = video as any;
      if (typeof el.webkitAudioDecodedByteCount === 'number') return el.webkitAudioDecodedByteCount;
      if (typeof el.mozHasAudio === 'boolean') return el.mozHasAudio ? 1 : 0;
      return null;
    };
    silencePoll = window.setInterval(() => {
      if (!isMounted) return;
      const video = artRef.current?.video;
      if (!video) return;
      const bytes = decodedAudio(video);
      // The poll outlives the source it was started for: a player that swaps its own URL keeps
      // the same instance, and stopping the timer on the first healthy source is what left a
      // dead one un-diagnosed for the rest of the session.
      if (video.readyState === 0) {
        // An idle player is not a dead server: only a source that was asked to play
        // and still has nothing after 20s is worth abandoning. The old 8s window
        // fired on a cold proxy start and reset the player mid-click.
        if (video.paused) {
          stallSince = 0;
          return;
        }
        if (!stallSince) stallSince = Date.now();
        if (Date.now() - stallSince > 20000) {
          stallSince = 0;
          setAudioNotice('This server is not answering — switching to another');
          void onError?.();
        }
        return;
      }
      stallSince = 0;
      if (bytes === null) return;
      // Only "no sample at all" counts as broken: a healthy stream stops decoding
      // once the buffer ahead is full, and a plateau is not a fault.
      if (bytes > 0) {
        silentSince = 0;
        triedOtherTrack = false;
        return;
      }
      if (video.paused || video.currentTime < 2 || video.muted || video.volume === 0) {
        silentSince = 0;
        return;
      }
      if (!silentSince) {
        silentSince = Date.now();
        return;
      }
      const silentFor = Date.now() - silentSince;
      const hls = hlsRef.current;
      if (!triedOtherTrack && silentFor > 3000 && (hls?.audioTracks?.length ?? 0) > 1) {
        triedOtherTrack = true;
        silentSince = Date.now();
        hls.audioTrack = (Math.max(hls.audioTrack, 0) + 1) % hls.audioTracks.length;
        return;
      }
      if (silentFor > 6500) {
        silentSince = 0;
        setAudioNotice('No sound on this server — switching to another');
        void onError?.();
      }
    }, 1500);

    // `canplay` is the usual moment to honour a play request, but a source swap can finish
    // buffering without one reaching this handler. A woken poll covers that gap; it stops
    // after a few tries so a browser that wants another gesture is left to the play button.
    let intentTries = 0;
    const intentPoll = window.setInterval(() => {
      const video = artRef.current?.video as HTMLVideoElement | undefined;
      if (!wantsPlayRef.current || !video || !video.paused || video.readyState < 2) return;
      if (intentTries >= 6) return;
      intentTries += 1;
      const played = video.play();
      if (played && typeof played.catch === 'function') played.catch(() => {});
    }, 1500);

    return () => {
      isMounted = false;
      window.clearInterval(intentPoll);
      if (silencePoll !== null) window.clearInterval(silencePoll);
      progressFlushCleanup?.();
      if (playerRef) playerRef.current = null;
      try {
        if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
        if (artRef.current) { artRef.current.destroy(true); artRef.current = null; }
      } catch (e) { console.warn('Destroy error:', e); }

      // Tear down the scrub-preview video and its own Hls instance.
      try {
        if (previewHlsRef.current) { previewHlsRef.current.destroy(); previewHlsRef.current = null; }
        if (previewVideoRef.current) {
          previewVideoRef.current.removeAttribute('src');
          previewVideoRef.current.load();
          previewVideoRef.current.remove();
          previewVideoRef.current = null;
        }
      } catch (e) { console.warn('Preview teardown error:', e); }
      
      if (workerBlobUrlRef.current) URL.revokeObjectURL(workerBlobUrlRef.current);
      if (wasmBlobUrlRef.current) URL.revokeObjectURL(wasmBlobUrlRef.current);
    };
    // `autoPlay` and `autoSkip` are deliberately absent: both are read at init or
    // through `autoSkipRef`, and rebuilding the player to honour a toggle threw
    // the buffer away mid-episode.
  }, [streamUrl, isMp4, isIframe, audio, JSON.stringify(subtitles), intro, outro]);

  const toggleSubtitle = (sub: { url: string; label: string; lang?: string } | null, index: number | null, publish = true) => {
    setShowSubsMenu(false);
    if (!artRef.current) return;

    if (nativeTrackRef.current) {
      nativeTrackRef.current.remove();
      nativeTrackRef.current = null;
    }

    if (!sub) {
      subtitleEnabledRef.current = false;
      saveSubtitlePreference(false);
      if (publish) onSubtitleChange?.({ enabled: false });
      hideLibass();
      setActiveSubIndex(null);
      return;
    }

    const trackIndex = index ?? 0;
    subtitleEnabledRef.current = true;
    subtitleTrackRef.current = { index: trackIndex, lang: sub.lang, label: sub.label };
    saveSubtitlePreference(true, subtitleTrackRef.current);
    if (publish) onSubtitleChange?.({ enabled: true, index: trackIndex, label: sub.label, lang: sub.lang });

    const isAss = sub.url.includes('.ass') || sub.url.includes('.ssa');

    // Mark the track active straight away. Waiting for the async switch left the
    // menu reading "Off" while the subtitles were already on screen.
    const previous = activeSubIndex;
    setActiveSubIndex(trackIndex);

    if (isAss && artRef.current.plugins?.artplayerPluginLibass) {
      const libass = artRef.current.plugins.artplayerPluginLibass;
      // The plugin's worker boots asynchronously. Switching before it is ready
      // throws synchronously inside the plugin (its internal track is still
      // null), which `.catch` cannot intercept — so retry with a short backoff.
      const switchWithRetry = (attempt: number): void => {
        try {
          const result = libass.switch(sub.url);
          if (result && typeof result.then === 'function') {
            result.then(() => libass.show()).catch((err: any) => {
              console.error('Libass switch failed:', err);
              if (attempt < 10) setTimeout(() => switchWithRetry(attempt + 1), 300);
              else setActiveSubIndex(previous);
            });
          } else {
            libass.show();
          }
        } catch (err) {
          if (attempt < 10) setTimeout(() => switchWithRetry(attempt + 1), 300);
          else {
            console.error('Libass switch failed:', err);
            setActiveSubIndex(previous);
          }
        }
      };
      switchWithRetry(0);
    } else {
      hideLibass();
      
      fetch(sub.url)
        .then(res => res.text())
        .then(text => {
          if (!artRef.current?.video) return;
          
          let vtt = text;
          if (sub.url.includes('.srt')) {
            vtt = 'WEBVTT\n\n' + text.replace(/\r+/g, '').replace(/^\d+\s*$/gm, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
          }
          const blob = new Blob([vtt], { type: 'text/vtt' });
          const url = URL.createObjectURL(blob);
          
          const track = document.createElement('track');
          track.kind = 'subtitles';
          track.label = sub.label;
          track.srclang = 'en';
          track.src = url;
          track.default = true;
          
          artRef.current.video.appendChild(track);
          nativeTrackRef.current = track;
          
          setTimeout(() => {
            if (artRef.current?.video?.textTracks?.[0]) {
              artRef.current.video.textTracks[0].mode = 'showing';
            }
          }, 100);
        }).catch((err: any) => {
          console.error('Native subtitle load failed:', err);
          setActiveSubIndex(previous);
        });
    }
  };

  useEffect(() => {
    if (!subtitleSync) return;
    if (!subtitleSync.enabled) {
      if (activeSubIndex !== null) toggleSubtitle(null, null, false);
      return;
    }
    if (subtitles.length === 0) return;
    let index = typeof subtitleSync.index === 'number' ? subtitleSync.index : -1;
    if (subtitleSync.label) {
      const byLabel = subtitles.findIndex((sub) => sub.label === subtitleSync.label);
      if (byLabel >= 0) index = byLabel;
    }
    if (index < 0 && subtitleSync.lang) index = subtitles.findIndex((sub) => sub.lang === subtitleSync.lang);
    if (index < 0) index = 0;
    if (activeSubIndex === index) return;
    toggleSubtitle(subtitles[index], index, false);
  }, [subtitleSync?.enabled, subtitleSync?.index, subtitleSync?.label, subtitleSync?.lang, JSON.stringify(subtitles), activeSubIndex]);

  const handleQualityChange = (levelIndex: number | 'auto') => {
    if (!hlsRef.current) return;
    
    if (levelIndex === 'auto') {
      hlsRef.current.currentLevel = -1;
      setCurrentQuality('auto');
      persistQuality(null);
    } else {
      hlsRef.current.currentLevel = levelIndex;
      const height = qualityLevels.find(l => l.index === levelIndex)?.height || 0;
      setCurrentQuality(height || 'auto');
      persistQuality(height || null);
    }
    setShowQualityMenu(false);
  };

  // --- SCRUB PREVIEW ---------------------------------------------------------
  // A second, muted <video> plays the same stream off-screen. On hover it is
  // seeked to the hovered time and the decoded frame is drawn into the canvas
  // shown above the bar. Seeks are coalesced (one pending seek at a time) so
  // dragging the bar does not queue hundreds of seeks.
  useEffect(() => {
    spriteCuesRef.current = [];
    setPreviewTile(null);
    if (!thumbnails) return;
    let alive = true;
    void loadSpriteSheet(thumbnails).then((cues) => {
      if (!alive) return;
      spriteCuesRef.current = cues;
      // The pointer may already be resting on the bar while the sheet loads.
      if (cues.length && previewPendingTimeRef.current !== null) {
        setPreviewTile(cueAt(cues, previewPendingTimeRef.current));
      }
    });
    return () => {
      alive = false;
    };
  }, [thumbnails, streamUrl]);

  const ensurePreviewVideo = () => {
    if (previewVideoRef.current) return previewVideoRef.current;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.style.position = 'absolute';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.opacity = '0';
    video.style.pointerEvents = 'none';
    video.style.left = '-9999px';
    artContainerRef.current?.appendChild(video);
    previewVideoRef.current = video;

    // Once the first frame is decoded, honour whatever time the pointer is
    // already resting on. Without this, hovering before the preview stream has
    // loaded left the canvas blank until the pointer moved again.
    video.addEventListener('loadeddata', () => {
      if (previewPendingTimeRef.current !== null && video.readyState >= 2) {
        try { video.currentTime = previewPendingTimeRef.current; } catch (e) { /* metadata not ready */ }
      }
    });
    video.addEventListener('seeked', () => { drawPreviewFrame(); });

    if (isMp4) {
      video.src = streamUrl;
      video.load();
    } else if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ enableWorker: true, maxBufferLength: 12, backBufferLength: 6 });
      previewHlsRef.current = hls;
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
    } else {
      video.src = streamUrl;
      video.load();
    }
    return video;
  };

  const drawPreviewFrame = () => {
    const video = previewVideoRef.current;
    const canvas = previewCanvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    const targetW = 200;
    const targetH = Math.round((h / w) * targetW);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    try {
      ctx.drawImage(video, 0, 0, targetW, targetH);
    } catch (e) {
      // A tainted canvas (cross-origin frame) simply shows no preview.
    }
  };

  const seekPreview = (time: number) => {
    previewPendingTimeRef.current = time;
    const cues = spriteCuesRef.current;
    if (cues.length) {
      setPreviewTile(cueAt(cues, time));
      return;
    }
    const video = ensurePreviewVideo();
    if (previewSeekTimerRef.current !== null) window.clearTimeout(previewSeekTimerRef.current);
    previewSeekTimerRef.current = window.setTimeout(() => {
      if (video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.01) {
        drawPreviewFrame();
        return;
      }
      try { video.currentTime = time; } catch (e) { /* seeking before metadata is a no-op */ }
    }, 60);
  };

  // Until the sprite sheet (or the seeked frame) is ready, paint the frame that is
  // already decoded in the main element. That costs one drawImage and makes the
  // preview appear on the first pointer move instead of after a seek.
  useEffect(() => {
    if (hoverTime === null || previewTile) return;
    const canvas = previewCanvasRef.current;
    const video = artRef.current?.video;
    if (!canvas || !video || !video.videoWidth) return;
    canvas.width = 320;
    canvas.height = Math.max(1, Math.round((320 * video.videoHeight) / video.videoWidth));
    try {
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    } catch {
      /* cross-origin frame: the preview stays blank rather than tainting */
    }
  }, [hoverTime, previewTile]);

  const handleBarMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!barRef.current || !safeDuration) return;
    const rect = barRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const time = pos * safeDuration;
    setHoverTime(time);
    seekPreview(time);
  };

  const handleBarLeave = () => {
    setHoverTime(null);
    setPreviewTile(null);
    previewPendingTimeRef.current = null;
    if (previewSeekTimerRef.current !== null) {
      window.clearTimeout(previewSeekTimerRef.current);
      previewSeekTimerRef.current = null;
    }
  };

  /**
   * The chrome hides itself on a short timer instead of waiting for the pointer
   * to move again. Auto-next used to leave the bar sitting on screen because
   * nothing had moved a mouse since the last episode.
   */
  const scheduleHide = useCallback((delay = 1600) => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      // A stationary pointer is not a reason to keep the bar on screen. In
      // fullscreen the pointer is always over the player, so "hide only when the
      // pointer leaves" meant the chrome never went away at all. Movement shows
      // it again, which is what people expect. Menus and an active scrub hold it.
      if (showSubsMenuRef.current || showQualityMenuRef.current || showVolMenuRef.current || showSpeedMenuRef.current) return;
      if (scrubbingRef.current) return;
      setShowControls(false);
    }, delay);
  }, []);

  // A click on the stage before the stream can start used to be swallowed by the
  // loading spinner and forgotten, so the player sat on its still forever. The
  // intent is remembered and honoured as soon as the video can play.
  const pendingPlayRef = useRef(false);
  // A source swap replaces the element, and an autoplay-blocked browser will not start the
  // new one by itself: the viewer's play intent outlives the swap.
  const wantsPlayRef = useRef(false);
  const handleStageClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement | null;
    if (el?.closest('button, a, input, select, textarea, [role="slider"]')) return;
    const art = artRef.current;
    if (!art) return;
    const video = art.video as HTMLVideoElement | undefined;
    if (video && !video.paused) return;
    pendingPlayRef.current = true;
    wantsPlayRef.current = true;
    try {
      const played = art.play?.();
      if (played && typeof played.catch === 'function') played.catch(() => {});
    } catch {
      /* retried on canplay */
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    // A paused video keeps its bar; that is when people reach for it.
    if (isPlaying) scheduleHide();
  };

  // Closing a menu used to leave the bar up until the pointer happened to move.
  useEffect(() => {
    if (showSubsMenu || showQualityMenu || showVolMenu || showSpeedMenu) return;
    if (isPlaying) scheduleHide();
  }, [showSubsMenu, showQualityMenu, showVolMenu, showSpeedMenu, isPlaying, scheduleHide]);

  // Playback starting (a fresh episode, an auto-next, a resume) puts the bar
  // away on its own; pausing brings it back, since that is when it is wanted.
  useEffect(() => {
    if (isPlaying) scheduleHide(1200);
    else {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      setShowControls(true);
    }
  }, [isPlaying, scheduleHide]);

  const togglePlay = () => {
    if (playbackLocked) return;
    const video = artRef.current?.video;
    if (!video) return;
    // The button follows what it says: a play request that the source aborted leaves the
    // element unpaused with nothing buffered, and reading `paused` there turned the click
    // that was meant to start playback into a pause.
    if (isPlaying) {
      wantsPlayRef.current = false;
      video.pause();
    } else {
      wantsPlayRef.current = true;
      video.play().catch(() => {});
    }
  };

  const skipTime = (amount: number) => {
    if (playbackLocked) return;
    if (artRef.current?.video) artRef.current.video.currentTime += amount;
  };

  const toggleMute = () => {
    if (artRef.current?.video) {
      artRef.current.video.muted = !isMuted;
      setIsMuted(!isMuted);
      persistVolume(volume, !isMuted);
    }
  };

  const changeVolume = (val: number) => {
    if (artRef.current?.video) {
      artRef.current.video.volume = val;
      setVolume(val);
      setIsMuted(val === 0);
      artRef.current.video.muted = val === 0;
      persistVolume(val, val === 0);
    }
  };

  const changeSpeed = (value: number) => {
    setPlaybackSpeed(value);
    if (artRef.current?.video) artRef.current.video.playbackRate = value;
    try { localStorage.setItem('ch_playback_rate', String(value)); } catch { /* storage may be blocked */ }
    setShowSpeedMenu(false);
  };

  const togglePip = async () => {
    const video = artRef.current?.video;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // The browser refused (no gesture, or the API is unavailable).
    }
  };

  const startCast = () => {
    const video = artRef.current?.video as (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | undefined;
    if (!video) return;
    try {
      if (typeof video.webkitShowPlaybackTargetPicker === 'function') {
        video.webkitShowPlaybackTargetPicker();
      } else if (video.remote) {
        void video.remote.prompt();
      }
    } catch {
      // No AirPlay/Remote Playback target picker on this browser.
    }
  };

  // Local playback affordances: speed survives reloads, and the PiP/Cast
  // buttons only appear where the browser actually supports them.
  useEffect(() => {
    const video = artRef.current?.video as (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | undefined;
    if (!video) return;
    setCanPip(typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled));
    setCanCast(typeof video.webkitShowPlaybackTargetPicker === 'function' || Boolean(video.remote));
    if (playbackSpeed && video.playbackRate !== playbackSpeed) {
      video.playbackRate = playbackSpeed;
    }
    const onEnter = () => setPipActive(true);
    const onLeave = () => setPipActive(false);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [isLoading, playbackSpeed]);

  const handleVolPointerDown = (e: React.PointerEvent) => {
    setIsDraggingVol(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateVol(e.clientY);
  };
  const handleVolPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingVol) return;
    updateVol(e.clientY);
  };
  const handleVolPointerUp = (e: React.PointerEvent) => {
    setIsDraggingVol(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const updateVol = (clientY: number) => {
    if (!volTrackRef.current) return;
    const rect = volTrackRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, 1 - ((clientY - rect.top) / rect.height)));
    changeVolume(pos);
  };

  const handleColorPointerDown = (e: React.PointerEvent) => {
    setIsDraggingColor(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateColor(e.clientX);
  };
  const handleColorPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingColor) return;
    updateColor(e.clientX);
  };
  const handleColorPointerUp = (e: React.PointerEvent) => {
    setIsDraggingColor(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const updateColor = (clientX: number) => {
    if (!colorTrackRef.current) return;
    const rect = colorTrackRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const hue = Math.round(pos * 360);
    const color = `hsl(${hue}, 100%, 80%)`;
    setSubSettings(prev => ({ ...prev, color }));
  };

  useEffect(() => {
    const fullscreenElement = () => fullscreenTargetRef?.current ?? containerRef.current;
    const onChange = () =>
      setIsFullscreen(
        document.fullscreenElement === fullscreenElement() ||
        isNativeVideoFullscreen(artRef.current?.video),
      );
    // A remount can happen while the stage wrapper is already fullscreen (the
    // episode swap unmounts the player). Sync once so the fullscreen controls
    // and the episode switcher are visible immediately.
    onChange();
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [fullscreenTargetRef]);

  useEffect(() => {
    if (!pauseOnHidden) return;
    const pauseWhenHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      const video = artRef.current?.video as HTMLVideoElement | undefined;
      if (video && !video.paused) video.pause();
    };
    if (document.visibilityState === 'hidden') pauseWhenHidden();
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, [pauseOnHidden]);

  /** Saves the frame under the cursor as a PNG, the way the capture button does upstream. */
  const captureFrame = () => {
    const video = artRef.current?.video as HTMLVideoElement | undefined;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date(video.currentTime * 1000).toISOString().slice(11, 19).replace(/:/g, '-');
      link.href = url;
      link.download = `frame-${stamp}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  const toggleFullscreen = () => {
    const target = fullscreenTargetRef?.current ?? containerRef.current;
    if (!target) return;
    const video = artRef.current?.video as IOSVideoElement | undefined;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    if (isNativeVideoFullscreen(video)) {
      video?.webkitExitFullscreen?.();
      return;
    }

    // iPhone Safari does not implement Element.requestFullscreen. Its only
    // true fullscreen is the native video player, so fall back to that rather
    // than failing silently. iPad/desktop keep the custom stage fullscreen.
    if (typeof target.requestFullscreen !== 'function') {
      enterNativeVideoFullscreen(video);
      return;
    }

    try {
      const request = target.requestFullscreen();
      request?.catch?.(() => {
        if (!enterNativeVideoFullscreen(video)) {
          console.warn('Fullscreen is not available in this browser.');
        }
      });
    } catch {
      if (!enterNativeVideoFullscreen(video)) {
        console.warn('Fullscreen is not available in this browser.');
      }
    }
  };

  // --- SCREENSHOT ------------------------------------------------------------
  // Grab the frame currently on screen, leave fullscreen, and hand the image to
  // the tray that slides into the bottom-right corner. The canvas is briefly
  // painted at full resolution into an off-screen element; the source video is
  // requested with `crossOrigin="anonymous"` and the proxy returns permissive
  // CORS headers, so the frame is not tainted.

  // Cycle captions off -> remembered track -> next track -> off. Mirrors the
  // subtitle menu so the `c` shortcut and the menu can never disagree.
  const toggleCaptions = () => {
    if (playbackLocked || subtitles.length === 0) return;
    // `activeSubIndex` is React state and can lag a toggle that just turned the
    // captions off, which made the second press cycle "off" again instead of
    // restoring the remembered track. The ref is written synchronously.
    if (!subtitleEnabledRef.current || activeSubIndex === null) {
      const index = resolveSubtitleIndex(subtitles, subtitleTrackRef.current);
      toggleSubtitle(subtitles[index], index);
      return;
    }
    const next = activeSubIndex + 1;
    if (next < subtitles.length) toggleSubtitle(subtitles[next], next);
    else toggleSubtitle(null, null);
  };

  liveApiRef.current = {
    toggleMute,
    setVolume: changeVolume,
    toggleCaptions,
    getVolume: () => artRef.current?.video?.volume ?? volume,
    isMuted: () => Boolean(artRef.current?.video?.muted),
    captionsOn: () => activeSubIndex !== null,
    getBuffered: () => {
      const video = artRef.current?.video;
      if (!video || video.buffered.length === 0) return 0;
      return video.buffered.end(video.buffered.length - 1);
    },
  };

  // Keep the keyboard listener pointed at the newest handlers.
  keyHandlersRef.current = {
    togglePlay,
    skip: skipTime,
    toggleMute,
    toggleCaptions,
    toggleFullscreen,
    setVolume: changeVolume,
    getVolume: () => artRef.current?.video?.volume ?? volume,
    seekTo: (fraction) => {
      const video = artRef.current?.video;
      if (!video || !Number.isFinite(video.duration)) return;
      video.currentTime = Math.max(0, Math.min(video.duration, video.duration * fraction));
    },
    setSpeed: changeSpeed,
    getSpeed: () => playbackSpeed,
    togglePip: () => void togglePip()
  };

  // Player keyboard shortcuts. Bound to the window so they work in fullscreen
  // too, but ignored while typing in a field or when a modifier is held.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

      const h = keyHandlersRef.current;
      if (!h) return;

      switch (e.key) {
        case ' ':
        case 'Spacebar':
        case 'k':
        case 'K':
          e.preventDefault();
          h.togglePlay();
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          h.skip(-10);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          h.skip(10);
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          h.toggleMute();
          break;
        case 'c':
        case 'C':
          e.preventDefault();
          h.toggleCaptions();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          h.toggleFullscreen();
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          h.skip(-10);
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          h.skip(10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          h.setVolume(Math.min(1, Math.round((h.getVolume() + 0.1) * 100) / 100));
          break;
        case 'ArrowDown':
          e.preventDefault();
          h.setVolume(Math.max(0, Math.round((h.getVolume() - 0.1) * 100) / 100));
          break;
        case 'Home':
          e.preventDefault();
          h.seekTo(0);
          break;
        case 'End':
          e.preventDefault();
          h.seekTo(0.995);
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          h.togglePip();
          break;
        case '>':
          e.preventDefault();
          h.setSpeed(Math.min(2, Math.round((h.getSpeed() + 0.25) * 100) / 100));
          break;
        case '<':
          e.preventDefault();
          h.setSpeed(Math.max(0.25, Math.round((h.getSpeed() - 0.25) * 100) / 100));
          break;
        // The keys dialog promises frame stepping on `,`/`.`, so those step a frame while the
        // picture is held and change speed while it runs.
        case '.':
        case ',':
          e.preventDefault();
          {
            const video = artRef.current?.video;
            if (video && video.paused) {
              const step = 1 / 30;
              h.seekTo(Math.max(0, video.currentTime + (e.key === '.' ? step : -step)));
            } else if (e.key === '.') {
              h.setSpeed(Math.min(2, Math.round((h.getSpeed() + 0.25) * 100) / 100));
            } else {
              h.setSpeed(Math.max(0.25, Math.round((h.getSpeed() - 0.25) * 100) / 100));
            }
          }
          break;
        default:
          if (/^[0-9]$/.test(e.key)) {
            e.preventDefault();
            h.seekTo(Number(e.key) / 10);
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isIframe) {
    return <iframe src={streamUrl} className="w-full h-full border-none absolute inset-0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerPolicy="origin" />;
  }

  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const iconBtn = "w-10 h-10 rounded-xl hover:bg-white/20 active:bg-white/30 transition-colors flex items-center justify-center text-white outline-none";
  
  const safeDuration = (duration && isFinite(duration) && duration > 0) ? duration : 0;

  return (
    <div 
      ref={containerRef}
      data-theme="dark"
      className={`player-v1-root relative w-full h-full bg-black overflow-hidden font-sans group ${!showControls && isPlaying ? 'cursor-none' : ''}`}
      onMouseMove={handleMouseMove}
      onClick={handleStageClick}
    >
      <div ref={artContainerRef} className="absolute inset-0 z-0" />

      {poster && !started && !isPlaying && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 z-[1] h-full w-full object-cover"
        />
      )}

      {!isPlaying && !isLoading && (
        <div className="absolute inset-0 bg-black/40 z-10 pointer-events-none transition-opacity duration-300" />
      )}

      {/* One indicator, always on screen: the spinner sits outside the fading
          chrome so it stays visible while the controls are hidden, and the
          centre play button is withdrawn so nothing invites a click mid-load. */}
      {isLoading && !error && (
        <div className="absolute inset-0 bg-black/50 z-20 flex items-center justify-center pointer-events-none">
          <span className="h-12 w-12 md:h-14 md:w-14 animate-spin rounded-full border-[3px] border-white/15 border-t-white/90" />
          <span role="status" aria-live="polite" className="sr-only">
            {stage === 'manifest' ? 'Fetching manifest' : stage === 'subtitles' ? 'Loading subtitles' : 'Buffering'}
          </span>
        </div>
      )}

      {audioNotice && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[10001] flex justify-center px-3">
          <p className="flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-[11px] md:text-xs font-semibold text-white shadow-lg backdrop-blur">
            <VolumeX size={14} className="shrink-0" />
            {audioNotice}
          </p>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-20">
          <AlertCircle className="w-12 h-12 text-system-red mb-4" />
          <p className="text-white font-medium">{error}</p>
        </div>
      )}

      {!hideChrome && showSkipBtn && !isLoading && (
        <button 
          onClick={() => { if(artRef.current?.video) artRef.current.video.currentTime = showSkipBtn.time; setShowSkipBtn(null); }}
          className="absolute bottom-24 md:bottom-28 left-4 md:left-8 z-[10000] glass px-4 md:px-6 py-2 md:py-3 rounded-xl md:rounded-2xl text-white font-bold text-xs md:text-sm flex items-center gap-2 hover:bg-white/30 transition-all shadow-2xl max-w-[calc(100%-2rem)]"
        >
          {showSkipBtn.label} <SkipForward size={14} className="md:w-4 md:h-4" />
        </button>
      )}

      {!hideChrome && (
      <div
        className={`absolute inset-0 flex flex-col justify-between transition-opacity duration-300 z-[9999] ${(showControls || showSubsMenu || showQualityMenu || showVolMenu || showSpeedMenu) ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onPointerEnter={() => {
          setShowControls(true);
          if (isPlaying) scheduleHide();
        }}
        onPointerLeave={() => scheduleHide(500)}
      >
        
        <div className="flex justify-between items-start p-3 md:p-6 bg-gradient-to-b from-black/60 to-transparent pointer-events-none">
          <div className="flex items-center gap-1 glass rounded-xl md:rounded-2xl p-1.5 md:p-2 border border-white/10 shadow-lg pointer-events-auto">
            <button
              onClick={captureFrame}
              disabled={playbackLocked}
              className={`${iconBtn} disabled:cursor-not-allowed disabled:opacity-35`}
              title="Capture frame"
              aria-label="Capture frame"
            >
              <Camera size={18} className="md:w-5 md:h-5" />
            </button>
            <div className="relative" ref={speedMenuRef}>
              <button
                onClick={() => { setShowSpeedMenu(!showSpeedMenu); setShowSubsMenu(false); setShowQualityMenu(false); setShowVolMenu(false); }}
                disabled={playbackLocked}
                className={`${iconBtn} disabled:cursor-not-allowed disabled:opacity-35`}
                title="Playback speed"
                aria-label="Playback speed"
              >
                <Gauge size={18} className="md:w-5 md:h-5" />
              </button>
              {showSpeedMenu && (
                <div className="absolute left-0 top-full z-[10006] mt-2 w-28 rounded-2xl glass-dark p-1.5 shadow-2xl">
                  {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => (
                    <button
                      key={value}
                      onClick={() => changeSpeed(value)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-white/20 md:text-[13px] ${playbackSpeed === value ? 'text-system-blue' : 'text-white'}`}
                    >
                      {value === 1 ? 'Normal' : `${value}×`}
                      {playbackSpeed === value && <Check size={12} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {canPip && (
              <button onClick={togglePip} className={`${iconBtn} ${pipActive ? 'text-system-blue' : ''}`} title="Picture in picture" aria-label="Picture in picture">
                <PictureInPicture2 size={18} className="md:w-5 md:h-5" />
              </button>
            )}
            {canCast && (
              <button onClick={startCast} className={iconBtn} title="Cast to a device" aria-label="Cast to a device">
                <Cast size={18} className="md:w-5 md:h-5" />
              </button>
            )}
            <div className="w-px h-4 md:h-6 bg-white/20 mx-1" />
            <button onClick={toggleFullscreen} className={iconBtn} title="Fullscreen" aria-label="Fullscreen"><Maximize size={18} className="md:w-5 md:h-5" /></button>
          </div>

          {isFullscreen && episodeSwitcher && (
            <div className="pointer-events-auto relative z-[10010]">{episodeSwitcher}</div>
          )}

          <div className="relative pointer-events-auto z-[10005]" ref={volMenuRef}>
            <button onClick={() => { setShowVolMenu(!showVolMenu); setShowSubsMenu(false); setShowQualityMenu(false); }} title="Volume" aria-label="Volume" className="w-10 h-10 glass rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-all outline-none shrink-0 border border-white/10 shadow-lg z-50">
              <VolumeIcon size={18} className="md:w-5 md:h-5" />
            </button>
            {showVolMenu && (
              <div className="absolute top-full right-0 mt-2 w-12 h-28 md:h-36 glass-dark rounded-2xl shadow-2xl p-3 flex justify-center cursor-pointer touch-none z-[10006]" onPointerDown={handleVolPointerDown} onPointerMove={handleVolPointerMove} onPointerUp={handleVolPointerUp}>
                <div ref={volTrackRef} className="relative w-2.5 h-full bg-white/20 rounded-full flex flex-col justify-end overflow-hidden pointer-events-none">
                  <div className="w-full rounded-full shadow-[0_0_15px_rgba(59,130,246,0.6)]" style={{ height: `${(isMuted ? 0 : volume) * 100}%`, background: 'linear-gradient(to top, #2563eb, #60a5fa, #67e8f9)' }} />
                </div>
              </div>
            )}
          </div>
        </div>

        {isLoading && !error ? null : (
        <div className="flex-1 flex items-center justify-center gap-4 md:gap-8 pointer-events-none">
          <button onClick={() => skipTime(-10)} disabled={playbackLocked} className="w-12 h-12 md:w-16 md:h-16 rounded-full glass pointer-events-auto hover:bg-white/20 active:bg-white/30 transition-all flex items-center justify-center text-white relative disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent">
            <RotateCcw size={18} className="md:w-[26px] md:h-[26px]" />
            <span className="absolute text-[7px] md:text-[10px] font-bold mt-0.5">10</span>
          </button>
          <button onClick={togglePlay} disabled={playbackLocked} aria-label={isPlaying ? 'Pause' : 'Play'} className="w-16 h-16 md:w-24 md:h-24 rounded-full glass pointer-events-auto hover:bg-white/20 active:bg-white/30 transition-all flex items-center justify-center text-white shadow-[0_0_30px_rgba(255,255,255,0.15)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent">
            {isPlaying
              ? <Pause size={24} className="md:w-10 md:h-10" fill="currentColor" />
              : <Play size={24} className="md:w-10 md:h-10 ml-1 md:ml-2" fill="currentColor" />}
          </button>
          <button onClick={() => skipTime(10)} disabled={playbackLocked} className="w-12 h-12 md:w-16 md:h-16 rounded-full glass pointer-events-auto hover:bg-white/20 active:bg-white/30 transition-all flex items-center justify-center text-white relative disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent">
            <RotateCw size={18} className="md:w-[26px] md:h-[26px]" />
            <span className="absolute text-[7px] md:text-[10px] font-bold mt-0.5">10</span>
          </button>
        </div>
        )}

        <div className="p-2 md:p-6 bg-gradient-to-t from-black/80 to-transparent flex flex-col gap-2 md:gap-4 relative pointer-events-none">
          <div className="absolute bottom-[4.5rem] md:bottom-20 right-2 md:right-6 z-[10000] flex items-end gap-2 md:gap-3 pointer-events-auto">
            {qualityLevels.length > 0 && (
              <div className="relative">
                <button onClick={() => { setShowQualityMenu(!showQualityMenu); setShowSubsMenu(false); setShowVolMenu(false); setShowControls(true); }} className={`w-10 h-10 md:w-12 md:h-12 rounded-full glass flex items-center justify-center transition-colors ${showQualityMenu ? 'text-white border-white/30 bg-white/20' : 'text-white hover:bg-white/20 border-white/10'}`} title="Video Quality">
                  <Monitor size={18} className="md:w-5 md:h-5" />
                </button>
                {showQualityMenu && (
                  <div className="absolute bottom-full right-0 mb-2 md:mb-3 w-32 md:w-40 glass-dark rounded-2xl flex flex-col p-2 animate-[fadeIn_200ms_ease-out]">
                    <button onClick={() => handleQualityChange('auto')} className={`flex items-center justify-between px-3 py-1.5 text-[11px] md:text-[13px] font-medium hover:bg-white/20 rounded-xl transition-colors ${currentQuality === 'auto' ? 'text-system-blue' : 'text-white'}`}>
                      Auto
                      {currentQuality === 'auto' && <Check size={14} className="opacity-70" />}
                    </button>
                    <div className="h-px bg-white/10 my-0.5 mx-2" />
                    {qualityLevels.map((level) => (
                      <button key={level.index} onClick={() => handleQualityChange(level.index)} className={`flex items-center justify-between px-3 py-1.5 text-[11px] md:text-[13px] font-medium hover:bg-white/20 rounded-xl transition-colors ${currentQuality === level.height ? 'text-system-blue' : 'text-white'}`}>
                        {level.height}p
                        {currentQuality === level.height && <Check size={14} className="opacity-70" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {subtitles.length > 0 && (
              <div className="relative">
                <button onClick={() => { if (playbackLocked) return; setShowSubsMenu(!showSubsMenu); setShowQualityMenu(false); setShowVolMenu(false); setShowSubSettings(false); setShowControls(true); }} disabled={playbackLocked} title={activeSubIndex !== null ? 'Subtitles: on' : 'Subtitles: off'} aria-label={activeSubIndex !== null ? 'Subtitles: on' : 'Subtitles: off'} aria-pressed={activeSubIndex !== null} className={`w-10 h-10 md:w-12 md:h-12 rounded-full glass flex items-center justify-center cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${activeSubIndex !== null ? 'text-system-blue border-system-blue/50 bg-system-blue/10 shadow-[0_0_15px_rgba(59,130,246,0.3)]' : 'text-white/55 hover:text-white hover:bg-white/20 border-white/10'}`}>
                  {activeSubIndex !== null ? <Captions size={18} className="md:w-5 md:h-5" /> : <CaptionsOff size={18} className="md:w-5 md:h-5" />}
                </button>
                {showSubsMenu && (
                  <div className="absolute bottom-full right-0 mb-2 md:mb-3 w-56 md:w-60 max-h-[220px] overflow-y-auto overscroll-contain scrollbar-hide glass-dark rounded-2xl flex flex-col p-2 animate-[fadeIn_200ms_ease-out]">
                    {!showSubSettings ? (
                      <>
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleSubtitle(null, null); }} className={`px-3 py-1.5 text-left text-[11px] md:text-[13px] font-medium hover:bg-white/20 rounded-xl transition-colors ${activeSubIndex === null ? 'text-system-blue' : 'text-white'}`}>
                          Off
                        </button>
                        {subtitleOptions.map(({ sub, index: i }: { sub: { url: string; label: string; lang: string }; index: number }) => (
                          <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleSubtitle(sub, i); }} className={`px-3 py-1.5 text-left text-[11px] md:text-[13px] font-medium hover:bg-white/20 rounded-xl transition-colors ${activeSubIndex === i ? 'text-system-blue' : 'text-white'}`}>
                            {sub.label}
                          </button>
                        ))}
                        <div className="h-px bg-white/10 my-0.5 mx-2" />
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSubSettings(true); }} className="flex items-center gap-2.5 px-3 py-1.5 text-[11px] md:text-[13px] font-medium text-white/70 hover:text-white hover:bg-white/20 rounded-xl transition-colors">
                          <Settings size={14} /> Subtitle Settings
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 px-1 py-0.5 mb-1 border-b border-white/10 shrink-0">
                          <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSubSettings(false); }} className="p-1 hover:bg-white/20 rounded-lg text-white/70 hover:text-white">
                            <ArrowLeft size={14} />
                          </button>
                          <span className="text-[11px] md:text-xs font-bold text-white">Appearance</span>
                        </div>

                        <div className="px-1.5 py-0.5">
                          <label className="text-[10px] font-bold text-white/50 block mb-0.5">Size</label>
                          <div className="flex gap-1.5">
                            {[16, 24, 36, 48].map(s => (
                              <button key={s} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSubSettings(prev => ({...prev, size: s})); }} className={`w-full py-0.5 text-[10px] md:text-[11px] font-bold rounded border ${subSettings.size === s ? 'bg-system-blue border-system-blue text-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>
                                {s === 16 ? 'S' : s === 24 ? 'M' : s === 36 ? 'L' : 'XL'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="px-1.5 py-0.5">
                          <div className="flex items-center justify-between mb-0.5">
                            <label className="text-[10px] font-bold text-white/50 block">Color</label>
                            <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSubSettings(prev => ({...prev, color: '#ffffff'})); }} className={`px-2 py-0.5 text-[9px] font-bold rounded border ${subSettings.color === '#ffffff' ? 'bg-white text-black' : 'border-white/20 text-white/70'}`}>
                              White
                            </button>
                          </div>
                          <div className="relative h-6 rounded-full cursor-pointer flex items-center px-1 touch-none" onPointerDown={handleColorPointerDown} onPointerMove={handleColorPointerMove} onPointerUp={handleColorPointerUp}>
                            <div ref={colorTrackRef} className="w-full h-3 rounded-full shadow-inner relative border border-white/10" style={{ background: 'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)' }} />
                            <div className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full border-[1.5px] border-white/90 bg-white/20 backdrop-blur-md shadow-[0_2px_8px_rgba(0,0,0,0.4),inset_0_2px_4px_rgba(255,255,255,0.6)] pointer-events-none transition-transform ${isDraggingColor ? 'scale-125' : ''}`} style={{ left: `${(parseInt(subSettings.color.match(/hsl\((\d+)/)?.[1] || '0') / 360) * 100}%` }} />
                          </div>
                        </div>

                        <div className="px-1.5 py-0.5">
                          <label className="text-[10px] font-bold text-white/50 block mb-0.5">Background</label>
                          <div className="flex gap-1.5">
                             {[{ label: 'None', val: 'transparent' }, { label: 'Dark', val: 'rgba(0,0,0,0.5)' }, { label: 'Solid', val: 'rgba(0,0,0,0.9)' }].map(bg => (
                              <button key={bg.val} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSubSettings(prev => ({...prev, bg: bg.val})); }} className={`w-full py-0.5 text-[10px] md:text-[11px] font-bold rounded border ${subSettings.bg === bg.val ? 'bg-system-blue border-system-blue text-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>
                                {bg.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="px-1.5 pt-1 pb-0.5 mt-0.5 border-t border-white/10">
                          <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSubSettings(DEFAULT_SUB_SETTINGS); }} className="w-full flex items-center justify-center gap-1.5 py-1 text-[10px] md:text-[11px] font-bold text-white/70 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded transition-colors">
                            <ResetIcon size={12} /> Reset to Defaults
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 md:gap-4 glass rounded-2xl px-2.5 py-1.5 md:px-5 md:py-3 border border-white/10 shadow-lg pointer-events-auto w-full max-w-[calc(100%-1rem)] md:max-w-full mx-auto md:mx-0">
            <span className="text-[11px] md:text-sm font-medium text-white/90 tabular-nums tracking-wide w-9 md:w-12 text-center">{formatTime(currentTime)}</span>
            <div
              ref={barRef}
              data-testid="seek-bar"
              className="flex-1 relative flex items-center h-6 touch-none"
              onPointerMove={handleBarMove}
              onPointerLeave={handleBarLeave}
            >
              {safeDuration > 0 && (
                <div className="absolute inset-0 flex items-center pointer-events-none">
                  {intro && <div className="absolute h-1 md:h-1.5 bg-system-blue shadow-[0_0_10px_rgba(59,130,246,1)] rounded-full z-0" style={{ left: `${(intro.start / safeDuration) * 100}%`, width: `${((intro.end - intro.start) / safeDuration) * 100}%` }} />}
                  {outro && <div className="absolute h-1 md:h-1.5 bg-system-blue shadow-[0_0_10px_rgba(59,130,246,1)] rounded-full z-0" style={{ left: `${(outro.start / safeDuration) * 100}%`, width: `${((outro.end - outro.start) / safeDuration) * 100}%` }} />}
                </div>
              )}
              <GlassSlider
                value={currentTime}
                min={0}
                max={safeDuration || 100}
                step={0.1}
                disabled={playbackLocked}
                onDragStart={() => { setIsScrubbing(true); setScrubValue(currentTime); }}
                onDragEnd={() => setIsScrubbing(false)}
                onChange={(val) => {
                  if (artRef.current?.video) artRef.current.video.currentTime = val;
                  setCurrentTime(val);
                  setScrubValue(val);
                  setHoverTime(val);
                  seekPreview(val);
                }}
                className="w-full z-10"
              />
              {(isScrubbing || hoverTime !== null) && safeDuration > 0 && (
                <div
                  data-testid="seek-preview"
                  className="absolute -top-2 z-30 pointer-events-none -translate-x-1/2 -translate-y-full"
                  style={{ left: `${Math.max(0, Math.min(100, (((isScrubbing ? scrubValue : hoverTime!) / safeDuration) * 100)))}%` }}
                >
                  <div className="glass rounded-lg overflow-hidden border border-white/15 shadow-2xl">
                    {previewTile ? (
                      <div
                        className="block w-[160px] bg-black"
                        style={{
                          aspectRatio: `${previewTile.w} / ${previewTile.h}`,
                          backgroundImage: `url("${previewTile.url}")`,
                          // Tiles are cropped out of one sheet, so both the sheet and
                          // the offset scale by the same factor.
                          backgroundSize: previewTile.sheetWidth
                            ? `${(previewTile.sheetWidth * 160) / previewTile.w}px auto`
                            : 'auto',
                          backgroundPosition: `-${(previewTile.x * 160) / previewTile.w}px -${(previewTile.y * 160) / previewTile.w}px`,
                          backgroundRepeat: 'no-repeat'
                        }}
                        role="img"
                        aria-label="Seek preview"
                      />
                    ) : (
                      <canvas ref={previewCanvasRef} className="block w-[160px] h-auto bg-black/60" />
                    )}
                    <div className="px-2 py-0.5 text-center text-[11px] font-bold text-white tabular-nums">
                      {formatTime(isScrubbing ? scrubValue : hoverTime!)}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <span className="hidden sm:block text-sm font-medium text-white/60 tabular-nums tracking-wide w-12 text-center">-{formatTime(safeDuration - currentTime)}</span>
          </div>
        </div>
      </div>
      )}

    </div>
  );
}