/** Keep OAuth recovery on the runtime-selected Supabase project. */
export async function completeRuntimeOAuthSession<T>(
  configReady: Promise<void>,
  setSession: () => Promise<T>,
): Promise<T> {
  await configReady;
  return setSession();
}

type BridgeResult = { configured: boolean; url?: string };

/** Prefer the existing bridge, but do not strand users if it cannot start. */
export async function startGoogleOAuth({
  beginBridge,
  redirect,
  startOwnedOAuth,
}: {
  beginBridge: () => Promise<BridgeResult>;
  redirect: (url: string) => void;
  startOwnedOAuth: () => Promise<boolean>;
}): Promise<boolean> {
  try {
    const bridge = await beginBridge();
    if (bridge.configured && bridge.url) {
      redirect(bridge.url);
      return true;
    }
  } catch {
    // The owned Supabase provider is the recovery route.
  }
  try {
    return await startOwnedOAuth();
  } catch {
    return false;
  }
}
