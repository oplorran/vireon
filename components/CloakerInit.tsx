"use client";

import { useEffect } from "react";
import { initCloakerCompat } from "@/lib/cloaker";

/** Runs once on mount — freezes the URL when behind a mirror proxy. */
export function CloakerInit() {
  useEffect(() => {
    initCloakerCompat();
  }, []);
  return null;
}
