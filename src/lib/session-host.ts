import { APP_HOST } from "./app-host";

const hosts = new Set(["blackwhole.online", "www.blackwhole.online", APP_HOST]);
const cookie = "bw_session_host";

/** This is a routing hint only. Never share an account id or credential between hosts. */
export function readSessionHost(): string | null {
  try {
    if (!hosts.has(location.hostname)) return null;
    const host = document.cookie
      .split(/;\s*/)
      .find((c) => c.startsWith(cookie + "="))
      ?.split("=")[1];
    return host && hosts.has(host) ? host : null;
  } catch {
    return null;
  }
}

export function rememberSessionHost(signedIn: boolean) {
  try {
    const host = location.hostname;
    if (!hosts.has(host) || (!signedIn && readSessionHost() !== host)) return;
    document.cookie = `${cookie}=${signedIn ? host : ""}; Domain=blackwhole.online; Path=/; Max-Age=${signedIn ? 2592000 : 0}; SameSite=Lax; Secure`;
  } catch {
    // Sessions still work on their original host if cookies are unavailable.
  }
}

// Runs in the existing head script, before SSR marketing content can paint.
// Only the active SDK client can decide whether the visitor is signed in.
export const sessionPaintScript = `try{
  if(location.pathname==='/'||location.pathname==='/auth'){
    var resume=location.hostname==='${APP_HOST}'||/(^|; *)${cookie}=/.test(document.cookie);
    try{resume=resume||Object.keys(localStorage).some(function(k){return /^sb-.*-auth-token$/.test(k)})}catch(e){}
    if(resume){
      document.documentElement.dataset.bwRestoring='1';
      setTimeout(function(){delete document.documentElement.dataset.bwRestoring},10000)
    }
  }
}catch(e){};`;
