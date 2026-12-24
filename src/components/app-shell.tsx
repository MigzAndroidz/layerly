"use client";

import { motion, MotionConfig } from "framer-motion";
import { BookOpen, FlaskConical, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAppearance } from "@/lib/appearance";
import { recordVersion } from "@/lib/profile";
import { initializeStorage } from "@/lib/storage";
import { Welcome } from "./profile";
import { UpdateNotice } from "./ui";

function PerfumeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
      <path d="M9 6 8 2h8l-1 4H9Zm1 0v3m4-3v3" />
      <rect x="4.5" y="9" width="15" height="13" rx="3" />
      <rect x="9" y="13" width="6" height="5" rx="1" />
    </svg>
  );
}

const tabs = [
  { href: "/wardrobe", label: "Wardrobe", icon: PerfumeIcon },
  { href: "/layer-lab", label: "Layer Lab", icon: FlaskConical },
  { href: "/logs", label: "Logs", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

function TabBar() {
  const path = usePathname().replace(/\/$/, "") || "/wardrobe";
  return (
    <nav aria-label="Main" className="tab-bar backdrop-blur-xl">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link href={href} key={href} aria-current={href === path ? "page" : undefined}>
          {href === path && (
            <motion.span
              className="tab-highlight"
              layoutId="active-tab"
              transition={{ type: "spring", stiffness: 460, damping: 38 }}
            />
          )}
          <span aria-hidden="true"><Icon /></span>
          {label}
        </Link>
      ))}
    </nav>
  );
}

function useVersionNotice() {
  const [notice, setNotice] = useState("");
  const version = process.env.NEXT_PUBLIC_APP_VERSION;
  useEffect(() => {
    let timer: number;
    const frame = requestAnimationFrame(() => {
      if (!version || !recordVersion(version)) return;
      setNotice(`Layerly updated to v${version}`);
      timer = window.setTimeout(() => setNotice(""), 4000);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [version]);
  return notice;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [storageError, setStorageError] = useState(false);
  const [offlineError, setOfflineError] = useState(false);
  const { theme } = useAppearance();
  const notice = useVersionNotice();

  useEffect(() => {
    initializeStorage().catch(() => setStorageError(true));
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => setOfflineError(true));
    }
  }, []);

  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: light)");
    const syncColor = () => {
      const light = theme === "light" || (theme === "system" && system.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#ffffff" : "#000000");
    };
    syncColor();
    system.addEventListener("change", syncColor);
    return () => system.removeEventListener("change", syncColor);
  }, [theme]);

  return (
    <MotionConfig reducedMotion="user">
      <Welcome />
      <a className="skip-link" href="#content">Skip to content</a>
      <main id="content" tabIndex={-1}>
        {offlineError && <p role="alert" className="notice">Offline launch is unavailable. Reload while connected to try again.</p>}
        {storageError ? (
          <div role="alert" className="notice">
            <h1>Can’t open your wardrobe</h1>
            <p>Allow site storage in this browser, then reload to try again.</p>
            <button className="button" onClick={() => location.reload()}>Reload</button>
          </div>
        ) : <UpdateNotice value={notice}>{children}</UpdateNotice>}
      </main>
      <TabBar />
    </MotionConfig>
  );
}
