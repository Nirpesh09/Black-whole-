import { DefaultChatTransport, type UIMessage } from "ai";
import { authFetch } from "./auth-fetch";

const endpoint = "/api/superagent-chat";
type Options = NonNullable<ConstructorParameters<typeof DefaultChatTransport<UIMessage>>[0]>;

export function superagentTransport(
  prepareSendMessagesRequest: Options["prepareSendMessagesRequest"],
  threadId: () => string | null | undefined,
  seen: () => string | undefined,
  onAccepted?: () => void,
) {
  let latestJobId: string | null = null;
  const transport = new DefaultChatTransport<UIMessage>({
    api: `${endpoint}?background=1`,
    prepareSendMessagesRequest,
    prepareReconnectToStreamRequest: async () => {
      const params = new URLSearchParams({ threadId: threadId() ?? "" });
      const seenId = seen();
      if (seenId) params.set("seen", seenId);
      return { api: `${endpoint}?${params}` };
    },
    fetch: async (input, init) => {
      const response = await authFetch(input, init);
      latestJobId = response.headers.get("x-agent-job-id");
      if (latestJobId && init?.method === "POST") onAccepted?.();
      return response;
    },
  });

  return {
    transport,
    async stop() {
      if (!latestJobId) return false;
      const response = await authFetch(`${endpoint}?jobId=${encodeURIComponent(latestJobId)}`, {
        method: "PATCH",
      });
      return response.ok;
    },
  };
}
