'use client';

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Settings,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  formatTime,
  pickQuality,
  readPrefs,
  savePrefs,
  SPEEDS,
  type VideoSource,
} from './video-prefs';

/** The controls hide this long after the last move while the video plays. */
const HIDE_AFTER_MS = 3000;
const SEEK_SECONDS = 5;

interface Resume {
  time: number;
  play: boolean;
}

/** Safari on iPhone can only show the bare <video> full screen, with its own controls. */
type IosVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/**
 * Video player with a speed and a quality menu. Both choices are remembered in the browser and
 * used for the next video. Changing the quality continues from the same second.
 *
 * `onError` gets the second to continue from; the caller may then change `sources` or `startAt`.
 */
export function VideoPlayer({
  sources,
  title,
  preparing = false,
  startAt = 0,
  onError,
  testId,
}: {
  /** Best first. One source without a quality name hides the quality menu. */
  sources: VideoSource[];
  title?: string | null;
  /** More qualities are being made. */
  preparing?: boolean;
  startAt?: number;
  onError?: (at: number, source: VideoSource) => void;
  testId?: string;
}) {
  const t = useTranslations('lesson.player');
  const tl = useTranslations('lesson');
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  // Read after mounting: the server, which renders the course intro video, can't know it.
  const [speed, setSpeed] = useState(1);
  useEffect(() => setSpeed(readPrefs().speed), []);
  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed]);
  // Picked once, then only by the viewer: a quality that gets ready later must not interrupt.
  const [picked, setPicked] = useState(() => pickQuality(sources, readPrefs().quality)?.src);
  const current = sources.find((s) => s.src === picked) ?? sources[0]!;
  const resume = useRef<Resume>({ time: startAt, play: false });

  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(startAt);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [active, setActive] = useState(true);
  const [menu, setMenu] = useState<'main' | 'speed' | 'quality' | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wake = () => {
    setActive(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setActive(false), HIDE_AFTER_MS);
  };
  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('[data-player-menu]')) setMenu(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play()?.catch(() => undefined);
    else v.pause();
  };
  const seek = (to: number) => {
    const v = video.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) ? v.duration : to;
    v.currentTime = Math.min(Math.max(to, 0), max);
    setTime(v.currentTime);
  };
  const changeVolume = (to: number) => {
    const v = video.current;
    if (!v) return;
    v.volume = to;
    v.muted = to === 0;
  };
  const toggleMute = () => {
    const v = video.current;
    if (v) v.muted = !v.muted;
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (box.current?.requestFullscreen) {
      return void box.current.requestFullscreen().catch(() => undefined);
    }
    (video.current as IosVideo | null)?.webkitEnterFullscreen?.();
  };
  const chooseSpeed = (next: number) => {
    setSpeed(next);
    savePrefs({ speed: next });
    setMenu(null);
  };
  const chooseQuality = (source: VideoSource) => {
    setMenu(null);
    savePrefs({ quality: source.quality });
    if (source.src === current.src) return;
    const v = video.current;
    resume.current = { time: v?.currentTime ?? 0, play: !!v && !v.paused };
    setPicked(source.src);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && menu) {
      e.stopPropagation();
      return setMenu(null);
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    // Buttons and sliders use Space, Enter and the arrows themselves.
    const isControl = target.closest('button, input') !== null;
    const actions: Record<string, () => void> = {
      k: toggle,
      m: toggleMute,
      f: toggleFullscreen,
      ...(!isControl && {
        ' ': toggle,
        ArrowLeft: () => seek((video.current?.currentTime ?? 0) - SEEK_SECONDS),
        ArrowRight: () => seek((video.current?.currentTime ?? 0) + SEEK_SECONDS),
      }),
    };
    const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();
    wake();
    action();
  };

  const showControls = !playing || active || menu !== null;
  const hasQualities = current.quality !== null;
  const qualityName = (s: VideoSource) => (s.quality ? `${s.quality}p` : t('original'));
  const speedName = (s: number) => (s === 1 ? t('normal') : `${s}×`);

  return (
    <div
      ref={box}
      role="region"
      aria-label={title || tl('videoTitle')}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerMove={wake}
      onFocus={wake}
      className={cn(
        'focus-visible:ring-ring group relative size-full select-none overflow-hidden bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-inset',
        !showControls && 'cursor-none',
      )}
    >
      <video
        ref={video}
        src={current.src}
        title={title ?? undefined}
        preload="metadata"
        playsInline
        controlsList="nodownload"
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // On a phone the first tap only brings the controls back.
          const isTouch = (e.nativeEvent as unknown as PointerEvent).pointerType === 'touch';
          if (menu) setMenu(null);
          else if (isTouch && !showControls) wake();
          else toggle();
        }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          // A new file starts at normal speed and at 0:00.
          v.playbackRate = speed;
          setDuration(v.duration);
          const { time: at, play } = resume.current;
          if (at > 0) v.currentTime = at;
          if (play) void v.play()?.catch(() => undefined);
          resume.current = { time: 0, play: false };
        }}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onProgress={(e) => {
          const { buffered: b } = e.currentTarget;
          setBuffered(b.length ? b.end(b.length - 1) : 0);
        }}
        onVolumeChange={(e) => {
          setMuted(e.currentTarget.muted);
          setVolume(e.currentTarget.volume);
        }}
        onPlay={() => {
          setPlaying(true);
          wake();
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onError={(e) => onError?.(resume.current.time || e.currentTarget.currentTime, current)}
        className="size-full"
        data-testid={testId}
      >
        {tl('videoUnsupported')}
      </video>

      {waiting && playing ? (
        <Loader2
          className="pointer-events-none absolute inset-0 m-auto size-10 animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : null}
      {!playing ? (
        <span
          className="bg-primary/90 pointer-events-none absolute inset-0 m-auto flex size-14 items-center justify-center rounded-full shadow-lg"
          aria-hidden
        >
          <Play className="ml-0.5 size-7 fill-current" />
        </span>
      ) : null}

      {menu ? (
        <div
          data-player-menu
          role="menu"
          aria-label={t('settings')}
          className={cn(
            'absolute bottom-14 right-2 z-10 max-h-[calc(100%-4rem)] w-56 overflow-y-auto rounded-xl bg-black/90 p-1 text-sm shadow-lg',
            // A phone's player is too low for a list: the choices take its whole width instead.
            menu !== 'main' &&
              'max-sm:bottom-2 max-sm:left-2 max-sm:max-h-[calc(100%-1rem)] max-sm:w-auto',
          )}
        >
          {menu === 'main' ? (
            <>
              <MenuItem
                icon={<Gauge className="size-4" aria-hidden />}
                value={speedName(speed)}
                onClick={() => setMenu('speed')}
              >
                {t('speed')}
              </MenuItem>
              {hasQualities ? (
                <MenuItem
                  icon={<SlidersHorizontal className="size-4" aria-hidden />}
                  value={qualityName(current)}
                  onClick={() => setMenu('quality')}
                >
                  {t('quality')}
                </MenuItem>
              ) : null}
              {preparing ? (
                <p className="px-3 py-2 text-xs text-white/70">{t('preparing')}</p>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => setMenu('main')}
                className="mb-1 flex h-10 w-full items-center gap-2 border-b border-white/20 px-2 font-semibold max-sm:h-8"
              >
                <ChevronLeft className="size-4" aria-hidden />
                {menu === 'speed' ? t('speed') : t('quality')}
              </button>
              <div role="group" className="max-sm:grid max-sm:grid-cols-3">
                {menu === 'speed'
                  ? SPEEDS.map((s) => (
                      <Choice key={s} checked={s === speed} onClick={() => chooseSpeed(s)}>
                        {speedName(s)}
                      </Choice>
                    ))
                  : sources.map((s) => (
                      <Choice
                        key={s.src}
                        checked={s.src === current.src}
                        onClick={() => chooseQuality(s)}
                      >
                        {qualityName(s)}
                      </Choice>
                    ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      <div
        className={cn(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pt-8 transition-opacity motion-reduce:transition-none',
          // Still reachable with the keyboard: focus shows the controls again.
          !showControls && 'pointer-events-none opacity-0',
        )}
      >
        <input
          type="range"
          min={0}
          max={duration || 0}
          step="any"
          value={Math.min(time, duration || 0)}
          disabled={!duration}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label={t('seek')}
          aria-valuetext={`${formatTime(time)} / ${formatTime(duration)}`}
          className="block h-1.5 w-full cursor-pointer appearance-none rounded-full accent-white [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
          style={{ background: trackGradient(time, buffered, duration) }}
        />
        <div className="flex items-center">
          <ControlButton label={playing ? t('pause') : t('play')} onClick={toggle}>
            {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
          </ControlButton>
          <ControlButton label={muted ? t('unmute') : t('mute')} onClick={toggleMute}>
            {muted ? <VolumeX /> : <Volume2 />}
          </ControlButton>
          {/* Phones have volume keys, and iOS ignores the page's volume anyway. */}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => changeVolume(Number(e.target.value))}
            aria-label={t('volume')}
            className="mr-2 hidden h-1 w-20 cursor-pointer accent-white sm:block"
          />
          <span
            className="whitespace-nowrap text-xs tabular-nums sm:text-sm"
            data-testid="video-time"
          >
            {formatTime(time)} / {formatTime(duration)}
          </span>
          <span className="ml-auto flex items-center">
            {speed !== 1 ? (
              <span className="px-1 text-xs font-semibold tabular-nums">{`${speed}×`}</span>
            ) : null}
            {hasQualities ? (
              <span className="px-1 text-xs font-semibold tabular-nums" data-testid="video-quality">
                {qualityName(current)}
              </span>
            ) : null}
            <span data-player-menu>
              <ControlButton
                label={t('settings')}
                expanded={menu !== null}
                onClick={() => setMenu((m) => (m ? null : 'main'))}
              >
                <Settings />
              </ControlButton>
            </span>
            <ControlButton
              label={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? <Minimize /> : <Maximize />}
            </ControlButton>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Played part white, loaded part half white. */
function trackGradient(time: number, buffered: number, duration: number): string {
  const percent = (n: number) => (duration ? Math.min(100, (n / duration) * 100) : 0);
  const played = percent(time);
  const loaded = Math.max(played, percent(buffered));
  return (
    `linear-gradient(to right, #fff ${played}%, rgb(255 255 255 / 0.5) ${played}% ${loaded}%, ` +
    `rgb(255 255 255 / 0.25) ${loaded}%)`
  );
}

function ControlButton({
  label,
  onClick,
  expanded,
  children,
}: {
  label: string;
  onClick: () => void;
  /** For a button that opens a menu. */
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-haspopup={expanded === undefined ? undefined : 'menu'}
      aria-expanded={expanded}
      className="flex size-10 items-center justify-center rounded-lg outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white [&_svg]:size-5"
    >
      {children}
    </button>
  );
}

function MenuItem({
  icon,
  value,
  onClick,
  children,
}: {
  icon: ReactNode;
  value: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex h-10 w-full items-center gap-2 rounded-lg px-3 hover:bg-white/15"
    >
      {icon}
      {children}
      <span className="ml-auto flex items-center gap-1 text-white/70">
        {value}
        <ChevronRight className="size-4" aria-hidden />
      </span>
    </button>
  );
}

function Choice({
  checked,
  onClick,
  children,
}: {
  checked: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        'flex h-10 w-full items-center gap-2 rounded-lg px-3 tabular-nums hover:bg-white/15 max-sm:h-9 max-sm:justify-center max-sm:px-1',
        checked && 'max-sm:bg-white/25 max-sm:font-semibold',
      )}
    >
      <Check className={cn('size-4 max-sm:hidden', !checked && 'invisible')} aria-hidden />
      {children}
    </button>
  );
}
