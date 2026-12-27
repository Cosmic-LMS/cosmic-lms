'use client';

import dynamic from 'next/dynamic';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Settings,
  Subtitles,
} from 'lucide-react';
import Hls from 'hls.js';
import { useTranslations } from 'next-intl';
import { SpeedSlider } from './SpeedSlider';

// Dynamic import to avoid SSR issues
const ReactPlayer = dynamic(() => import('react-player'), {
  ssr: false,
  loading: () => (
    <div className="w-full aspect-video bg-[var(--cosmic-bg-card)]/80 animate-pulse rounded-xl flex items-center justify-center">
      <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
    </div>
  ),
});

export interface VideoPlayerSource {
  id: string;
  kind: 'bunny' | 's3' | 'youtube' | 'vimeo' | 'external';
  url: string;
  label?: string;
  posterUrl?: string;
  /** Hidden safety-net source (e.g. a progressive MP4). Never offered in the
   *  source switcher and never the default pick when a visible source is playable —
   *  only reached automatically once every visible source has failed/can't play. */
  hidden?: boolean;
}

export interface VideoPlayerProps {
  /** Video source URL (YouTube, Vimeo, or direct file URL). Used when `sources` is not provided. */
  src: string;
  /** Optional ordered list of sources for fallback playback. First source is primary. */
  sources?: VideoPlayerSource[];
  /** Video title for accessibility */
  title?: string;
  /** Poster/thumbnail image URL */
  poster?: string;
  /** Subtitles configuration */
  subtitles?: {
    src: string;
    label: string;
    language: string;
    default?: boolean;
  }[];
  /** Additional CSS class */
  className?: string;
  /** Callback when video ends */
  onEnded?: () => void;
  /** Callback for time updates */
  onTimeUpdate?: (currentTime: number) => void;
}

/** Time (ms) to wait for first metadata load before treating a source as broken */
const SOURCE_LOAD_TIMEOUT_MS = 8000;
/** Time (ms) playback may stay frozen (currentTime not advancing) before falling back.
 *  Catches sources whose manifest loads but whose segments stall — e.g. a geo-blocked
 *  origin where only the small playlist files get through. */
const STALL_TIMEOUT_MS = 12000;
/** Speeds offered in the settings menu */
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function sourceKindLabel(kind: VideoPlayerSource['kind']): string {
  switch (kind) {
    case 'bunny': return 'Bunny';
    case 's3': return 'S3';
    case 'youtube': return 'YouTube';
    case 'vimeo': return 'Vimeo';
    default: return 'URL';
  }
}

function sourcesStorageKey(sources: VideoPlayerSource[]): string {
  return 'video.preferredSource.' + sources.map(s => s.id).join('|');
}

/** True if the URL is an HLS playlist (handles query strings, e.g. ?token=). */
function isHlsUrl(url: string | undefined): boolean {
  return !!url && /\.m3u8(\?|$)/i.test(url);
}

/** Whether this browser can play HLS at all: MSE (hls.js) or native (Safari/iOS).
 *  Computed from a throwaway <video> — capability is constant within a session. */
function detectHlsPlayable(): boolean {
  if (typeof window === 'undefined') return true; // optimistic during SSR
  if (Hls.isSupported()) return true;
  const probe = document.createElement('video');
  return !!probe.canPlayType('application/vnd.apple.mpegurl');
}

/** Format seconds to mm:ss display */
function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Custom video player with controls, subtitles support, and playback speed
 * Uses react-player for cross-platform compatibility
 */
