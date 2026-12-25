import { NextResponse, after } from "next/server";
import { getServices, isMock } from "@/lib/config";
import { approveDispute } from "@/lib/approval";
import { verifySlackSignature } from "@/lib/slack/signature";
import { updateVerdictMessage } from "@/lib/live/slack";

export const dynamic = "force-dynamic";

/**
 * Slack Interactivity endpoint (live mode) — the "Approve & send dispute"
 * button on the verdict card.
 *
 * Slack gives interactive endpoints only ~3 seconds to acknowledge a click
 * before it shows the user a warning and drops the request — but approving
 * means a Gmail send plus a database write, which routinely takes longer
 * (cold starts alone can eat the budget). So this handler now: verifies
 * the signature, acknowledges with 200 immediately, and does the approval
 * (then the card refresh to "✅ Sent") in after(). Approval failures are
 * reported back to the clicker as an ephemeral message via response_url
 * instead of an HTTP error Slack renders as a warning sign.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const ok = verifySlackSignature(
    process.env.SLACK_SIGNING_SECRET,
    req.headers.get("x-slack-request-ts"),
    req.headers.get("x-slack-signature"),
    raw
  );
  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 401 });

  const form = new URLSearchParams(raw);
  let payload: any;
  try {
    payload = JSON.parse(form.get("payload") ?? "{}");
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }
  if (isMock()) {
    return NextResponse.json({ error: "mock mode approves via /api/slack/approve" }, { status: 400 });
  }

  const action = payload?.actions?.[0];
  const recordId: string | undefined = action?.value ?? action?.action_id?.split(":")[1];
  if (!recordId) return new Response("", { status: 200 }); // not an approve click; ack and ignore

  const channel: string | undefined = payload?.channel?.id;
  const ts: string | undefined = payload?.message?.ts;
  const responseUrl: string | undefined =
    typeof payload?.response_url === "string" && payload.response_url.startsWith("https://hooks.slack.com/")
      ? payload.response_url
      : undefined;

  after(async () => {
    try {
      // No web session exists on a Slack button click; the verified Slack
      // signature above is the trust boundary here, so this stays unscoped
      // (the in-app #ratecheck Approve button goes through the scoped
      // /api/slack/approve endpoint instead).
      const rec = await approveDispute(getServices(), recordId);

      // Refresh the card in the channel: button → "✅ Sent". Failure here
      // is cosmetic only (the dispute is already sent and recorded).
      if (channel && ts && process.env.SLACK_BOT_TOKEN) {
        try {
          await updateVerdictMessage(rec, channel, ts);
        } catch (e) {
          console.error("slack card update failed (approval already sent):", e);
        }
      }
    } catch (e) {
      console.error("slack interaction approval failed:", e);
      if (responseUrl) {
        const message = e instanceof Error ? e.message : "interaction failed";
        try {
          await fetch(responseUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              response_type: "ephemeral",
              text: `⚠️ RateCheck couldn't send that dispute: ${message}`,
            }),
          });
        } catch (notifyErr) {
          console.error("slack ephemeral error report failed:", notifyErr);
        }
      }
    }
  });

  return new Response("", { status: 200 });
}
