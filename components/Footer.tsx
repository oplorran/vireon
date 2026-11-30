import Link from "next/link";
import { PRODUCT, SUPPORT_EMAIL } from "@/lib/config";

export function Footer() {
  return (
    <footer className="mt-10 border-t border-gray-100 px-6 py-8 text-center">
      <p className="text-[12px] leading-relaxed text-[#999]">
        © {new Date().getFullYear()} {PRODUCT}. All rights reserved.
      </p>
      <p className="mt-2 max-w-[400px] mx-auto text-[11px] leading-relaxed text-[#aaa]">
        This is an educational wellness program. It is not intended to diagnose, treat, cure, or prevent any disease. Individual results vary.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] text-[#999]">
        <Link href="/privacy" className="hover:text-[#15803d] hover:underline">Privacy</Link>
        <span className="text-[#ddd]">·</span>
        <Link href="/terms" className="hover:text-[#15803d] hover:underline">Terms</Link>
        <span className="text-[#ddd]">·</span>
        <Link href="/disclaimer" className="hover:text-[#15803d] hover:underline">Disclaimer</Link>
        <span className="text-[#ddd]">·</span>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-[#15803d] hover:underline">Contact</a>
      </div>
    </footer>
  );
}