export function VideoPlayer({
  src,
  sources,
  title,
  poster,
  subtitles,
  className = '',
  onEnded,
  onTimeUpdate,
}: VideoPlayerProps) {
  const t = useTranslations('common.videoPlayer');
  const playerRef = useRef<any>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingSeekRef = useRef<number>(0);
  const pendingPlayRef = useRef<boolean>(false);
  // Stable refs so tryNextSource/pickSource don't need currentTime/playing in deps
  // (adding state to those deps would cause HLS to reinitialize every second/frame)
  const currentTimeRef = useRef<number>(0);
  const playingRef = useRef<boolean>(false);
  const freezeCanvasRef = useRef<HTMLCanvasElement>(null);
  // True after applyPendingSwitch issued a seek — keeps frozen overlay up until
  // `seeked` fires, otherwise the user sees the first frame at t=0 before the seek lands.
  const awaitingSeekRef = useRef<boolean>(false);
  // True while a source switch is in progress — used to suppress spurious pause/play
  // events that fire when the video element's src is swapped, otherwise the controls
  // flicker as if the cursor left the player area.
  const switchingRef = useRef<boolean>(false);

  // Whether this browser can play HLS at all. Computed once — a viewer with MSE
  // disabled (hardened/privacy browser, corporate policy) can't play any .m3u8,
  // so HLS-only sources must be treated as unplayable here rather than fed to the
  // native element (which then throws "no supported source").
  const hlsPlayable = useMemo(() => detectHlsPlayable(), []);
  const sourcePlayable = useCallback(
    (s: VideoPlayerSource) => (isHlsUrl(s.url) ? hlsPlayable : true),
    [hlsPlayable]
  );

  // Derive multi-source state. If `sources` empty, treat single `src` as one external source.
  // Memoized so its identity is stable across renders — otherwise tryNextSource (which
  // depends on it) gets a new identity every render, re-running the HLS init effect on
  // each state update (e.g. MANIFEST_PARSED → setIsReady). That tore down and recreated
  // Hls in a loop: master.m3u8 (cached 200) then an aborted variant playlist.m3u8
  // (NS_BINDING_ABORTED), forever.
  const effectiveSources: VideoPlayerSource[] = useMemo(
    () =>
      sources && sources.length > 0
        ? sources
        : src
          ? [{ id: '__legacy__', kind: 'external', url: src }]
          : [],
    [sources, src]
  );

  const storageKey = effectiveSources.length > 1 ? sourcesStorageKey(effectiveSources) : null;
  const [activeIdx, setActiveIdx] = useState<number>(() => {
    // Default to the first playable VISIBLE source; only fall back to a hidden
    // source (e.g. the MP4 safety net) when no visible source can play here —
    // e.g. all visible sources are HLS and MSE is unavailable.
    const firstVisible = effectiveSources.findIndex(s => !s.hidden && sourcePlayable(s));
    const firstPlayable =
      firstVisible >= 0 ? firstVisible : effectiveSources.findIndex(sourcePlayable);
    const fallback = firstPlayable >= 0 ? firstPlayable : 0;
    if (typeof window === 'undefined' || !storageKey) return fallback;
    const stored = localStorage.getItem(storageKey);
    if (!stored) return fallback;
    const idx = effectiveSources.findIndex(s => s.id === stored);
    const storedSource = idx >= 0 ? effectiveSources[idx] : undefined;
    // Honour the stored preference only if it's a visible source that's playable here.
    if (storedSource && !storedSource.hidden && sourcePlayable(storedSource)) return idx;
    return fallback;
  });
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set());
  const [allFailed, setAllFailed] = useState(false);
  const [showSourceMenu, setShowSourceMenu] = useState(false);
  // Bumped on every manual (re)try so re-selecting the SAME source still forces a
  // full HLS re-init — otherwise effectiveSrc is unchanged and the effect won't re-run,
  // leaving a dead source unrecoverable.
  const [reloadNonce, setReloadNonce] = useState(0);

  const activeSource = effectiveSources[activeIdx] ?? effectiveSources[0];
  const effectiveSrc = activeSource?.url ?? '';
  const requestedPoster = poster ?? activeSource?.posterUrl;

  // Probe the poster before showing it: a broken URL (storage outage) would
  // otherwise leave an empty frame plus a failed background request. Without a
  // poster the player just shows its normal dark first frame.
  const [brokenPoster, setBrokenPoster] = useState<string | null>(null);
  useEffect(() => {
    if (!requestedPoster || typeof window === 'undefined') return;
    const probe = new window.Image();
    probe.onerror = () => setBrokenPoster(requestedPoster);
    probe.src = requestedPoster;
    return () => { probe.onerror = null; };
  }, [requestedPoster]);
  const effectivePoster = requestedPoster && requestedPoster !== brokenPoster ? requestedPoster : undefined;

  // No source is playable in this browser (e.g. every source is HLS and MSE is off).
  // Distinct from `allFailed` (sources reachable but broken) — drives a dedicated
  // "update/your browser can't play this" overlay instead of a raw native error.
  const noPlayableSource =
    effectiveSources.length > 0 && !effectiveSources.some(sourcePlayable);

  // Sources the user may pick manually (hidden safety-net sources excluded).
  const visibleSourceCount = effectiveSources.filter(s => !s.hidden).length;

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('subtitles-enabled');
      if (stored !== null) return stored === 'true';
    }
    return !!subtitles?.find(s => s.default);
  });
  const [isReady, setIsReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  // True while a source switch is in progress — freezes the previous frame on canvas
  // so the user doesn't see a poster/black flash while the new source loads.
  const [frozen, setFrozen] = useState(false);
  // Keep refs in sync so callbacks stay stable (no state in deps)
  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  const [subtitleBlobUrl, setSubtitleBlobUrl] = useState<string | null>(null);
  const [activeCueText, setActiveCueText] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = () => {
      const el = document.fullscreenElement ?? (document as any).webkitFullscreenElement;
      setIsFullscreen(!!el);
    };
    document.addEventListener('fullscreenchange', handler);
    document.addEventListener('webkitfullscreenchange', handler);
    return () => {
      document.removeEventListener('fullscreenchange', handler);
      document.removeEventListener('webkitfullscreenchange', handler);
    };
  }, []);

  // HLS quality levels
  const [qualityLevels, setQualityLevels] = useState<{ height: number; index: number }[]>([]);
  const [currentQuality, setCurrentQuality] = useState<number>(-1); // -1 = auto, else actual playing level index
  const [isAutoQuality, setIsAutoQuality] = useState<boolean>(true); // true until the user pins a fixed level
  const hlsRef = useRef<Hls | null>(null);

  const hideControlsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Check if this is an HLS stream or a direct file (not YouTube/Vimeo)
  const isHlsStream = effectiveSrc?.endsWith('.m3u8');
  const isDirectFile = isHlsStream || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(effectiveSrc || '');

  // Capture the current playing frame onto the freeze canvas. Used to mask the
  // poster/black flash that the video element shows while a new source loads.
  // drawImage works even on cross-origin video as long as we never read pixels back
  // (no toDataURL / getImageData).
  const captureCurrentFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = freezeCanvasRef.current;
    if (!video || !canvas) return false;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return false;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    try {
      ctx.drawImage(video, 0, 0, w, h);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Auto-fallback: mark current source as failed and switch to next available.
  const tryNextSource = useCallback((reason: string) => {
    const current = effectiveSources[activeIdx];
    if (!current) return;
    console.warn('[VideoPlayer] source failed:', current.id, reason);
    if (captureCurrentFrame()) setFrozen(true);
    switchingRef.current = true;
    pendingSeekRef.current = currentTimeRef.current;
    pendingPlayRef.current = playingRef.current;
    setFailedIds(prev => {
      if (prev.has(current.id)) return prev;
      const next = new Set(prev);
      next.add(current.id);
      return next;
    });
    const nextIdx = effectiveSources.findIndex(
      (s, i) =>
        i !== activeIdx && !failedIds.has(s.id) && s.id !== current.id && sourcePlayable(s)
    );
    if (nextIdx >= 0) {
      setIsReady(false);
      setHasStarted(false);
      setActiveIdx(nextIdx);
    } else if (!effectiveSources.some(sourcePlayable)) {
      // Nothing is playable here at all — let the unsupported-browser overlay show
      // (noPlayableSource), don't flash the generic "all failed / retry" UI.
    } else {
      setAllFailed(true);
    }
  }, [activeIdx, captureCurrentFrame, effectiveSources, failedIds, sourcePlayable]);

  // Reset ready flag + clear allFailed when source switches.
  // Intentionally NOT resetting `hasStarted` — once the user has started watching,
  // the poster shouldn't reappear during a source switch.
  useEffect(() => {
    setIsReady(false);
    setAllFailed(false);
    setQualityLevels([]);
    setCurrentQuality(-1);
    setIsAutoQuality(true);
  }, [activeSource?.id]);

  // Apply pending seek + resume play after source switch. Called from `canplay`
  // (video element) or onReady (ReactPlayer) — `isReady` alone is too early because
  // HLS sets it on MANIFEST_PARSED before any segments are buffered, causing the seek
  // to silently fail and the time to reset to 0.
  const applyPendingSwitch = useCallback(() => {
    const seekTo = pendingSeekRef.current;
    const shouldPlay = pendingPlayRef.current;
    if (seekTo <= 0 && !shouldPlay) {
      setFrozen(false);
      return;
    }
    pendingSeekRef.current = 0;
    pendingPlayRef.current = false;

    if (seekTo > 0) {
      awaitingSeekRef.current = true;
      if (isDirectFile && videoRef.current) {
        videoRef.current.currentTime = seekTo;
      } else {
        const player = playerRef.current;
        if (player?.seekTo) {
          player.seekTo(seekTo, 'seconds');
        } else if (player?.getInternalPlayer) {
          const internal = player.getInternalPlayer();
          if (internal?.currentTime !== undefined) internal.currentTime = seekTo;
        }
      }
    }

    if (shouldPlay) {
      if (isDirectFile && videoRef.current) {
        videoRef.current.play().then(() => setPlaying(true)).catch(() => {
          setPlaying(false);
          setFrozen(false);
        });
      } else {
        setPlaying(true);
        const player = playerRef.current;
        const internal = player?.getInternalPlayer?.();
        if (internal?.play) internal.play().catch?.(() => {
          setPlaying(false);
          setFrozen(false);
        });
      }
    } else {
      setFrozen(false);
    }
  }, [isDirectFile]);

  // Load timeout: if metadata doesn't arrive in N seconds, treat as broken (catches RU blocking)
  useEffect(() => {
    if (!effectiveSrc || isReady || allFailed) return;
    if (effectiveSources.length <= 1) return; // nothing to fall back to
    const timer = setTimeout(() => {
      if (!isReady) tryNextSource('load-timeout');
    }, SOURCE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [effectiveSrc, isReady, allFailed, effectiveSources.length, tryNextSource]);

  // Stall watchdog: a source can pass MANIFEST_PARSED (isReady=true, so the load
  // timeout above is already cleared) yet stall on variant playlists / segments.
  // If the user is trying to play but currentTime doesn't advance for a while,
  // treat the source as broken and fall back to the next one.
  const lastProgressRef = useRef<{ t: number; at: number }>({ t: 0, at: 0 });
  useEffect(() => {
    if (effectiveSources.length <= 1 || allFailed) return;
    lastProgressRef.current = { t: currentTimeRef.current, at: Date.now() };
    const interval = setInterval(() => {
      const now = Date.now();
      if (!playingRef.current) {
        lastProgressRef.current.at = now; // not trying to play → not a stall
        return;
      }
      if (Math.abs(currentTimeRef.current - lastProgressRef.current.t) > 0.25) {
        lastProgressRef.current = { t: currentTimeRef.current, at: now };
      } else if (now - lastProgressRef.current.at > STALL_TIMEOUT_MS) {
        tryNextSource('playback-stall');
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [effectiveSources.length, allFailed, activeSource?.id, tryNextSource]);

  // Manual switch: user picks a source from the dropdown.
  const pickSource = useCallback((idx: number) => {
    setShowSourceMenu(false);
    if (idx === activeIdx) return;
    if (storageKey) {
      const id = effectiveSources[idx]?.id;
      if (id) localStorage.setItem(storageKey, id);
    }
    if (captureCurrentFrame()) setFrozen(true);
    switchingRef.current = true;
    pendingSeekRef.current = currentTimeRef.current;
    pendingPlayRef.current = playingRef.current;
    // Clear failures so manual pick wins
    setFailedIds(new Set());
    setAllFailed(false);
    setActiveIdx(idx);
  }, [activeIdx, captureCurrentFrame, effectiveSources, storageKey]);

  // Retry a specific source — used from the "all failed" overlay so the user can
  // force the source that actually works for their location (e.g. the foreign CDN
  // when the RU S3 origin is blocked). Clears the failed set and re-inits HLS even
  // if this source is already the active one (via reloadNonce).
  const retrySource = useCallback((idx: number) => {
    if (storageKey) {
      const id = effectiveSources[idx]?.id;
      if (id) localStorage.setItem(storageKey, id);
    }
    pendingSeekRef.current = currentTimeRef.current;
    pendingPlayRef.current = playingRef.current;
    switchingRef.current = true;
    setFrozen(false);
    setFailedIds(new Set());
    setAllFailed(false);
    setIsReady(false);
    setHasStarted(false);
    setActiveIdx(idx);
    setReloadNonce(n => n + 1);
  }, [effectiveSources, storageKey]);

  // Retry-all: re-attempt every source from the top
  const retryAll = useCallback(() => {
    setFailedIds(new Set());
    setAllFailed(false);
    setActiveIdx(0);
    setReloadNonce(n => n + 1);
  }, []);

  // Fetch VTT subtitle as blob URL to avoid crossOrigin issues
  useEffect(() => {
    if (!subtitles?.length || !subtitles[0]) return;
    const sub = subtitles[0];
    let revoked = false;

    fetch(sub.src)
      .then(r => r.ok ? r.blob() : null)
      .then(blob => {
        if (blob && !revoked) {
          setSubtitleBlobUrl(URL.createObjectURL(blob));
        }
      })
      .catch(() => {});

    return () => {
      revoked = true;
      setSubtitleBlobUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [subtitles?.[0]?.src]);

  // Initialize native video: HLS.js for .m3u8, direct src for mp4/webm
  useEffect(() => {
    if (!isDirectFile || !videoRef.current) return;

    // Direct file (mp4, webm, etc.) — just set src
    if (!isHlsStream) {
      videoRef.current.src = effectiveSrc;
      setIsReady(true);
      return;
    }

    // HLS stream — use HLS.js
    if (!Hls.isSupported()) {
      // Fallback: Some browsers (Safari) have native HLS support
      if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
        videoRef.current.src = effectiveSrc;
        setIsReady(true);
      } else {
        // No MSE and no native HLS — this source can't play here. Skip to the next
        // source (e.g. a progressive MP4 fallback). If none, `noPlayableSource`
        // drives the unsupported-browser overlay.
        tryNextSource('no-hls-support');
      }
      return;
    }

    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
    });

    hlsRef.current = hls;

    hls.loadSource(effectiveSrc);
    hls.attachMedia(videoRef.current);

    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      setIsReady(true);
      if (data.levels && data.levels.length > 1) {
        // Floor auto-ABR at 480p — never drop to lower-resolution renditions
        const minBitrate = data.levels
          .filter((l) => l.height && l.height >= 480)
          .reduce((min, l) => Math.min(min, l.bitrate || Infinity), Infinity);
        if (minBitrate !== Infinity) {
          hls.config.minAutoBitrate = minBitrate;
        }

        const levels = data.levels
          .map((level, index) => ({
            height: level.height,
            index,
          }))
          .filter((l) => l.height && l.height >= 480)
          .sort((a, b) => b.height - a.height);
        setQualityLevels(levels);
        setCurrentQuality(hls.currentLevel);
      }
    });

    hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
      setCurrentQuality(data.level);
    });

    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) {
        console.error('[VideoPlayer] HLS fatal error:', data);
        hls.destroy();
        tryNextSource(`hls-${data.type}`);
      }
    });

    return () => {
      hls.destroy();
      hlsRef.current = null;
    };
  }, [effectiveSrc, isDirectFile, isHlsStream, tryNextSource, reloadNonce]);

  // Sync playing state with native video element
  useEffect(() => {
    if (!isDirectFile || !videoRef.current) return;

    if (playing) {
      videoRef.current.play().catch(() => {
        setPlaying(false);
      });
    } else {
      videoRef.current.pause();
    }
  }, [playing, isDirectFile]);

  // Sync volume/muted state with native video element
  useEffect(() => {
    if (!isDirectFile || !videoRef.current) return;

    videoRef.current.volume = volume;
    videoRef.current.muted = muted;
  }, [volume, muted, isDirectFile]);

  // Sync playback rate with native video element for HLS
  // On mobile browsers (especially Safari/iOS), the browser resets playbackRate
  // to defaultPlaybackRate on load, buffering or play state changes, so we set
  // both. A ratechange listener re-applies the desired rate if it is still lost.
  // In iOS native fullscreen (webkitEnterFullscreen) our controls are hidden and
  // the user changes speed from the system menu — adopt that rate instead of
  // fighting it, otherwise speed changes there snap back to the old value.
  useEffect(() => {
    if (!isDirectFile || !videoRef.current) return;

    const video = videoRef.current;
    video.defaultPlaybackRate = playbackRate;
    video.playbackRate = playbackRate;

    let applying = false;
    const handleRateChange = () => {
      if (applying || Math.abs(video.playbackRate - playbackRate) <= 0.01) return;
      if ((video as any).webkitDisplayingFullscreen) {
        setPlaybackRate(video.playbackRate);
        return;
      }
      applying = true;
      video.playbackRate = playbackRate;
      applying = false;
    };

    video.addEventListener('ratechange', handleRateChange);
    return () => {
      video.removeEventListener('ratechange', handleRateChange);
    };
  }, [playbackRate, isDirectFile]);

  // Sync subtitle track mode with subtitlesEnabled state
  useEffect(() => {
    const video = videoRef.current;
    if (!video?.textTracks) return;

    // Use 'hidden' mode so the browser loads cues but does NOT render them natively —
    // we render them manually below for full control over positioning.
    const syncMode = () => {
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        if (!track || track.kind !== 'subtitles') continue;
        track.mode = subtitlesEnabled ? 'hidden' : 'disabled';
      }
    };

    const updateActiveCue = () => {
      if (!subtitlesEnabled) {
        setActiveCueText('');
        return;
      }
      let text = '';
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        if (!track || track.kind !== 'subtitles') continue;
        const cues = track.activeCues;
        if (cues) {
          for (let j = 0; j < cues.length; j++) {
            const cue = cues[j] as VTTCue;
            text += (text ? '\n' : '') + cue.text;
          }
        }
      }
      setActiveCueText(text);
    };

    syncMode();
    updateActiveCue();

    const perTrackListeners: Array<{ track: TextTrack; handler: () => void }> = [];
    const attachTrackListeners = () => {
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        if (!track || track.kind !== 'subtitles') continue;
        if (perTrackListeners.some(l => l.track === track)) continue;
        const handler = () => updateActiveCue();
        track.addEventListener('cuechange', handler);
        perTrackListeners.push({ track, handler });
      }
    };
    attachTrackListeners();

    const onAddTrack = () => {
      syncMode();
      attachTrackListeners();
    };
    video.textTracks.addEventListener('addtrack', onAddTrack);

    return () => {
      video.textTracks.removeEventListener('addtrack', onAddTrack);
      for (const { track, handler } of perTrackListeners) {
        track.removeEventListener('cuechange', handler);
      }
    };
  }, [subtitlesEnabled, isReady]);

  // Handle quality change
  const handleQualityChange = useCallback((levelIndex: number) => {
    if (hlsRef.current) {
      // -1 puts hls.js back into adaptive (auto) mode; >=0 pins a fixed level.
      hlsRef.current.currentLevel = levelIndex;
    }
    setIsAutoQuality(levelIndex === -1);
    if (levelIndex !== -1) setCurrentQuality(levelIndex);
    setShowSettings(false);
  }, []);

  /** Get duration from player (handles different player structures) */
  const getPlayerDuration = useCallback(() => {
    const player = playerRef.current;
    if (!player) return 0;

    // HTMLMediaElement compatible interface (react-player v3+)
    if (typeof player.duration === 'number' && !isNaN(player.duration) && player.duration > 0) {
      return player.duration;
    }

    // Try react-player method
    if (typeof player.getDuration === 'function') {
      const dur = player.getDuration();
      if (dur && !isNaN(dur) && dur > 0) return dur;
    }

    // Try internal player (native video element)
    if (typeof player.getInternalPlayer === 'function') {
      const internal = player.getInternalPlayer();
      if (internal?.duration && !isNaN(internal.duration)) {
        return internal.duration;
      }
    }

    return 0;
  }, []);

  const handleMouseMove = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimeout.current) {
      clearTimeout(hideControlsTimeout.current);
    }
    if (playing) {
      hideControlsTimeout.current = setTimeout(() => {
        setShowControls(false);
        setShowSettings(false);
      }, 3000);
    }
  }, [playing]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value);
    setCurrentTime(value);

    // For direct files (HLS/MP4), use native video element
    if (isDirectFile && videoRef.current) {
      videoRef.current.currentTime = value;
      return;
    }

    // For ReactPlayer
    const player = playerRef.current;
    if (!player) return;

    if (typeof player.currentTime !== 'undefined') {
      player.currentTime = value;
    } else if (player.seekTo) {
      player.seekTo(value, 'seconds');
    } else if (player.getInternalPlayer) {
      const internal = player.getInternalPlayer();
      if (internal?.currentTime !== undefined) {
        internal.currentTime = value;
      }
    }
  }, [isDirectFile]);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    const video = videoRef.current;

    // Check if already fullscreen (standard or webkit)
    const fullscreenEl = document.fullscreenElement ?? (document as any).webkitFullscreenElement;

    if (fullscreenEl) {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      }
      return;
    }

    // Try standard Fullscreen API on container (works on desktop + Android)
    if (container?.requestFullscreen) {
      container.requestFullscreen();
    } else if ((container as any)?.webkitRequestFullscreen) {
      (container as any).webkitRequestFullscreen();
    } else {
      // iOS Safari: only <video> elements support fullscreen via webkitEnterFullscreen
      const videoEl = video ?? playerRef.current?.getInternalPlayer?.();
      if ((videoEl as any)?.webkitEnterFullscreen) {
        (videoEl as any).webkitEnterFullscreen();
      }
    }
  }, []);

  const seekBy = useCallback((delta: number) => {
    if (isDirectFile && videoRef.current) {
      const newTime = Math.max(0, Math.min(videoRef.current.currentTime + delta, videoRef.current.duration || 0));
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
      return;
    }
    const player = playerRef.current;
    if (!player) return;
    let current = 0;
    if (typeof player.getCurrentTime === 'function') {
      current = player.getCurrentTime();
    } else if (typeof player.currentTime === 'number') {
      current = player.currentTime;
    }
    const dur = getPlayerDuration();
    const newTime = Math.max(0, Math.min(current + delta, dur));
    if (typeof player.seekTo === 'function') {
      player.seekTo(newTime, 'seconds');
    } else if (typeof player.getInternalPlayer === 'function') {
      const internal = player.getInternalPlayer();
      if (internal?.currentTime !== undefined) internal.currentTime = newTime;
    }
    setCurrentTime(newTime);
  }, [isDirectFile, getPlayerDuration]);

  // Keyboard shortcuts: Space (play/pause), ←/→ (seek ±5s), ↑/↓ (volume ±10%), F (fullscreen), M (mute)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!containerRef.current?.contains(document.activeElement)) return;
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
        || target.getAttribute('role') === 'slider';
      const isButton = target.tagName === 'BUTTON';

      switch (e.code) {
        case 'Space':
          if (isInput || isButton) return;
          e.preventDefault();
          setPlaying(prev => !prev);
          break;
        case 'ArrowLeft':
          if (isInput) return;
          e.preventDefault();
          seekBy(-5);
          break;
        case 'ArrowRight':
          if (isInput) return;
          e.preventDefault();
          seekBy(5);
          break;
        case 'ArrowUp':
          if (isInput) return;
          e.preventDefault();
          setVolume(prev => Math.min(1, Math.round((prev + 0.1) * 100) / 100));
          setMuted(false);
          break;
        case 'ArrowDown':
          if (isInput) return;
          e.preventDefault();
          setVolume(prev => Math.max(0, Math.round((prev - 0.1) * 100) / 100));
          break;
        case 'KeyF':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'KeyM':
          e.preventDefault();
          setMuted(prev => !prev);
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [toggleFullscreen, seekBy]);

  if (!effectiveSrc) {
    return (
      <div className={`bg-[var(--cosmic-bg-card)]/50 rounded-xl flex items-center justify-center aspect-video ${className}`}>
        <p className="text-slate-400">No video source</p>
      </div>
    );
  }

  const played = duration > 0 ? currentTime / duration : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      className={`cosmic-night relative bg-black rounded-xl overflow-hidden group aspect-video [&:fullscreen]:aspect-auto [&:fullscreen]:!rounded-none outline-none ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => playing && setShowControls(false)}
    >
      {/* Freeze-frame overlay — shown during source switches to mask the poster/black flash */}
      <canvas
        ref={freezeCanvasRef}
        className={`absolute inset-0 z-20 w-full h-full object-contain pointer-events-none transition-opacity duration-150 ${
          frozen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Loader shown over frozen frame so the user knows we're swapping sources */}
      <div
        className={`absolute inset-0 z-30 flex items-center justify-center pointer-events-none transition-opacity duration-150 ${
          frozen ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="bg-black/50 rounded-full p-4 backdrop-blur-sm">
          <div className="w-10 h-10 border-4 border-white/30 border-t-white rounded-full animate-spin" />
        </div>
      </div>

      {/* Poster overlay — fades out on first play and stays hidden afterwards,
          so pausing shows the current frame instead of the poster */}
      {effectivePoster && (
        <div
          className={`absolute inset-0 z-10 bg-cover bg-center transition-opacity duration-500 ease-out ${
            hasStarted ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{ backgroundImage: `url(${effectivePoster})` }}
        />
      )}

      {/* Clickable overlay — click anywhere on video to toggle play/pause */}
      <div
        className="absolute inset-0 z-10 cursor-pointer"
        onClick={() => setPlaying(!playing)}
      />

      {/* Center play/pause button overlay */}
      <button
        onClick={() => setPlaying(!playing)}
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 rounded-full transition-opacity duration-200 focus-visible:outline-offset-4 ${
          playing
            ? (showControls ? 'opacity-100' : 'opacity-0 pointer-events-none')
            : 'opacity-100'
        }`}
        aria-label={playing ? 'Pause video' : 'Play video'}
        type="button"
      >
        <div className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
          playing
            ? 'bg-black/50 shadow-black/20 hover:bg-black/70'
            : 'bg-indigo-600/90 shadow-indigo-500/30 hover:scale-110'
        }`}>
          {playing ? (
            <Pause className="w-8 h-8 text-white" fill="white" />
          ) : (
            <Play className="w-8 h-8 text-white ml-1" fill="white" />
          )}
        </div>
      </button>

      {/* Native video element for direct files (HLS/MP4) */}
      {isDirectFile ? (
        <video
          ref={videoRef}
          className="w-full h-full object-contain bg-black block focus:outline-none [&::-webkit-media-controls]:!hidden [&::-webkit-media-controls-enclosure]:!hidden [&::-webkit-media-controls-panel]:!hidden"
          poster={hasStarted ? undefined : effectivePoster}
          controls={false}
          playsInline
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (dur && !isNaN(dur) && dur > 0) {
              setDuration(dur);
            }
            setIsReady(true);
          }}
          onCanPlay={() => {
            setIsReady(true);
            applyPendingSwitch();
          }}
          onTimeUpdate={(e) => {
            const time = e.currentTarget.currentTime;
            setCurrentTime(time);
            onTimeUpdate?.(time);
          }}
          onPlay={() => {
            setPlaying(true);
            setHasStarted(true);
          }}
          onPlaying={() => {
            switchingRef.current = false;
            if (!awaitingSeekRef.current) setFrozen(false);
          }}
          onSeeked={() => {
            if (awaitingSeekRef.current) {
              awaitingSeekRef.current = false;
              setFrozen(false);
            }
          }}
          onPause={() => {
            // Ignore pause events emitted while swapping the source — those don't
            // reflect the user's intent and would make the controls flicker visible.
            if (switchingRef.current) return;
            setPlaying(false);
          }}
          onError={() => tryNextSource('native-video-error')}
          onEnded={() => {
            setPlaying(false);
            onEnded?.();
          }}
        >
          {subtitleBlobUrl && subtitles?.[0] && (
            <track
              kind="subtitles"
              src={subtitleBlobUrl}
              srcLang={subtitles[0].language}
              label={subtitles[0].label}
              default={subtitles[0].default}
            />
          )}
        </video>
      ) : (
        /* @ts-expect-error - ReactPlayer types from dynamic import don't match actual react-player API */
        <ReactPlayer
          ref={playerRef}
          src={effectiveSrc}
          width="100%"
          height="100%"
          style={{ aspectRatio: '16/9' }}
          playing={playing}
          muted={muted}
          volume={volume}
          playbackRate={playbackRate}
          onReady={() => {
            setIsReady(true);
            const dur = getPlayerDuration();
            if (dur > 0) setDuration(dur);
            applyPendingSwitch();
          }}
          onError={() => tryNextSource('react-player-error')}
          onPlay={() => {
            setPlaying(true);
            setHasStarted(true);
            switchingRef.current = false;
            if (!awaitingSeekRef.current) setFrozen(false);
          }}
          onSeeked={() => {
            if (awaitingSeekRef.current) {
              awaitingSeekRef.current = false;
              setFrozen(false);
            }
          }}
          onPause={() => {
            if (switchingRef.current) return;
            setPlaying(false);
          }}
          onEnded={() => {
            setPlaying(false);
            onEnded?.();
          }}
          onDurationChange={(dur: number) => {
            if (dur && !isNaN(dur) && dur > 0) {
              setDuration(dur);
            }
          }}
          onTimeUpdate={(e: React.SyntheticEvent<HTMLVideoElement>) => {
            const time = e.currentTarget?.currentTime ?? 0;
            setCurrentTime(time);
            onTimeUpdate?.(time);
            // Get duration if not set yet
            if (duration === 0) {
              const dur = e.currentTarget?.duration ?? getPlayerDuration();
              if (dur && !isNaN(dur) && dur > 0) setDuration(dur);
            }
          }}
          config={{
            file: {
              attributes: {
                poster: effectivePoster,
              },
              tracks: subtitleBlobUrl && subtitles?.[0] ? [{
                kind: 'subtitles' as const,
                src: subtitleBlobUrl,
                srcLang: subtitles[0].language,
                label: subtitles[0].label,
                default: subtitles[0].default,
              }] : [],
            },
          }}
        />
      )}

      {/* Manually rendered subtitles (positioned above controls) */}
      {subtitlesEnabled && activeCueText && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded bg-black/80 text-white leading-snug text-center whitespace-pre-line pointer-events-none transition-[bottom] duration-200 ${
            isFullscreen
              ? 'max-w-[80%] text-base md:text-lg'
              : 'max-w-[95%] text-xs sm:text-sm'
          } ${
            showControls || !playing ? 'bottom-24' : 'bottom-10'
          }`}
        >
          {activeCueText}
        </div>
      )}

      {/* Custom controls */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 transition-opacity duration-300 ${
          showControls || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Progress bar */}
        <div className="mb-3">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime || 0}
            onChange={handleSeek}
            className="w-full h-1 bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-indigo-500 hover:[&::-webkit-slider-thumb]:bg-indigo-400"
            style={{
              background: `linear-gradient(to right, rgb(99 102 241) ${played * 100}%, rgb(255 255 255 / 0.2) ${played * 100}%)`,
            }}
          />
        </div>

        {/* Controls row */}
        <div className="flex items-center gap-3">
          {/* Play/Pause */}
          <button
            onClick={() => setPlaying(!playing)}
            className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
            aria-label={playing ? 'Pause' : 'Play'}
            type="button"
          >
            {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </button>

          {/* Volume */}
          <div className="flex items-center group/volume">
            <button
              onClick={() => setMuted(!muted)}
              className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
              aria-label={muted ? 'Unmute' : 'Mute'}
              type="button"
            >
              {muted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setVolume(parseFloat(e.target.value));
                setMuted(false);
              }}
              className="w-0 group-hover/volume:w-20 h-1 opacity-0 group-hover/volume:opacity-100 transition-all duration-200 cursor-pointer accent-white"
              style={{
                background: `linear-gradient(to right, white ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,0.2) ${(muted ? 0 : volume) * 100}%)`,
              }}
            />
          </div>

          {/* Time */}
          {duration > 0 && (
            <span className="text-white/80 text-sm font-mono">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          )}

          <div className="flex-1" />

          {/* Subtitles toggle */}
          {subtitles && subtitles.length > 0 && (
            <button
              onClick={() => {
                const next = !subtitlesEnabled;
                setSubtitlesEnabled(next);
                localStorage.setItem('subtitles-enabled', String(next));
              }}
              className={`p-2 rounded-lg transition-colors ${
                subtitlesEnabled ? 'bg-indigo-500/30 text-indigo-400' : 'hover:bg-white/10 text-white'
              }`}
              aria-label="Toggle subtitles"
              type="button"
            >
              <Subtitles className="w-5 h-5" />
            </button>
          )}

          {/* Settings (playback speed & quality) */}
          <div className="relative">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`p-2 rounded-lg transition-colors ${
                showSettings ? 'bg-white/10 text-white' : 'hover:bg-white/10 text-white'
              }`}
              aria-label="Settings"
              type="button"
            >
              <Settings className="w-5 h-5" />
            </button>

            {showSettings && (
              <div className="absolute bottom-full right-0 mb-2 bg-[var(--cosmic-bg-card)]/95 border border-white/10 rounded-lg min-w-[200px] shadow-xl overflow-hidden">
                {/* Speed slider — pointer-event based, not a range input: iOS Safari
                    ignores taps on a range track and the tiny thumb is hard to drag. */}
                <div className="p-3 border-b border-white/10">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-slate-400">{t('speed')}</span>
                    <span className="text-xs font-medium text-white">
                      {playbackRate === 1 ? t('normal') : `${playbackRate}x`}
                    </span>
                  </div>
                  <SpeedSlider
                    rates={PLAYBACK_RATES}
                    value={playbackRate}
                    onChange={setPlaybackRate}
                    label={t('speed')}
                  />
                </div>

                {/* Quality options */}
                {qualityLevels.length > 0 && (
                  <div className="p-3 pt-2">
                    <span className="text-xs text-slate-400 mb-2 block">{t('quality')}</span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        onClick={() => handleQualityChange(-1)}
                        className={`flex-1 min-w-[60px] px-2 py-1.5 text-xs rounded transition-colors ${
                          isAutoQuality
                            ? 'bg-indigo-500 text-white'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                        type="button"
                      >
                        {t('auto')}
                        {isAutoQuality && currentQuality >= 0 && (
                          <span className="opacity-70">
                            {` · ${qualityLevels.find((l) => l.index === currentQuality)?.height ?? ''}p`}
                          </span>
                        )}
                      </button>
                      {qualityLevels.map((level) => (
                        <button
                          key={level.index}
                          onClick={() => handleQualityChange(level.index)}
                          className={`flex-1 min-w-[60px] px-2 py-1.5 text-xs rounded transition-colors ${
                            !isAutoQuality && currentQuality === level.index
                              ? 'bg-indigo-500 text-white'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                          type="button"
                        >
                          {level.height}p
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Fullscreen */}
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
            aria-label="Fullscreen"
            type="button"
          >
            <Maximize className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Title overlay */}
      {title && showControls && (
        <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/70 to-transparent">
          <h3 className="text-white font-medium truncate">{title}</h3>
        </div>
      )}

      {/* Source switcher (multi-source only; hidden safety-net sources excluded) */}
      {visibleSourceCount > 1 && (
        <div className={`absolute top-3 right-3 z-30 transition-opacity duration-300 ${
          showControls || !playing || allFailed ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}>
          <button
            onClick={() => setShowSourceMenu(s => !s)}
            className="px-2.5 py-1.5 rounded-md bg-black/60 hover:bg-black/80 text-white text-xs font-medium border border-white/10 backdrop-blur-sm"
            type="button"
          >
            {t('switchSource')}
          </button>
          {showSourceMenu && (
            <div className="absolute top-full right-0 mt-1.5 min-w-[180px] bg-[var(--cosmic-bg-card)]/95 border border-white/10 rounded-lg shadow-xl overflow-hidden">
              {effectiveSources.map((s, i) => s.hidden ? null : (
                <button
                  key={s.id}
                  onClick={() => pickSource(i)}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                    i === activeIdx
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'text-slate-200 hover:bg-white/5'
                  } ${failedIds.has(s.id) ? 'opacity-50' : ''}`}
                  type="button"
                >
                  <div className="font-medium">{s.label || sourceKindLabel(s.kind)}</div>
                  {!s.label && (
                    <div className="text-[10px] text-slate-400 truncate">{s.url}</div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Browser can't play any provided source (e.g. HLS-only + no MSE). Shown
          instead of the browser's raw "no supported source" error. */}
      {noPlayableSource && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85">
          <div className="text-center px-6 max-w-sm">
            <p className="text-white text-base font-medium mb-1">{t('browserUnsupportedTitle')}</p>
            <p className="text-slate-400 text-sm">{t('browserUnsupportedHint')}</p>
          </div>
        </div>
      )}

      {/* All sources failed overlay */}
      {allFailed && !noPlayableSource && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85">
          <div className="text-center px-6 max-w-sm">
            <p className="text-white text-base font-medium mb-1">{t('allFailed')}</p>
            {/* Per-source retry — lets the user force the source that works for their
                location even after auto-fallback exhausted every source. */}
            {visibleSourceCount > 1 && (
              <>
                <p className="text-slate-400 text-xs mb-3">{t('chooseSource')}</p>
                <div className="flex flex-col gap-2 mb-3">
                  {effectiveSources.map((s, i) => s.hidden ? null : (
                    <button
                      key={s.id}
                      onClick={() => retrySource(i)}
                      className="px-4 py-2 rounded-md bg-white/10 hover:bg-white/20 text-white text-sm font-medium"
                      type="button"
                    >
                      {s.label || sourceKindLabel(s.kind)}
                    </button>
                  ))}
                </div>
              </>
            )}
            <button
              onClick={retryAll}
              className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
              type="button"
            >
              {t('retry')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
