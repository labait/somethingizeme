export const GENERATIONS_COOKIE = "elfyourself-generations";
export const DEBUG_COOKIE = "elfyourself-debug";
export const MAX_GENERATIONS_PER_DAY = 3;

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function secondsUntilEndOfUtcDay(now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.floor((end - now.getTime()) / 1000));
}

function readCookie(name) {
  if (typeof document === "undefined") return "";
  const raw = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!raw) return "";
  return decodeURIComponent(raw.slice(name.length + 1));
}

export function isDebugEnabled() {
  return readCookie(DEBUG_COOKIE) === "1";
}

export function enableDebugMode() {
  // 1 year — stays until cleared manually
  document.cookie = `${DEBUG_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function activateDebugFromQuery() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (!params.has("debug")) return isDebugEnabled();
  enableDebugMode();
  return true;
}

export function readGenerationState() {
  const today = todayKey();
  if (isDebugEnabled()) {
    return {
      date: today,
      count: 0,
      remaining: MAX_GENERATIONS_PER_DAY,
      debug: true,
    };
  }

  const value = readCookie(GENERATIONS_COOKIE);
  if (!value) {
    return { date: today, count: 0, remaining: MAX_GENERATIONS_PER_DAY, debug: false };
  }

  const match = /^(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(value);
  if (!match || match[1] !== today) {
    return { date: today, count: 0, remaining: MAX_GENERATIONS_PER_DAY, debug: false };
  }

  const count = Math.min(MAX_GENERATIONS_PER_DAY, Math.max(0, Number(match[2]) || 0));
  return {
    date: today,
    count,
    remaining: Math.max(0, MAX_GENERATIONS_PER_DAY - count),
    debug: false,
  };
}

export function writeGenerationState(count, date = todayKey()) {
  if (isDebugEnabled()) return;
  const safeCount = Math.min(MAX_GENERATIONS_PER_DAY, Math.max(0, Number(count) || 0));
  const value = encodeURIComponent(`${date}:${safeCount}`);
  const maxAge = secondsUntilEndOfUtcDay();
  document.cookie = `${GENERATIONS_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}
