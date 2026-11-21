// A namespaced UUIDv8. The agent_runs primary key serializes concurrent
// deliveries of the same Studio turn without another ledger or migration.
export async function studioRunId(userId: string, projectId: string, turnId: string) {
  const payload = new TextEncoder().encode(
    JSON.stringify(["black-whole/studio-turn/v1", userId, projectId, turnId]),
  );
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", payload)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
