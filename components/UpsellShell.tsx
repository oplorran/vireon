"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUtms } from "@/lib/useUtms";
import { planFromHref, trackCheckout } from "@/lib/pixel";
import { usd } from "@/lib/formato";

type Pillar = { icon: string; title: string };

type Props = {
  /** 1-based position, drives the progress bar. */
  step: 1 | 2 | 3;
  notice: string;
  noticeTone: "red" | "blue";
  module: string;
  status: string;
  title: string;
  intro: string;
  /** Optional dark preview panel (upsell 2). */
  preview?: { label: string; items: string[] };
  /** Pillar cards. */
  pillar: Pillar[];
  selection: { title: string; detail: string };
  price: number;
  buyHref: string;
  buyText: string;
  guarantee: string;
  declineText: string;
  /** Where "no thanks" goes when there are no UTMs. */
  declineTo: string;
};

const TONES: Record<Props["noticeTone"], string> = {
  red: "border-red-500/40 bg-red-50/70 text-red-700",
  blue: "border-blue-500/40 bg-blue-50/70 text-blue-700",
};

const PERCENT = { 1: 33, 2: 66, 3: 99 } as const;

export function UpsellShell(props: Props) {
  const {
    step,
    notice,
    noticeTone,
    module,
    status,
    title,
    intro,
    preview,
    pillar,
    selection,
    price,
    buyHref,
    buyText,
    guarantee,
    declineText,
    declineTo,
  } = props;

  const router = useRouter();
  const { temUtm: hasUtm, externo } = useUtms();
  const acceptRef = useRef<HTMLButtonElement | null>(null);

  function register() {
    const plan = planFromHref(buyHref);
    if (plan) trackCheckout(plan.name, plan.value);
  }

  function accept() {
    register();
    window.location.href = externo(buyHref);
  }

  function decline() {
    if (hasUtm) {
      register();
      window.location.href = externo(buyHref);
    } else router.push(declineTo);
  }

  useEffect(() => {
    if (!hasUtm) return undefined;
    const timer = setTimeout(() => acceptRef.current?.click(), 14000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUtm]);

  return (
    <main className="up-page">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col px-4 pt-4">
        <header className="shrink-0">
          <div className={`mb-2 rounded-lg border px-3 py-2 text-center ${TONES[noticeTone]}`}>
            <p className="text-[12px] font-bold uppercase tracking-wide">{notice}</p>
          </div>

          <div className="mb-2 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.24em] text-[color:var(--steel-deep)]">{module}</p>
              <p className="text-sm font-black uppercase">Step {step} of 3</p>
            </div>
            <span className="rounded-full border border-[color:var(--steel)] bg-white/65 px-3 py-1 text-[10px] font-black text-[color:var(--steel-deep)]">
              {PERCENT[step]}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/75">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${PERCENT[step]}%`,
                background: "linear-gradient(90deg, var(--steel-deep), var(--steel-soft), var(--steel))",
              }}
            />
          </div>
        </header>

        <section className="up-fade up-shell mt-4 rounded-[22px] p-6 text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--steel)]/60 bg-white/70 px-3 py-1">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--steel-deep)]" />
            <p className="text-[9px] font-black uppercase tracking-[0.22em] text-[color:var(--steel-deep)]">{status}</p>
          </div>

          <h1 className="mx-auto max-w-[370px] text-[22px] font-black uppercase leading-[1.05]">{title}</h1>
          <p className="mx-auto mt-3 max-w-[340px] text-[13px] font-bold leading-snug text-[color:var(--up-ink)]">
            {intro}
          </p>

          {preview && <Preview label={preview.label} items={preview.items} />}

          <div className="mt-5 grid grid-cols-3 gap-1.5 text-left">
            {pillar.map((p) => (
              <div
                key={p.title}
                className="rounded-lg border border-[color:var(--steel)]/30 bg-white/80 p-2 text-center"
              >
                <p className="text-base">{p.icon}</p>
                <p className="text-[9px] font-black uppercase leading-tight text-[color:var(--steel-deep)]">
                  {p.title}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-2xl border-2 border-[color:var(--steel)] bg-white/90 p-4 text-left shadow-[0_8px_24px_-12px_oklch(0.4_0.16_252_/_60%)]">
            <div className="flex items-center gap-3">
              <span className="text-2xl text-[color:var(--steel-deep)]">{selection.title.split("|")[0]}</span>
              <div className="flex-1">
                <p className="text-[12px] font-black uppercase leading-tight">{selection.title.split("|")[1]}</p>
                <p className="mt-1 text-[11px] font-bold text-[color:var(--up-muted)]">{selection.detail}</p>
              </div>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[linear-gradient(135deg,var(--steel-deep),var(--steel))] text-white shadow">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 12l5 5L20 7" />
                </svg>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {!hasUtm && (
              <div className="up-price" role="group" aria-label={`One-time payment: ${usd(price)}`}>
                <span>One-time payment</span>
                <strong>{usd(price)}</strong>
              </div>
            )}

            <button
              ref={acceptRef}
              type="button"
              onClick={accept}
              className="up-cta block w-full rounded-2xl px-5 py-6 text-[17px] font-black uppercase tracking-wider"
            >
              {buyText}
            </button>

            <p className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--steel-deep)]">{guarantee}</p>

            <button
              type="button"
              onClick={decline}
              className="min-h-[44px] w-full bg-transparent text-[13px] font-medium text-[color:var(--up-muted)] underline"
            >
              {declineText}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

/** Expandable preview rows from upsell 2. */
const PREVIEW_DETAIL: Record<string, string> = {
  "Optimal Angles": "The angle most preferred by partners for deeper connection.",
  "Rhythm Techniques": "How pacing creates anticipation and intensity.",
  "Duration Control": "A breathing-based method for lasting longer.",
};

function Preview({ label, items }: { label: string; items: string[] }) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="mt-6 rounded-2xl border border-slate-700 bg-slate-900/90 p-5 shadow-2xl">
      <p className="mb-4 text-[10px] font-black uppercase tracking-widest text-blue-400">{label}</p>
      <div className="space-y-3">
        {items.map((item, i) => {
          const [icon, text] = item.split("|");
          const active = open === i;
          return (
            <button
              key={text}
              type="button"
              onClick={() => setOpen(active ? null : i)}
              className={`w-full rounded-xl border p-3 text-left transition-all ${
                active ? "border-blue-400 bg-blue-600" : "border-slate-700 bg-slate-800"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">{icon}</span>
                <span className="text-[13px] font-black uppercase text-white">{text}</span>
                <span className="ml-auto text-blue-400">{active ? "−" : "+"}</span>
              </div>
              {active && (
                <p className="up-fade mt-2 text-[11.5px] leading-snug text-blue-100">{PREVIEW_DETAIL[text]}</p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
