"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getUnits } from "@/lib/storage";
import { activeTabIndex, nextNavCondensedState } from "@/lib/tabBarScroll";
import { HomeIcon, FeedIcon, HistoryIcon, SettingsIcon } from "@/components/icons";

const TABS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/feed", label: "Shared", Icon: FeedIcon },
  { href: "/history", label: "History", Icon: HistoryIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
];

const TAB_HREFS = TABS.map((t) => t.href);

export default function TabBar() {
  const pathname = usePathname();
  const [onboarded, setOnboarded] = useState(false);
  const [scrollState, setScrollState] = useState<{ path: string | null; condensed: boolean }>({
    path: pathname,
    condensed: false,
  });

  const condensed = scrollState.path === pathname && scrollState.condensed;

  useEffect(() => {
    const check = () => setOnboarded(getUnits() !== null);
    check();
    window.addEventListener("realcost:units-updated", check);
    return () => window.removeEventListener("realcost:units-updated", check);
  }, [pathname]);

  useEffect(() => {
    if (!onboarded || pathname?.startsWith("/c") || pathname?.startsWith("/legal")) return;

    let rafId: number | null = null;
    let lastY = window.scrollY;
    let currentCondensed = false;

    const update = () => {
      rafId = null;
      const reducedMotion =
        document.documentElement.getAttribute("data-reduce-motion") === "true";
      const scrollY = window.scrollY;
      const next = nextNavCondensedState({
        scrollY,
        prevScrollY: lastY,
        viewportHeight: window.innerHeight,
        documentHeight: document.documentElement.scrollHeight,
        currentlyCondensed: currentCondensed,
        reducedMotion,
      });
      lastY = scrollY;
      if (next !== currentCondensed) {
        currentCondensed = next;
        setScrollState({ path: pathname, condensed: next });
      }
    };

    const onScroll = () => {
      if (rafId != null) return;
      rafId = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId != null) window.cancelAnimationFrame(rafId);
    };
  }, [onboarded, pathname]);

  if (!onboarded || pathname?.startsWith("/c") || pathname?.startsWith("/legal")) return null;

  const activeIdx = activeTabIndex(pathname, TAB_HREFS);

  return (
    <nav
      className={`tab-bar${condensed ? " is-condensed" : ""}`}
      aria-label="Primary"
      onFocusCapture={() => {
        if (condensed) setScrollState({ path: pathname, condensed: false });
      }}
    >
      <div
        className="tab-bar-track"
        style={{ ["--active-index" as string]: activeIdx >= 0 ? activeIdx : 0 }}
      >
        {activeIdx >= 0 ? <span className="tab-capsule" aria-hidden="true" /> : null}
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`tab-item pressable${active ? " tab-item-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="tab-icon" active={active} />
              <span className="tab-label">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
