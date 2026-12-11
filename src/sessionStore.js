import crypto from "node:crypto";

const SESSION_COOKIE_NAME = "sid";

/**
 * Simple in-memory session store matching Java HttpSession semantics.
 */
export function createSessionStore() {
  const sessions = new Map();

  function parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader) return cookies;
    for (const part of cookieHeader.split(";")) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = decodeURIComponent(val);
    }
    return cookies;
  }

  function createSession(data) {
    const sid = crypto.randomUUID();
    sessions.set(sid, { ...data });
    return sid;
  }

  function getSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE_NAME];
    if (!sid) return null;
    return sessions.get(sid) || null;
  }

  function destroySession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE_NAME];
    if (sid) {
      sessions.delete(sid);
    }
  }

  function setSessionCookie(res, sid) {
    res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=Lax`
    );
  }

  function clearSessionCookie(res) {
    res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`
    );
  }

  return {
    createSession,
    getSession,
    destroySession,
    setSessionCookie,
    clearSessionCookie,
  };
}
