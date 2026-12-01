import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";

const endpoint = "/api/superagent-chat";
type Options = NonNullable<
  ConstructorParameters<typeof DefaultChatTransport<UIMessage>>[0]
>;

export function superagentTransport(
  prepareSendMessagesRequest: Options["prepareSendMessagesRequest"],
  threadId: () => string | null | undefined,
  seen: () => string | undefined,
  onAccepted?: () => void,
) {
  let latestJobId: string | null = null;
  const headers = async () => {
    const { data } = await supabase.auth.getSession();
    return { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
  };

  const transport = new DefaultChatTransport<UIMessage>({
    api: `${endpoint}?background=1`,
    prepareSendMessagesRequest,
    prepareReconnectToStreamRequest: async () => {
      const params = new URLSearchParams({ threadId: threadId() ?? "" });
      const seenId = seen();
      if (seenId) params.set("seen", seenId);
      return { api: `${endpoint}?${params}`, headers: await headers() };
    },
    fetch: async (input, init) => {
      const requestHeaders = new Headers(init?.headers);
      requestHeaders.set("Authorization", (await headers()).Authorization);
      const response = await fetch(input, { ...init, headers: requestHeaders });
      latestJobId = response.headers.get("x-agent-job-id");
      if (latestJobId && init?.method === "POST") onAccepted?.();
      return response;
    },
  });

  return {
    transport,
    async stop() {
      if (!latestJobId) return false;
      const response = await fetch(
        `${endpoint}?jobId=${encodeURIComponent(latestJobId)}`,
        {
          method: "PATCH",
          headers: await headers(),
        },
      );
      return response.ok;
    },
  };
}
