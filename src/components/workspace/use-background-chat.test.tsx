import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useBackgroundChat } from "./use-background-chat";
const { http, order } = vi.hoisted(() => ({ http: vi.fn(), order: vi.fn() }));
vi.mock("@/lib/auth-fetch", () => ({ authFetch: http, rememberToken: vi.fn() }));
vi.mock("@/lib/watcher.functions", () => ({ reportWatcherError: vi.fn(async () => {}) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: "fixture" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      in() {
        return this;
      },
      order,
    }),
  },
}));
afterEach(() => {
  vi.clearAllMocks();
});
it("waits for a new persisted reply before dispatching exactly one follow-up", async () => {
  const old = [
    { id: "a", role: "assistant", content: "First answer" },
    { id: "u", role: "user", content: "Start" },
  ];
  const next = { id: "u2", role: "user", content: "Change it" };
  order
    .mockResolvedValueOnce({ data: old })
    .mockResolvedValueOnce({ data: [next, ...old] })
    .mockResolvedValue({
      data: [{ id: "a2", role: "assistant", content: "Edited" }, next, ...old],
    });
  const sent: string[][] = [];
  let complete = false;
  http.mockImplementation(async (url: string, opts: RequestInit) => {
    if (opts.method === "POST") {
      sent.push(
        JSON.parse(String(opts.body)).messages.map(
          (m: { parts: { text: string }[] }) => m.parts[0].text,
        ),
      );
      return new Response("data: " + JSON.stringify({ runId: "r" + sent.length }) + "\n");
    }
    if (url.includes("projectId")) return Response.json({ runs: [] });
    return Response.json({
      run: { status: complete && sent.length === 1 ? "completed" : "running", timeline: [] },
    });
  });
  const { result, unmount } = renderHook(() =>
    useBackgroundChat({ projectId: "test", getBody: (messages) => ({ messages }) }),
  );
  await waitFor(() => expect(result.current.historyLoaded).toBe(true));
  await act(() => result.current.sendMessage({ text: "Change it" }));
  await act(() => result.current.sendMessage({ text: "Make it red" }));
  expect(result.current.queuedPrompt).toBe("Make it red");
  complete = true;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(sent).toHaveLength(1);
  // Wait for both the dispatch and its React state update to commit.
  await waitFor(
    () => {
      expect(sent).toHaveLength(2);
      expect(result.current.queuedPrompt).toBeNull();
    },
    { timeout: 3900 },
  );
  expect(sent[1]).toEqual(["Start", "First answer", "Change it", "Edited", "Make it red"]);
  unmount();
});

it.each(["empty", "existing", "offline"])(
  "checks for %s game state before allowing a fresh brief",
  async (expected) => {
    order.mockResolvedValue({ data: [] });
    http.mockImplementation(async () =>
      expected === "offline"
        ? new Response("", { status: 503 })
        : Response.json({
            runs: expected === "empty" ? [] : [{ status: "completed", id: "saved" }],
          }),
    );
    const { result, unmount } = renderHook(() =>
      useBackgroundChat({ projectId: "game", getBody: (messages) => ({ messages, isGame: true }) }),
    );
    expect(result.current.recovery).toBe("checking");
    await waitFor(() => expect(result.current.recovery).toBe(expected));
    expect(http).toHaveBeenCalledTimes(1);
    unmount();
  },
);
