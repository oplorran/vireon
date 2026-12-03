"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Vsl } from "@/components/Vsl";
import { DoctorBadge } from "@/components/Identidade";
import { CHECKOUT, PRICES, VSL } from "@/lib/config";
import { useUtms } from "@/lib/useUtms";
import { useBackTrap } from "@/lib/useBackTrap";
import { usd } from "@/lib/formato";

const INCLUDED = [
  "Your complete personalized Vireon protocol",
  "Step-by-step recipe and preparation guide",
  "Daily action plan and progress tracker",
  "Private app access on any device",
];

/** Bonus library with the struck-through reference prices from the original. */
const BONUSES = [
  { img: "bonus-last-longer.jpg", price: 47, title: "Last Longer", text: "Control method without creams or numbing products" },
  { img: "bonus-positions.jpg", price: 39, title: "Maximum Stimulation Positions", text: "More sensation with less performance pressure" },
  { img: "bonus-progression.jpg", price: 57, title: "Progression Exercises", text: "A guided 6-minute daily routine" },
  { img: "bonus-testosterone.jpg", price: 47, title: "Testosterone & Desire", text: "Daily habits that support energy and drive" },
  { img: "bonus-21-day.jpg", price: 37, title: "21-Day Challenge", text: "A daily calendar designed for consistency" },
  { img: "bonus-discretion.jpg", price: 29, title: "Total Discretion Kit", text: "A simple, private routine with no deliveries" },
  { img: "bonus-private-group.jpg", price: 97, title: "Private Men's Group", text: "A discreet members-only community" },
  { img: "bonus-message-support.jpg", price: 147, title: "30-Day Message Support", text: "Personal guidance for your questions for 30 days" },
];

/** Native review cards replacing the proof screenshots. */
const REVIEWS = [
  { name: "Robert M.", age: 58, text: "I was skeptical about a home protocol, but after 3 weeks I noticed real changes. The daily routine takes less than 5 minutes.", stars: 5 },
  { name: "David K.", age: 52, text: "Tried expensive supplements for years with nothing. This was different — simple ingredients, clear instructions, and I actually stuck with it.", stars: 5 },
  { name: "James L.", age: 61, text: "My confidence is back. The protocol is straightforward and private. No awkward pharmacy visits.", stars: 5 },
  { name: "Michael T.", age: 47, text: "Started noticing improvements around day 10. My wife noticed too. The 21-day challenge kept me consistent.", stars: 4 },
  { name: "Steven R.", age: 55, text: "Worth every penny. The member area is well organized and the support team replied within hours.", stars: 5 },
  { name: "Paul W.", age: 63, text: "At my age I didn't expect much, but the protocol surprised me. Following it daily made all the difference.", stars: 5 },
];

const FAQ: [string, string][] = [
  [
    "How do I receive my plan?",
    "Access is digital. Your instructions are sent after payment so you can begin without waiting for shipping.",
  ],
  ["Is this a subscription?", "No. Both options are one-time payments with no recurring charges."],
  [
    "What is included?",
    "Essential includes the complete Vireon protocol, preparation guide, daily action plan, progress tracker, and private app access. Complete includes everything in Essential plus all eight digital bonuses.",
  ],
  [
    "What does the guarantee cover?",
    "You have 30 days to explore the program. If it is not right for you, request a refund under the checkout provider's guarantee terms.",
  ],
  [
    "How quickly will I see results?",
    "Most men notice changes within the first 2–4 weeks. The protocol is designed for 30 days of daily use.",
  ],
  [
    "Do I need a prescription?",
    "No. The protocol uses common household ingredients. It is an educational program, not a medical treatment.",
  ],
  [
    "Is my information private?",
    "Yes. Your purchase appears as the payment processor name on your statement. No product name is shown.",
  ],
  [
    "Can I access it on my phone?",
    "Yes. The member area works on any device with a browser. No app download needed.",
  ],
];

type Saved = Record<string, string | string[]>;

/** Numeric step keys used by the original funnel storage. */
const STEP_KEY: Record<string, string> = {
  "2": "age_weight",
  "3": "symptom",
  "4": "duration",
  "12": "tried",
  "13": "goal",
  "14": "sleep",
  "15": "water",
  "16": "routine",
};

