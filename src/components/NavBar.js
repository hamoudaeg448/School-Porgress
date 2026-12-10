"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const LINKS = [
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/students", label: "Students" },
  { href: "/dashboard/subjects", label: "Subjects" },
  { href: "/dashboard/classes", label: "Classes" },
  { href: "/dashboard/terms", label: "Terms" },
];
const IMPORTS = [
  { href: "/dashboard/import/students", label: "Import students", hint: "Class lists from Excel" },
  { href: "/dashboard/import/scores", label: "Import scores", hint: "Report cards from Word" },
  { href: "/dashboard/import/gradebook", label: "Import quizzes", hint: "Gradebooks from Excel" },
  { href: "/dashboard/imports", label: "Import history", hint: "Review and undo imports" },
];

const Chevron = () => (
  <svg className="chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function NavBar({ name, logout, initialMenu = null }) {
  const pathname = usePathname() || "";
  const [menu, setMenu] = useState(initialMenu); // "import" | "user" | null
  const [mobile, setMobile] = useState(false);
  const ref = useRef(null);

  // Close menus after navigating, on Escape, and on a click outside the bar.
  useEffect(() => {
    setMenu(null);
    setMobile(false);
  }, [pathname]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && (setMenu(null), setMobile(false));
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setMenu(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  const active = (l) => (l.exact ? pathname === l.href : pathname.startsWith(l.href));
  const importActive = pathname.startsWith("/dashboard/import");
  const toggle = (id) => setMenu((m) => (m === id ? null : id));
  const initial = (name || "?").trim().charAt(0).toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-inner" ref={ref}>
        <Link href="/dashboard" className="brand">
          <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="var(--accent)" />
            <rect x="6" y="14" width="3.6" height="8" rx="1.2" fill="var(--accent-ink)" />
            <rect x="12.2" y="9.5" width="3.6" height="12.5" rx="1.2" fill="var(--accent-ink)" />
            <rect x="18.4" y="6" width="3.6" height="16" rx="1.2" fill="var(--accent-ink)" />
          </svg>
          <span>School Progress</span>
        </Link>

        <button
          type="button" className="nav-toggle" aria-label="Menu" aria-expanded={mobile} aria-controls="main-nav"
          onClick={() => setMobile((m) => !m)}
        >
          <span /><span /><span />
        </button>

        <nav id="main-nav" className={`nav ${mobile ? "open" : ""}`} aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={`nav-link ${active(l) ? "active" : ""}`} aria-current={active(l) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          <div className="menu">
            <button
              type="button" className={`nav-link ${importActive ? "active" : ""}`}
              aria-haspopup="menu" aria-expanded={menu === "import"} onClick={() => toggle("import")}
            >
              Import <Chevron />
            </button>
            <div className={`dropdown ${menu === "import" ? "open" : ""}`} role="menu">
              {IMPORTS.map((i) => (
                <Link key={i.href} href={i.href} role="menuitem" className={`dropdown-item ${pathname.startsWith(i.href) ? "active" : ""}`}>
                  <strong>{i.label}</strong>
                  <small>{i.hint}</small>
                </Link>
              ))}
            </div>
          </div>
        </nav>

        <div className="menu user-menu">
          <button type="button" className="user-btn" aria-haspopup="menu" aria-expanded={menu === "user"} onClick={() => toggle("user")}>
            <span className="avatar" aria-hidden="true">{initial}</span>
            <span className="user-name">{name}</span>
            <Chevron />
          </button>
          <div className={`dropdown right ${menu === "user" ? "open" : ""}`} role="menu">
            <Link href="/dashboard/account" role="menuitem" className={`dropdown-item ${pathname.startsWith("/dashboard/account") ? "active" : ""}`}>
              <strong>Profile settings</strong>
              <small>Name, email and password</small>
            </Link>
            <form action={logout}>
              <button type="submit" role="menuitem" className="dropdown-item">
                <strong>Sign out</strong>
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
  );
}
