"use client";

import Link from "next/link";
import { useUtms } from "@/lib/useUtms";
import { isMirrored, realHref } from "@/lib/cloaker";

type Props = {
  href: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
};

/**
 * Internal link that keeps the UTMs captured in the funnel.
 * When behind a cloaker mirror, navigates to the real domain so the
 * Next.js router doesn't try to fetch subroutes from the proxy.
 */
export function LinkComUtms({ href, className, style, children }: Props) {
  const { interno } = useUtms();

  if (isMirrored()) {
    return (
      <a href={realHref(href)} className={className} style={style}>
        {children}
      </a>
    );
  }

  return (
    <Link href={interno(href)} className={className} style={style}>
      {children}
    </Link>
  );
}
