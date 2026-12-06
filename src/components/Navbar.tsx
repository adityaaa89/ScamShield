"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Menu, X } from "lucide-react";
import { ScamShieldLogo } from "@/components/ScamShieldLogo";
import { useLanguage } from "@/context/LanguageContext";

const NAV_LINKS = [
  { href: "/", label: { en: "Home", hi: "होम" } },
  { href: "/analyze", label: { en: "Analyze", hi: "जांचें" } },
  { href: "/recovery", label: { en: "Recovery", hi: "रिकवरी" } },
  { href: "/learn", label: { en: "Simulator", hi: "सिम्युलेटर" } },
  { href: "/playbook", label: { en: "Playbook", hi: "प्लेबुक" } },
  { href: "/about", label: { en: "About", hi: "जानकारी" } },
];

export function Navbar() {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#E6E6E6]/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 pt-3 pb-2 sm:px-6 lg:px-8">
        <div className="mb-2.5 h-[1.5px] w-full bg-[#0B0B0B]/80" />

        <div className="flex items-center justify-between gap-3">
          {/* Primary floating dark pill navigation bar */}
          <div className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-4 rounded-full bg-[#0C0C0C] px-4 py-1.5 text-white pill-shadow sm:px-6">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[40px] shrink-0 items-center rounded-full py-0.5 pr-1 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ScamShieldLogo />
            </Link>

            <nav
              className="hidden items-center gap-5 md:flex lg:gap-6"
              aria-label="Primary"
            >
              {NAV_LINKS.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex min-h-[40px] items-center px-1 text-xs tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      active
                        ? "font-extrabold text-white underline decoration-2 underline-offset-4"
                        : "font-medium text-neutral-300 hover:text-white"
                    }`}
                  >
                    {item.label[lang]}
                  </Link>
                );
              })}
            </nav>

            {/* High-contrast EN / हिंदी toggle */}
            <div
              className="inline-flex min-h-[38px] shrink-0 items-center rounded-full border border-white/25 bg-white/10 p-0.5 text-xs font-extrabold"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                aria-pressed={lang === "en"}
                onClick={() => setLang("en")}
                className={`min-h-[34px] rounded-full px-3 py-1 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  lang === "en"
                    ? "bg-white text-[#0B0B0B] shadow-sm"
                    : "text-neutral-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={lang === "hi"}
                onClick={() => setLang("hi")}
                className={`min-h-[34px] rounded-full px-3 py-1 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  lang === "hi"
                    ? "bg-white text-[#0B0B0B] shadow-sm"
                    : "text-neutral-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>

          {/* Right detached pill CTA */}
          <Link
            href="/recovery"
            className="hidden min-h-[48px] shrink-0 items-center gap-2 rounded-full bg-[#0C0C0C] px-4 py-2 text-xs font-extrabold text-white pill-shadow transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B0B0B] sm:inline-flex"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white">
              <AlertTriangle className="h-3.5 w-3.5" />
            </span>
            <span>{lang === "hi" ? "धोखाधड़ी हो गई" : "I Got Scammed"}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0C0C0C] text-white pill-shadow md:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        <div className="mt-2.5 h-[1px] w-full bg-[#0B0B0B]/20" />

        <div className="mt-2 sm:hidden">
          <Link
            href="/recovery"
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-red-600 px-3 py-2 text-xs font-bold text-white shadow-sm"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === "hi"
                ? "धोखाधड़ी हो गई? तुरंत 1930 रिकवरी खोलें →"
                : "Already Scammed? Open 1930 Recovery →"}
            </span>
          </Link>
        </div>
      </div>

      {mobileOpen && (
        <div className="mx-auto max-w-7xl px-4 pb-3 md:hidden">
          <nav
            className="flex flex-col gap-1.5 rounded-3xl bg-[#0C0C0C] p-3 text-white card-shadow"
            aria-label="Mobile navigation"
          >
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[42px] items-center rounded-full px-4 py-2 text-xs font-bold ${
                    active
                      ? "bg-white text-[#0B0B0B]"
                      : "text-neutral-200 hover:bg-white/10"
                  }`}
                >
                  {item.label[lang]}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
