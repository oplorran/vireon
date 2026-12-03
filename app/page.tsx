"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DoctorBadge, Stars } from "@/components/Identidade";
import { Quiz } from "@/components/Quiz";
import { Offer } from "@/components/Offer";
import { isMirrored, mirrorHref } from "@/lib/cloaker";

/**
 * When behind a cloaker mirror, the entire funnel runs from this single route.
 * ?pg=quiz  → Quiz component
 * ?pg=offer → Offer component
 * (empty)   → Home / landing
 *
 * Direct access (no mirror) uses normal Next.js routes (/quiz, /offer, etc.).
 */
function HomeRouter() {
  const searchParams = useSearchParams();
  const pg = searchParams.get("pg");

  if (pg === "quiz") return <main className="min-h-dvh bg-white"><Quiz /></main>;
  if (pg === "offer") return <main className="min-h-dvh bg-white"><Offer /></main>;

  return <HomeLanding />;
}

function HomeLanding() {
  function handleClick(e: React.MouseEvent) {
    if (isMirrored()) {
      e.preventDefault();
      window.location.href = mirrorHref("quiz");
    }
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto flex min-h-screen max-w-[440px] flex-col items-center justify-center px-6 py-8">
        <div className="mb-5 inline-flex items-center rounded-full border border-[#15803d]/30 bg-[#ecfdf5] px-4 py-2 text-[12px] font-bold uppercase tracking-[0.04em] text-[#15803d]">
          For men who don&apos;t respond like they used to
        </div>

        <DoctorBadge />

        <h1
          className="mt-6 text-center text-[26px] font-extrabold leading-[1.15] text-[#0c1512]"
          style={{ letterSpacing: "-0.025em" }}
        >
          Find out in 60 seconds why your erections aren&apos;t hard anymore… and how to get them back
        </h1>

        <p className="mt-4 text-center text-[15px] leading-relaxed text-[#444]">
          No Viagra, no expensive pills — just <strong className="font-semibold text-[#0c1512]">3 common ingredients</strong> you likely already have at home.
        </p>

        <p className="mt-4 text-center text-[14px] leading-relaxed text-[#555]">
          Answer a short assessment and Dr&nbsp;Michael&nbsp;Thompson will calibrate your personal dose based on{" "}
          <strong className="font-semibold text-[#0c1512]">your age</strong>,{" "}
          <strong className="font-semibold text-[#0c1512]">your weight</strong> and{" "}
          <strong className="font-semibold text-[#0c1512]">your profile</strong>.
        </p>

        <div className="mt-6 flex flex-col items-center">
          <Stars />
          <p className="mt-1.5 text-center text-[13px] font-semibold text-[#15803d]">
            Over 12,000 men have started their protocol
          </p>
        </div>

        {/* href="/quiz" is for direct access; onClick overrides for mirror */}
        <a
          href="/quiz"
          onClick={handleClick}
          className="mt-6 block w-full max-w-[400px] rounded-xl bg-[#15803d] py-4 text-center text-[16px] font-bold uppercase tracking-wide text-white shadow-[0_6px_20px_-6px_rgba(21,128,61,0.4)] transition-all duration-200 hover:bg-[#166534] active:scale-[0.98]"
        >
          Start my assessment →
        </a>

        <div className="mt-3 flex items-center justify-center gap-3 text-[12px] text-[#666]">
          <span>⏱ 2 minutes</span>
          <span className="text-[#ccc]">·</span>
          <span>🔒 100% private</span>
          <span className="text-[#ccc]">·</span>
          <span>✓ No card required</span>
        </div>

        <p className="mt-8 max-w-[360px] text-center text-[11px] leading-relaxed text-[#999]">
          This is an educational wellness program. It is not intended to diagnose, treat, cure, or prevent any disease. Individual results vary.
        </p>
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense>
      <HomeRouter />
    </Suspense>
  );
}
