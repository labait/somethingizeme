export const GENERATIONS_COOKIE = "elfyourself-generations";
export const DEBUG_COOKIE = "elfyourself-debug";
export const MAX_GENERATIONS_PER_DAY = 3;

export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function parseCookieHeader(cookieHeader = "") {
  const jar = {};
  String(cookieHeader)
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return;
      const key = part.slice(0, eq).trim();
      const value = part.slice(eq + 1).trim();
      jar[key] = decodeURIComponent(value);
    });
  return jar;
}

export function isDebugEnabled(cookieHeader) {
  const jar = parseCookieHeader(cookieHeader);
  return jar[DEBUG_COOKIE] === "1";
}

export function readGenerationState(cookieHeader) {
  const jar = parseCookieHeader(cookieHeader);
  const raw = jar[GENERATIONS_COOKIE] || "";
  const today = todayKey();
  const match = /^(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(raw);

  if (!match || match[1] !== today) {
    return { date: today, count: 0, remaining: MAX_GENERATIONS_PER_DAY };
  }

  const count = Math.min(MAX_GENERATIONS_PER_DAY, Math.max(0, Number(match[2]) || 0));
  return {
    date: today,
    count,
    remaining: Math.max(0, MAX_GENERATIONS_PER_DAY - count),
  };
}

export function buildGenerationCookie(count, date = todayKey()) {
  const safeCount = Math.min(MAX_GENERATIONS_PER_DAY, Math.max(0, Number(count) || 0));
  const value = encodeURIComponent(`${date}:${safeCount}`);
  const maxAge = secondsUntilEndOfUtcDay();
  return `${GENERATIONS_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

function secondsUntilEndOfUtcDay(now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.floor((end - now.getTime()) / 1000));
}

export function consumeGeneration(cookieHeader) {
  const state = readGenerationState(cookieHeader);

  if (isDebugEnabled(cookieHeader)) {
    return {
      allowed: true,
      debug: true,
      state: {
        ...state,
        remaining: MAX_GENERATIONS_PER_DAY,
      },
      setCookie: null,
    };
  }

  if (state.count >= MAX_GENERATIONS_PER_DAY) {
    return {
      allowed: false,
      debug: false,
      state,
      setCookie: buildGenerationCookie(state.count, state.date),
      error: `Hai raggiunto il limite di ${MAX_GENERATIONS_PER_DAY} video al giorno. Torna domani!`,
    };
  }

  const nextCount = state.count + 1;
  const nextState = {
    date: state.date,
    count: nextCount,
    remaining: Math.max(0, MAX_GENERATIONS_PER_DAY - nextCount),
  };

  return {
    allowed: true,
    debug: false,
    state: nextState,
    setCookie: buildGenerationCookie(nextCount, state.date),
  };
}
