import { createHmac, timingSafeEqual } from "node:crypto";

export type DomainBinding = {
  projectId: string;
  userId: string;
  domain: string;
  cfId: string;
};

/** A provider ID from a project config is never sufficient authority. */
export function signDomainBinding(
  secret: string,
  binding: DomainBinding,
): string {
  if (!secret) throw new Error("Domain binding key not configured.");
  return createHmac("sha256", secret)
    .update(
      JSON.stringify([
        "bw-domain-v1",
        binding.projectId,
        binding.userId,
        binding.domain,
        binding.cfId,
      ]),
    )
    .digest("hex");
}

export function verifyDomainBinding(
  secret: string,
  binding: DomainBinding,
  signature: string | null,
): boolean {
  if (!secret || !signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = signDomainBinding(secret, binding);
  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(signature, "hex"),
  );
}
