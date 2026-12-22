/**
 * The academy's official name. Uzbek in every interface language. The web shows it from
 * `common.appName` in messages/*.json (a spec keeps them equal).
 */
export const PLATFORM_NAME = "SINO TA'LIM VA TIBBIYOT AKADEMIYASI";

/** Admins decide the size of a test; this only keeps one page and one submission reasonable. */
export const MAX_QUESTIONS_PER_PRACTICE = 200;
/**
 * Most questions a module test may draw at random from its lesson tests. Own plus drawn questions
 * never go above MAX_QUESTIONS_PER_PRACTICE (the draw is cut down to fit).
 */
export const MAX_RANDOM_QUESTIONS = MAX_QUESTIONS_PER_PRACTICE;
/** Pass score a new test starts with; the admin can change it. */
export const DEFAULT_PASS_SCORE = 70;
/** Failed tries before the student has to watch the lesson (or the whole module) again. */
export const MAX_TEST_TRIES = 3;

/** Share of a lesson's length a student has to spend on it before it counts as watched. */
export const MIN_WATCH_RATIO = 0.75;
/** Fastest speed of the video player. A video at this speed counts this much faster as watched. */
export const MAX_PLAYBACK_SPEED = 2;
/** Most seconds one watch report may add. */
export const MAX_WATCH_REPORT_SECONDS = 300;

/** Minimum watch time in seconds, rounded up to whole minutes: 30 min → 23 min. 0 = no minimum. */
export function requiredWatchSeconds(durationMinutes: number | null | undefined): number {
  return durationMinutes ? Math.ceil(durationMinutes * MIN_WATCH_RATIO) * 60 : 0;
}

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const REFRESH_COOKIE_NAME = 'od_refresh';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Public certificate verification path on the web app. */
export const certificateVerifyPath = (certificateId: string) => `/verify/${certificateId}`;
