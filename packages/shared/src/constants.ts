/**
 * The academy's official name. Uzbek in every interface language. The web shows it from
 * `common.appName` in messages/*.json (a spec keeps them equal).
 */
export const PLATFORM_NAME = "SINO TA'LIM VA TIBBIYOT AKADEMIYASI";

/** Hard business rule: a test (of a lesson or of a module; tests are optional) is exactly 4 practices. */
export const PRACTICES_PER_LESSON = 4;
/** Hard business rule: every practice has exactly 6 questions. */
export const QUESTIONS_PER_PRACTICE = 6;
/** 4 × 6 = 24 questions per test. */
export const QUESTIONS_PER_TEST = PRACTICES_PER_LESSON * QUESTIONS_PER_PRACTICE;

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const REFRESH_COOKIE_NAME = 'od_refresh';

export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 5 * 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Public certificate verification path on the web app. */
export const certificateVerifyPath = (certificateId: string) => `/verify/${certificateId}`;
