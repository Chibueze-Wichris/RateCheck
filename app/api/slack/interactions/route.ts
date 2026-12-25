import { NextResponse, after } from "next/server";
import { getServices, isMock } from "@/lib/config";
import { approveDispute, ApprovalError } from "@/lib/approval";
import { verifySlackSignature } from "@/lib/slack/signature";
import { updateVerdictMessage } from "@/lib/live/slack";

export const dynamic = "force-dynamic";

/**
 * Slack Interactivity endpoint (live mode) — the "Approve & send dispute"
 * button on the verdict card. Verifies the signature, sends the approved
 * Gmail reply, then refreshes the card to "✅ Sent".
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
  if (!recordId) return NextResponse.json({ error: "no action" }, { status: 400 });

  try {
    // No web session exists on a Slack button click; the verified Slack
    // signature above is the trust boundary here, so this stays unscoped
    // (the in-app #ratecheck Approve button goes through the scoped
    // /api/slack/approve endpoint instead).
    const rec = await approveDispute(getServices(), recordId);

    // Refresh the card in the channel: button → "✅ Sent". Deferred with
    // after(): the dispute is already sent and recorded above, so a slow
    // or failing card update must never turn this approval into an error
    // response (Slack shows that as a failed button click) — and replying
    // promptly keeps the click inside Slack's 3-second ack window.
    const channel = payload?.channel?.id;
    const ts = payload?.message?.ts;
    if (channel && ts && process.env.SLACK_BOT_TOKEN) {
      after(async () => {
        try {
          await updateVerdictMessage(rec, channel, ts);
        } catch (e) {
          console.error("slack card update failed (approval already sent):", e);
        }
      });
    }
    return new Response("", { status: 200 });
  } catch (e) {
    if (e instanceof ApprovalError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("slack interaction failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "interaction failed" }, { status: 500 });
  }
}
