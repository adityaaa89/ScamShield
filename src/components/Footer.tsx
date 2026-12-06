"use client";

import Link from "next/link";
import { Home } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export function Footer() {
  const { lang } = useLanguage();

  return (
    <footer className="mt-12 pb-8 pt-2">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-[#0C0C0C] p-1.5 pill-shadow sm:rounded-full">
          <div className="flex flex-col items-center justify-between gap-3 rounded-[20px] border border-white/30 px-5 py-3 text-[11px] font-semibold tracking-[0.12em] text-neutral-200 uppercase sm:flex-row sm:rounded-full sm:px-6">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="tel:1930"
                className="inline-flex min-h-[36px] items-center font-extrabold text-white hover:underline"
              >
                {lang === "hi" ? "हेल्पलाइन: 1930" : "HELPLINE: 1930"}
              </a>
              <span className="text-neutral-400">•</span>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center text-neutral-200 hover:text-white hover:underline"
              >
                CYBERCRIME.GOV.IN
              </a>
            </div>

            <Link
              href="/"
              aria-label="Back to Home"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0B0B0B] transition-transform hover:scale-105"
            >
              <Home className="h-4 w-4" />
            </Link>

            <div className="text-center text-neutral-200 sm:text-right">
              <span>
                {lang === "hi"
                  ? "कोई डेटा सेव नहीं • OTP और कार्ड मास्क"
                  : "ZERO DATA STORED • OTPs & CARDS MASKED"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