/** Reads the answers from either storage shape (numeric keys or ids). */
function readSaved(): Saved {
  const saida: Saved = {};
  try {
    const bruto =
      localStorage.getItem("esquiz_quiz_answers") ?? sessionStorage.getItem("vireon_answers") ?? "{}";
    const dados = JSON.parse(bruto) as Saved;
    for (const [chave, valor] of Object.entries(dados)) {
      saida[STEP_KEY[chave] ?? chave] = valor;
    }
  } catch {
    /* private mode */
  }
  return saida;
}

const first = (saved: Saved, key: string): string => {
  const value = saved[key];
  return Array.isArray(value) ? value.join(", ") : (value ?? "");
};

/** Profile summary rebuilt from the quiz answers, as in the original. */
function buildSummary(saved: Saved): { label: string; value: string }[] {
  const symptom = first(saved, "symptom").toLowerCase();
  const duration = first(saved, "duration");
  const tried = first(saved, "tried").toLowerCase();
  const goal = first(saved, "goal").toLowerCase();
  const sleep = first(saved, "sleep");
  const water = first(saved, "water");
  const routine = first(saved, "routine").toLowerCase();

  const focus =
    goal.includes("all of the above") || symptom.includes(",")
      ? "Erection quality, staying power and sexual confidence"
      : goal.includes("size") || symptom.includes("size or girth")
        ? "Firmness, perceived fullness and sexual confidence"
        : goal.includes("last longer") || symptom.includes("before finishing")
          ? "Erection stability and staying power"
          : symptom.includes("less desire")
            ? "Desire, energy and sexual confidence"
            : "Erection firmness and reliable performance";

  const base = tried.includes("nothing") || !tried ? "without a previous structured approach" : "after trying other approaches";
  const stage = duration.includes("Less than 6 months")
    ? `Recent changes, ${base}`
    : duration.includes("6 months to 2 years")
      ? `Persistent changes for up to 2 years, ${base}`
      : duration.includes("2 to 5 years")
        ? `Established pattern for 2–5 years, ${base}`
        : duration.includes("More than 5 years")
          ? `Long-standing pattern of more than 5 years, ${base}`
          : "Assessment completed from your reported symptoms";

  const objective = goal.includes("all of the above")
    ? "Build a more complete sexual-performance routine"
    : goal.includes("size")
      ? "Support firmness, fullness and confidence"
      : goal.includes("last longer")
        ? "Improve control and maintain performance longer"
        : "Support stronger, longer-lasting erections";

  const dailyBase =
    routine.includes("outside") || routine.includes("student")
      ? "Simple morning or evening routine"
      : routine.includes("retired")
        ? "Flexible daily routine"
        : "At-home daily routine";
  const dailySleep =
    sleep.includes("Less than 5") || sleep.includes("5 to 7")
      ? "with added sleep consistency"
      : "aligned with your current sleep schedule";
  const hydration = water
    ? water.includes("Almost none") || water.includes("Less than")
      ? "Gradual hydration increase built into the routine"
      : "Maintain your current hydration as part of the routine"
    : "Hydration guidance included";

  return [
    { label: "Profile", value: first(saved, "age_weight") },
    { label: "Focus area", value: focus },
    { label: "Current stage", value: stage },
    { label: "Primary objective", value: objective },
    { label: "Daily approach", value: `${dailyBase}, ${dailySleep}` },
    { label: "Hydration strategy", value: hydration },
  ].filter((row) => row.value);
}

const SUMMARY_LABELS: Record<string, string> = {
  age_weight: "Age & weight",
  symptom: "Current concern",
  duration: "How long",
  goal: "Primary goal",
  sleep: "Nightly sleep",
  water: "Daily hydration",
  routine: "Daily routine",
};

