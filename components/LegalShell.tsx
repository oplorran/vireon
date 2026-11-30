"use client";

import Link from "next/link";
import { PRODUCT, SUPPORT_EMAIL } from "@/lib/config";

export function LegalShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-[640px] px-6 py-10">
        <Link href="/" className="mb-6 inline-block text-[14px] font-semibold text-[#15803d] hover:underline">
          ← Back
        </Link>
        <h1 className="mb-6 text-[28px] font-extrabold text-[#0c1512]" style={{ letterSpacing: "-0.02em" }}>
          {title}
        </h1>
        <div className="prose prose-sm prose-gray max-w-none text-[14px] leading-relaxed text-[#444] [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[18px] [&_h2]:font-bold [&_h2]:text-[#0c1512] [&_p]:mb-4 [&_ul]:mb-4 [&_li]:mb-1">
          {children}
        </div>
        <footer className="mt-12 border-t border-gray-100 pt-6 text-[12px] text-[#999]">
          <p>© {new Date().getFullYear()} {PRODUCT}. All rights reserved.</p>
          <p className="mt-1">Contact: <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#15803d] hover:underline">{SUPPORT_EMAIL}</a></p>
        </footer>
      </div>
    </main>
  );
}
