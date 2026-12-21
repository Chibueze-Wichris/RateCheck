import crypto from "node:crypto";

/**
 * Verify a Slack request signature (v0 HMAC-SHA256) for the Events API
 * and Interactivity endpoints. Rejects replays older than 5 minutes.
 */
export function verifySlackSignature(
  signingSecret: string | undefined,
  timestamp: string | null,
  signature: string | null,
  rawBody: string
): boolean {
  if (!signingSecret || !timestamp || !signature) return false;
  const fiveMinAgo = Math.floor(Date.now() / 1000) - 300;
  if (Number(timestamp) < fiveMinAgo || !Number.isFinite(Number(timestamp))) return false;

  const expected = `v0=${crypto.createHmac("sha256", signingSecret).update(`v0:${timestamp}:${rawBody}`).digest("hex")}`;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(signature, "utf8"));
  } catch {
    return false;
  }
}
