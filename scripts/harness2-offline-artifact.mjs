import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";

// Offline only. Call capture after the trusted runner has stopped writing.
// Share the snapshot reader with the fixture server, not its evidence issuer
// with the agent. Receipts are local capabilities, not persistent attestations.
const pathPattern = /^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/;
const maxFiles = 128;
const maxBytes = 2 * 1024 * 1024;
const observations = new Set(["checks", "preview"]);

export function createOfflineArtifactAuthority() {
  const snapshots = new WeakSet();
  const receipts = new WeakMap();

  function capture(entries) {
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > maxFiles) {
      throw new TypeError("Supply a bounded, nonempty fixture manifest");
    }
    const files = new Map();
    let bytes = 0;
    for (const [path, body] of entries) {
      if (typeof path !== "string" || path.length > 240 || path.match(pathPattern)?.[0] !== path) {
        throw new TypeError("Manifest paths must be canonical relative paths");
      }
      if (files.has(path) || !Buffer.isBuffer(body)) {
        throw new TypeError("Manifest files must have unique paths and byte contents");
      }
      bytes += body.length;
      if (bytes > maxBytes) throw new RangeError("Fixture artifact exceeds byte cap");
      files.set(path, Buffer.from(body));
    }
    const manifest = [...files.keys()]
      .sort()
      .map((path) => [path, createHash("sha256").update(files.get(path)).digest("hex")]);
    const revision = createHash("sha256")
      .update(JSON.stringify(["harness2-offline-artifact/v1", manifest]))
      .digest("hex");
    const snapshot = Object.freeze({
      revision,
      read(path) {
        const body = files.get(path);
        return body ? Buffer.from(body) : undefined;
      },
    });
    snapshots.add(snapshot);
    return snapshot;
  }

  function issue(snapshot, kind, passed) {
    if (!snapshots.has(snapshot) || !observations.has(kind) || passed !== true) {
      throw new TypeError("Issue only for successful checks of a captured fixture");
    }
    const receipt = Object.freeze({});
    receipts.set(receipt, { snapshot, kind });
    return receipt;
  }

  function verify(snapshot, checkReceipt, previewReceipt) {
    if (!snapshots.has(snapshot)) return false;
    const checks = receipts.get(checkReceipt);
    const preview = receipts.get(previewReceipt);
    return (
      checks?.kind === "checks" &&
      checks.snapshot === snapshot &&
      preview?.kind === "preview" &&
      preview.snapshot === snapshot
    );
  }

  return Object.freeze({ capture, issue, verify });
}