export function Offer() {
  const { externo } = useUtms();
  const [revealed, setRevealed] = useState(false);
  const [revealCount, setRevealCount] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [saved, setSaved] = useState<Saved>({});
  const [checked, setChecked] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const pitchRef = useRef<HTMLDivElement | null>(null);
  const pricingRef = useRef<HTMLDivElement | null>(null);
  const revealedRef = useRef(false);

  /** The reveal is idempotent: the video end and the timer can both call it. */
  const reveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setRevealed(true);
    try {
      document.cookie = "vireon_pitch=1; path=/; max-age=2592000; SameSite=Lax";
    } catch {
      /* private mode */
    }
    setRevealCount((count) => count + 1);
  }, []);

  /** Back from the pitch opens the /backredirect rescue offer. */
  useBackTrap(revealed);

  useEffect(() => {
    try {
      const already =
        document.cookie.split(";").some((c) => c.trim() === "vireon_pitch=1") ||
        new URLSearchParams(window.location.search).get("open") === "1";
      setSaved(readSaved());
      setChecked(true);
      if (already) {
        reveal();
        return undefined;
      }
      const timer = window.setTimeout(reveal, VSL.offer.delay * 1000);
      return () => window.clearTimeout(timer);
    } catch {
      reveal();
      setChecked(true);
      return undefined;
    }
  }, [reveal]);

  const onVideoEnded = useCallback(() => reveal(), [reveal]);

  useEffect(() => {
    if (!revealed) return undefined;
    const pitch = pitchRef.current;
    if (!pitch) return undefined;

    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    const frames: number[] = [];

    frames.push(
      window.requestAnimationFrame(() => {
        frames.push(
          window.requestAnimationFrame(() => {
            const wide = window.matchMedia("(min-width: 768px)").matches;
            // Mobile: scroll to the pricing cards (not the assessment) so the CTA is visible.
            // Desktop: scroll to the pitch top (the VSL stays on screen).
            const target = !wide && pricingRef.current ? pricingRef.current : pitch;
            const offset = wide ? 96 + (document.querySelector("vturb-smartplayer")?.clientHeight ?? 0) : 16;
            const top = target.getBoundingClientRect().top + window.scrollY - offset;
            window.scrollTo({ top: Math.max(0, Math.round(top)), behavior });
            pitch.focus({ preventScroll: true });
          }),
        );
      }),
    );

    return () => frames.forEach((frame) => window.cancelAnimationFrame(frame));
  }, [revealed, revealCount]);

  /** Sticky CTA bar: appears after scrolling past the pricing cards. */
  useEffect(() => {
    if (!revealed) return undefined;
    const el = pricingRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowBar(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [revealed]);

  /** Six rows: derived from the quiz answers, as in the original. */
  const summary = useMemo(() => {
    if (Object.keys(saved).length) return buildSummary(saved);
    return Object.entries(SUMMARY_LABELS)
      .map(([key, label]) => ({ label, value: first(saved, key) }))
      .filter((row) => row.value)
      .slice(0, 6);
  }, [saved]);

  const buyClass =
    "flex min-h-[56px] w-full items-center justify-center rounded-xl px-5 text-center text-sm font-extrabold transition-transform active:scale-[0.98]";

  const header = (
    <div className="pt-4">
      <div className="mx-auto flex max-w-[440px] flex-col items-center px-6 py-6">
        <DoctorBadge />
        <h1 className="mb-1 mt-4 text-center text-[22px] font-bold leading-tight text-[#1a1a1a]">
          Your protocol is ready
        </h1>
        <p className="mb-4 mt-1 text-center text-[13px] text-[#666]">The specialist has one last message for you.</p>
        <div className="mb-3 w-full">
          <Vsl variant="offer" onEnded={onVideoEnded} />
        </div>
        {!revealed && (
          <p className="min-h-[20px] text-center text-[12px] text-[#666]">
            Watch the message — your offer opens right below.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh w-full bg-white text-[#1f252e]">
      {header}

      {revealed && (
        <div ref={pitchRef} tabIndex={-1} className="animate-fade-in outline-none">

          {/* ── 1. Protocol assessment ── */}
          <section className="border-y border-[#153324]/80 bg-[#153324] px-5 py-10 text-white">
            <div className="mx-auto max-w-[680px]">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/esquizz/assets/logo-vireon.png"
                  alt="Vireon masculine performance logo"
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div className="flex items-center gap-2 rounded bg-[#36d399] px-3 py-2 text-[12px] font-black uppercase text-white">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                    <path d="M14 3v5h5" />
                    <path d="M9 13h6M9 17h4" />
                  </svg>
                  Protocol assessment
                </div>
              </div>

              <h2 className="mt-6 text-[32px] font-black leading-none">Your Vireon Protocol is ready.</h2>
              <p className="mt-3 max-w-[540px] text-sm opacity-80">
                Your recommendation was organized around the answers you shared during your private consultation.
              </p>

              <div className="mt-7 border border-white/20 bg-white/5 px-5 py-2 text-left">
                {checked &&
                  (summary.length ? (
                    summary.map((row) => (
                      <div key={row.label} className="border-b border-white/15 py-4 last:border-b-0">
                        <p className="text-[12px] font-black uppercase text-[#36d399]">{row.label}</p>
                        <p className="mt-1 text-[17px] font-extrabold leading-snug">{row.value}</p>
                      </div>
                    ))
                  ) : (
                    <div className="py-5">
                      <p className="text-[12px] font-black uppercase text-[#36d399]">Status</p>
                      <p className="mt-1 text-[17px] font-extrabold">Personalized protocol prepared</p>
                    </div>
                  ))}
              </div>
              <p className="mt-4 text-xs opacity-60">
                Your answers guide the educational content shown in your protocol. Individual results vary.
              </p>
            </div>
          </section>

          {/* ── 2. Pricing cards ── */}
          <section className="px-5 py-12">
            <div className="mx-auto max-w-[760px]">
              <p className="text-center text-xs font-extrabold uppercase text-[#15803d]">Choose your Vireon access</p>
              <h2 className="mt-2 text-center text-[28px] font-black">Start with the option that fits you</h2>
              <p className="mx-auto mt-3 max-w-[540px] text-center text-sm text-[#67717e]">
                Both options include your personalized protocol and private digital access.
              </p>

              <div ref={pricingRef}>
                {/* Complete */}
                <article className="relative mx-auto mt-8 max-w-[680px] overflow-hidden rounded-2xl border-2 border-[#15803d] bg-white p-6 shadow-2xl">
                  <div className="absolute inset-x-0 top-0 bg-[#15803d] py-2 text-center text-[12px] font-black uppercase tracking-wide text-white">
                    Most Popular
                  </div>

                  <div className="mt-6">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="mb-4 h-7 w-7 text-[#15803d]"
                    >
                      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                      <path d="M20 3v4" />
                      <path d="M22 5h-4" />
                      <path d="M4 17v2" />
                      <path d="M5 18H3" />
                    </svg>

                    <h3 className="text-2xl font-black text-[#1a1a1a]">Vireon Complete</h3>
                    <p className="mt-1 text-sm text-[#666]">The full protocol, guidance and complete bonus library</p>

                    <div className="my-5 flex items-end gap-2">
                      <span className="text-5xl font-black text-[#1a1a1a]">{usd(PRICES.complete.charged)}</span>
                      <span className="pb-1 text-xs text-[#666]">one-time</span>
                    </div>

                    <ul className="space-y-3">
                      {INCLUDED.map((item) => (
                        <li key={item} className="flex gap-3 text-sm">
                          <svg
                            width="24"
                            height="24"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-5 rounded-lg bg-[#f0fdf4] px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#15803d] text-white">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="8" width="18" height="4" rx="1" />
                            <path d="M12 8v13" />
                            <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
                            <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
                          </svg>
                        </span>
                        <div>
                          <p className="text-sm font-black text-[#15803d]">8 digital bonuses included</p>
                          <p className="mt-0.5 text-xs text-[#666]">
                            <span className="line-through">$500 total value</span> · Included for $0
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6">
                      <a href={externo(CHECKOUT.complete)} className={`${buyClass} bg-[#15803d] text-white shadow-lg`}>
                        Get Complete + 8 Bonuses →
                      </a>
                    </div>
                  </div>
                </article>

                {/* Essential */}
                <article className="mx-auto mt-4 max-w-[680px] rounded-2xl border border-[#dce0e5] p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-[12px] font-black uppercase text-[#15803d]">Essential access</p>
                      <h3 className="mt-1 text-xl font-black">Vireon Essential</h3>
                      <p className="mt-1 text-sm text-[#67717e]">Your protocol and core tools, without the bonus library</p>
                    </div>
                    <div className="text-right">
                      <span className="text-3xl font-black">{usd(PRICES.essential.charged)}</span>
                      <p className="text-[12px] font-semibold text-[#67717e]">one-time</p>
                    </div>
                  </div>

                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {INCLUDED.map((item) => (
                      <li key={item} className="flex gap-3 text-sm">
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]"
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6">
                    <a href={externo(CHECKOUT.essential)} className={`${buyClass} border border-[#dce0e5] bg-white text-[#1f252e]`}>
                      Get Essential Access →
                    </a>
                  </div>
                </article>
              </div>

              <div className="mt-5 flex items-center justify-center gap-4 text-[12px] font-semibold text-[#67717e]">
                <span className="flex items-center gap-1">
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="4" y="10" width="16" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  Secure checkout
                </span>
                <span className="flex items-center gap-1">
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3l7 3v6c0 4.2-2.9 7.7-7 9-4.1-1.3-7-4.8-7-9V6z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                  30-day guarantee
                </span>
              </div>
            </div>
          </section>

          {/* ── 3. Bonuses ── */}
          <section className="border-y border-[#dce0e5] bg-[#f9fafb] px-5 py-12">
            <div className="mx-auto max-w-[760px]">
              <p className="text-center text-xs font-extrabold uppercase text-[#15803d]">Complete bonus library</p>
              <h2 className="mt-2 text-center text-[27px] font-black">8 digital guides included with Complete</h2>
              <p className="mx-auto mt-3 max-w-[520px] text-center text-sm text-[#666]">
                Over $500 in expert guides — yours at no extra cost with the Complete option.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {BONUSES.map((b, i) => (
                  <div key={b.title} className="flex items-center gap-3 rounded-lg border border-[#dce0e5] bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/esquizz/assets/${b.img}`}
                      alt={`${b.title} digital bonus guide`}
                      loading="lazy"
                      width={80}
                      height={80}
                      className="h-20 w-20 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-black uppercase text-[#15803d]">
                        Bonus {i + 1} · <span className="line-through opacity-70">${b.price}</span> $0
                      </p>
                      <p className="mt-1 text-sm font-extrabold leading-tight">{b.title}</p>
                      <p className="mt-1 text-xs leading-snug text-[#666]">{b.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── 4. Testimonials (native cards) ── */}
          <section className="px-5 py-12">
            <div className="mx-auto max-w-[760px]">
              <div className="flex items-center justify-center gap-2 text-[#15803d]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M12 2.5l2.9 6.2 6.8.9-5 4.7 1.3 6.7L12 17.8 6 21l1.3-6.7-5-4.7 6.8-.9z" />
                </svg>
                <span className="text-xs font-extrabold uppercase">What Vireon customers are saying</span>
              </div>
              <h2 className="mt-3 text-center text-[27px] font-black">What Our Customers Are Saying</h2>
              <p className="mx-auto mt-3 max-w-[520px] text-center text-sm text-[#67717e]">
                See what customers are sharing about their experience with Vireon.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {REVIEWS.map((r) => (
                  <div
                    key={r.name}
                    className="rounded-xl border border-[#dce0e5] bg-white p-5"
                  >
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, j) => (
                        <svg
                          key={j}
                          viewBox="0 0 24 24"
                          className={`h-4 w-4 ${j < r.stars ? "text-[#d4a017]" : "text-[#ddd]"}`}
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M12 2.5l2.9 6.2 6.8.9-5 4.7 1.3 6.7L12 17.8 6 21l1.3-6.7-5-4.7 6.8-.9z" />
                        </svg>
                      ))}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-[#555]">{r.text}</p>
                    <p className="mt-3 text-[13px] font-bold text-[#1a1a1a]">
                      {r.name} <span className="font-normal text-[#666]">· {r.age} years old</span>
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-center text-[12px] text-[#999]">Individual results vary. These reviews reflect personal experiences.</p>
            </div>
          </section>

          {/* ── 5. Inside Vireon ── */}
          <section className="border-y border-[#dce0e5] bg-[#f1f5f9]/50 px-5 py-12">
            <div className="mx-auto max-w-[760px]">
              <p className="text-center text-xs font-extrabold uppercase text-[#15803d]">Inside Vireon</p>
              <h2 className="mt-2 text-center text-[27px] font-black">Everything organized in one private place</h2>
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/esquizz/assets/app-dashboard.png"
                  alt="Vireon personalized protocol dashboard"
                  loading="lazy"
                  width={1536}
                  height={1024}
                  className="aspect-[3/2] w-full rounded-lg object-cover"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/esquizz/assets/system.png"
                  alt="Complete Vireon digital system"
                  loading="lazy"
                  width={1536}
                  height={1024}
                  className="aspect-[3/2] w-full rounded-lg object-cover"
                />
              </div>
            </div>
          </section>

          {/* ── 6. Guarantee ── */}
          <section className="bg-[#f1f5f9]/40 px-5 py-12">
            <div className="mx-auto max-w-[680px] text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/esquizz/assets/seal-30.png"
                alt="30-day money-back guarantee"
                className="mx-auto h-36 w-36 object-contain"
              />
              <h2 className="mt-3 text-[27px] font-black">Your 30-day protection is active</h2>
              <p className="mx-auto mt-3 max-w-[500px] text-sm text-[#67717e]">
                Take time to explore the material. If Vireon is not right for you, request a refund within 30 days under the
                guarantee terms.
              </p>
            </div>
          </section>

          {/* ── 7. FAQ ── */}
          <section className="px-5 py-12">
            <div className="mx-auto max-w-[680px]">
              <h2 className="mb-6 text-center text-[27px] font-black">Questions before you begin</h2>
              <div className="space-y-2">
                {FAQ.map(([q, a], i) => (
                  <div key={q} className="overflow-hidden rounded-lg border border-[#dce0e5] bg-white">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === i ? null : i)}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left text-sm font-bold"
                    >
                      {q}
                      <span className={`shrink-0 transition-transform duration-200 ${openFaq === i ? "rotate-180" : ""}`}>▾</span>
                    </button>
                    {openFaq === i && <p className="px-4 pb-4 text-sm text-[#67717e]">{a}</p>}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── 8. Final CTA ── */}
          <section className="bg-[#153324] px-5 py-12 text-white">
            <div className="mx-auto max-w-[560px] text-center">
              <p className="text-xs font-extrabold uppercase text-[#36d399]">Choose your access</p>
              <h2 className="mt-3 text-[30px] font-black">Start your Vireon protocol today</h2>
              <p className="mt-3 text-sm opacity-75">Choose Complete with all eight bonuses, or Essential with the core protocol.</p>
              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <a
                  href={externo(CHECKOUT.complete)}
                  className={`${buyClass} bg-[#15803d] text-white shadow-lg`}
                >
                  Complete · {usd(PRICES.complete.charged)} →
                </a>
                <a
                  href={externo(CHECKOUT.essential)}
                  className={`${buyClass} border border-white/20 bg-white/10 text-white`}
                >
                  Essential · {usd(PRICES.essential.charged)} →
                </a>
              </div>
              <p className="mt-4 text-[12px] opacity-60">
                This educational program is not a substitute for professional medical advice. Results vary.
              </p>
            </div>
          </section>

          {/* ── 9. Footer ── */}
          <footer className="mt-12 border-t border-gray-100 px-6 py-8 text-center text-[12px] leading-relaxed text-[#999]">
            <p className="mb-2">© {new Date().getFullYear()} Vireon Protocol. All rights reserved.</p>
            <p>This is an educational wellness program. It is not intended to diagnose, treat, cure, or prevent any disease.</p>
            <p className="mt-2">Individual results vary. Consult a healthcare professional before starting any new health protocol.</p>
            <p className="mt-3">
              <a href="/privacy" className="underline hover:text-[#15803d]">Privacy Policy</a>
              {" · "}
              <a href="/terms" className="underline hover:text-[#15803d]">Terms of Service</a>
              {" · "}
              <a href="mailto:support@vireonmax.com" className="underline hover:text-[#15803d]">Contact</a>
            </p>
          </footer>
        </div>
      )}

      {/* ── Sticky bottom CTA bar ── */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] transition-transform duration-300"
        style={{ transform: showBar ? "translateY(0)" : "translateY(100%)" }}
      >
        <div className="mx-auto flex max-w-[440px] items-center justify-between gap-3">
          <a href={externo(CHECKOUT.complete)} className="flex-1 rounded-xl bg-[#15803d] py-3 text-center text-[15px] font-bold text-white">
            Complete · {usd(PRICES.complete.charged)}
          </a>
          <a href={externo(CHECKOUT.essential)} className="rounded-xl border border-gray-300 bg-white py-3 px-5 text-center text-[15px] font-bold text-gray-700">
            Essential
          </a>
        </div>
      </div>
    </div>
  );
}
