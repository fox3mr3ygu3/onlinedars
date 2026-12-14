/** Speed and quality of the video player, and how they are remembered. */

/** The fastest is `MAX_PLAYBACK_SPEED`: the server credits watch time up to it. */
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface VideoSource {
  src: string;
  /** 720 = "720p"; null when unknown. */
  quality: number | null;
}

export interface VideoPrefs {
  speed: number;
  /** The quality the viewer chose last; null = let the player decide. */
  quality: number | null;
}

const KEY = 'od_video';

export function readPrefs(): VideoPrefs {
  const fallback: VideoPrefs = { speed: 1, quality: null };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VideoPrefs>;
    return {
      speed: (SPEEDS as readonly unknown[]).includes(raw.speed) ? raw.speed! : 1,
      quality: typeof raw.quality === 'number' ? raw.quality : null,
    };
  } catch {
    return fallback; // storage blocked, or something else wrote to the key
  }
}

export function savePrefs(change: Partial<VideoPrefs>): VideoPrefs {
  const next = { ...readPrefs(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
  return next;
}

/** Without a choice: 480p on a phone or with data saving on, else 720p. */
function defaultQuality(): number {
  if (typeof window === 'undefined') return 720;
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return connection?.saveData || window.innerWidth < 768 ? 480 : 720;
}

/** The best source not above the wanted quality, else the lowest one. */
export function pickQuality(
  sources: VideoSource[],
  wanted: number | null,
): VideoSource | undefined {
  const limit = wanted ?? defaultQuality();
  const sorted = [...sources].sort((a, b) => (b.quality ?? 0) - (a.quality ?? 0));
  return sorted.find((s) => (s.quality ?? 0) <= limit) ?? sorted.at(-1);
}

/** 754 → "12:34", 3754 → "1:02:34". */
export function formatTime(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
