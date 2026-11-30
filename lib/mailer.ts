import { PRODUCT, SUPPORT_EMAIL } from "@/lib/config";

/**
 * Thin Resend wrapper. No-op (returns skipped) when RESEND_API_KEY is unset,
 * so the funnel never breaks in environments without email configured.
 */
export const SITE_URL = (process.env.SITE_URL || "https://vireonmax.com").replace(/\/$/, "");
const FROM = process.env.RESEND_FROM || `${PRODUCT} <access@vireonmax.com>`;
const FROM_RECOVERY = process.env.RESEND_FROM_RECOVERY || FROM;

export function emailConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

type SendArgs = {
  to: string;
  subject: string;
  html: string;
  recovery?: boolean;
  unsubscribeUrl?: string;
};

export async function sendEmail(args: SendArgs): Promise<{ id: string | null; error?: string }> {
  const headers: Record<string, string> = {};
  if (args.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${args.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: args.recovery ? FROM_RECOVERY : FROM,
        to: [args.to],
        subject: args.subject,
        html: args.html,
        reply_to: SUPPORT_EMAIL,
        headers,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { id: null, error: json.message || `resend ${res.status}` };
    return { id: json.id || null };
  } catch (e) {
    return { id: null, error: e instanceof Error ? e.message : String(e) };
  }
}

function firstName(name?: string | null): string {
  const n = (name || "").trim().split(/\s+/)[0];
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

function layout(inner: string, unsubscribeUrl?: string): string {
  const unsub = unsubscribeUrl
    ? `<br><a href="${unsubscribeUrl}" style="color:#9aa3a0;text-decoration:underline">Unsubscribe</a>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1a1a1a">
<div style="max-width:480px;margin:0 auto;padding:28px 18px">
  <p style="text-align:center;margin:0 0 18px;font-size:19px;font-weight:700;letter-spacing:-0.02em;color:#2a9d6f">${PRODUCT}</p>
  <div style="background:#ffffff;border:1px solid #e6ebe8;border-radius:16px;padding:26px">${inner}</div>
  <p style="text-align:center;color:#9aa3a0;font-size:12px;line-height:1.6;margin:18px 0 0">
    Questions? Just reply or write to <a href="mailto:${SUPPORT_EMAIL}" style="color:#2a9d6f;text-decoration:none">${SUPPORT_EMAIL}</a>${unsub}
  </p>
</div></body></html>`;
}

function button(href: string, label: string): string {
  return `<a href="${href}" style="display:block;background:#2a9d6f;color:#ffffff;text-align:center;font-weight:700;font-size:16px;text-decoration:none;padding:15px;border-radius:12px;margin:22px 0 6px">${label}</a>`;
}

const p = (text: string) => `<p style="font-size:15px;line-height:1.65;color:#444;margin:0 0 12px">${text}</p>`;

/** Member area entry: the email rides in `?email=` once, then persists. */
export function accessUrl(email: string): string {
  return `${SITE_URL}/start?email=${encodeURIComponent(email)}`;
}

export function accessEmail(email: string, name?: string | null) {
  const link = accessUrl(email);
  const hi = firstName(name);
  return {
    subject: `Your ${PRODUCT} access is ready`,
    html: layout(`
      <h1 style="font-size:22px;line-height:1.3;margin:0 0 14px">${hi ? `Welcome, ${escapeHtml(hi)}!` : "Welcome!"}</h1>
      ${p(`Your purchase is confirmed and your personalized ${PRODUCT} is unlocked.`)}
      ${p("Tap the button to open your protocol. It works on any device and signs you in with this email — no password needed.")}
      ${button(link, "Open my protocol →")}
      <p style="font-size:13px;line-height:1.6;color:#888;margin:14px 0 0">Your login email: <b>${escapeHtml(email)}</b><br>
      Tip: add us to your contacts so updates don't land in spam.</p>
    `),
  };
}

type RecoveryCopy = { subject: string; heading: string; body: string[]; cta: string };

/** Sequences sent by the email worker. Index = step. */
const RECOVERY_COPY: Record<string, RecoveryCopy[]> = {
  // Gave name + email in the quiz, never clicked a checkout.
  quiz_abandon: [
    {
      subject: "{name}, your protocol is ready",
      heading: "You stopped one step away",
      body: [
        "You completed the assessment and Dr Thompson's team calibrated your dose to your profile.",
        "Your personalized protocol is saved and ready to open — it takes less than a minute.",
      ],
      cta: "See my protocol →",
    },
    {
      subject: "Your assessment results are still saved",
      heading: "Your results are waiting",
      body: [
        "Most men who finish the assessment start the protocol the same day — the sooner you begin, the sooner you notice the difference.",
        "Your calibrated dose is still saved. Pick up exactly where you left off.",
      ],
      cta: "Continue where I stopped →",
    },
    {
      subject: "Last reminder: your saved protocol",
      heading: "We'll clear your results soon",
      body: [
        "To keep things private, assessments that aren't used are cleared after a few days.",
        "This is the last reminder. If you still want your personalized protocol, open it now.",
      ],
      cta: "Open my protocol →",
    },
  ],
  // Reached the checkout (click or processor precheckout) without paying.
  checkout_abandon: [
    {
      subject: "You left your order unfinished",
      heading: "Your order is still open",
      body: [
        `Your ${PRODUCT} is reserved, but the payment wasn't completed.`,
        "Finish now to get instant access to your protocol and every bonus.",
      ],
      cta: "Complete my order →",
    },
    {
      subject: "Any questions about your order?",
      heading: "Quick answers before you decide",
      body: [
        "<b>One-time payment</b> — no subscription, no hidden charges.",
        "<b>Instant access</b> on any device, sent to your email right after checkout.",
        "<b>30-day guarantee</b> — if it isn't right for you, you get your money back.",
      ],
      cta: "Finish my order →",
    },
    {
      subject: "Final reminder about your order",
      heading: "Your reservation expires soon",
      body: [
        "We held your order so you wouldn't have to start the assessment again.",
        "This is the last reminder — after that the reservation is released.",
      ],
      cta: "Secure my protocol →",
    },
  ],
  // Processor declined the card.
  card_declined: [
    {
      subject: "Your payment didn't go through",
      heading: "Your card was declined",
      body: [
        "The bank didn't approve the charge. It happens often with online purchases and is usually solved in a minute.",
        "Your order is still reserved — try again with the same card or a different one.",
      ],
      cta: "Try again →",
    },
    {
      subject: "Quick fix for your declined payment",
      heading: "3 things that usually solve it",
      body: [
        "1. Check that online / international purchases are enabled in your bank app.",
        "2. Make sure the billing ZIP code matches your card.",
        "3. Or simply use another card — the order is still waiting for you.",
      ],
      cta: "Complete my purchase →",
    },
    {
      subject: "Your order is about to be released",
      heading: "Last chance to finish",
      body: [
        "Your reserved order will be released soon.",
        "If you still want your personalized protocol, complete the payment now.",
      ],
      cta: "Finish my order →",
    },
  ],
};

export const RECOVERY_STEPS: Record<string, number> = Object.fromEntries(
  Object.entries(RECOVERY_COPY).map(([kind, seq]) => [kind, seq.length]),
);

export function recoveryEmail(kind: string, step: number, link: string, name: string | null, unsubscribeUrl: string) {
  const copy = RECOVERY_COPY[kind]?.[step];
  if (!copy) return null;
  const hi = firstName(name);
  const subject = hi ? copy.subject.replace("{name}", hi) : copy.subject.replace(/^\{name\},\s*(\w)/, (_, c: string) => c.toUpperCase());
  return {
    subject,
    html: layout(
      `${hi ? `<p style="font-size:15px;color:#888;margin:0 0 6px">Hi ${escapeHtml(hi)},</p>` : ""}
       <h1 style="font-size:22px;line-height:1.3;margin:0 0 14px">${copy.heading}</h1>
       ${copy.body.map(p).join("")}
       ${button(link, copy.cta)}`,
      unsubscribeUrl,
    ),
  };
}
