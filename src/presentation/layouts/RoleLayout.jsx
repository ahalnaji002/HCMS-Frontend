import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/presentation/context/useAuth";
import LanguageToggle from "@/presentation/components/common/LanguageToggle";
import ThemeToggle from "@/presentation/components/common/ThemeToggle";
import Logo from "@/presentation/components/common/Logo";
import { useTheme } from "@/presentation/context/ThemeContext";
import roleNavigation from "@/presentation/layouts/roleNavigation";
import NotificationBell from "@/presentation/features/notifications/NotificationBell";

function RoleLayout({ children, mainClassName, role }) {
  const { t } = useTranslation();
  const { logout, user } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  // Only built screens appear in the sidebar; planned entries stay in
  // roleNavigation.js until they are marked available.
  const navigationItems = (roleNavigation[role] ?? []).filter((item) => item.available);
  const accountName = user?.full_name || t("roleHome.accountFallback");
  const accountRole = t(`roleHome.roles.${role.toLowerCase()}.label`);

  // Each sidebar entry is its own page: start new pages at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!isAccountMenuOpen) return undefined;

    function closeAccountMenu(event) {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (event.type === "pointerdown" && accountMenuRef.current?.contains(event.target)) return;

      setIsAccountMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeAccountMenu);
    document.addEventListener("keydown", closeAccountMenu);
    return () => {
      document.removeEventListener("pointerdown", closeAccountMenu);
      document.removeEventListener("keydown", closeAccountMenu);
    };
  }, [isAccountMenuOpen]);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-text-primary">
      {/* First stop for keyboard users: jumps past the header and sidebar. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {t("accessibility.skipToContent")}
      </a>
      {/* Sticky, one row on every screen size: 64px on phones, 72px from md up
          (the sidebar sticks right below it). */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:h-[72px] lg:px-8">
          <Link
            to="/"
            className="shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            aria-label={t("accessibility.home")}
          >
            <Logo
              variant="logo"
              appearance={theme === "dark" ? "dark" : "light"}
              className="h-auto w-20 sm:h-11 sm:w-auto"
              alt={t("accessibility.logoAlt")}
            />
          </Link>
          <div className="flex items-center gap-2 md:gap-3">
            <LanguageToggle />
            <ThemeToggle />
            <NotificationBell role={role} />
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                aria-expanded={isAccountMenuOpen}
                aria-controls="account-menu"
                aria-label={t("roleHome.accountMenuLabel", { name: accountName, role: accountRole })}
                onClick={() => setIsAccountMenuOpen((isOpen) => !isOpen)}
                className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-2 py-1.5 text-start transition hover:bg-background sm:px-3 sm:py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary" aria-hidden="true">
                  {accountName.trim().charAt(0).toLocaleUpperCase()}
                </span>
                <span className="hidden min-w-0 sm:grid">
                  <span className="max-w-44 truncate text-sm font-semibold text-text-primary">{accountName}</span>
                  <span className="text-xs text-text-secondary">{accountRole}</span>
                </span>
                <svg aria-hidden="true" className={`hidden size-4 text-text-secondary transition-transform sm:block ${isAccountMenuOpen ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5.22 7.47a.75.75 0 0 1 1.06 0L10 11.19l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.53a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                </svg>
              </button>
              {isAccountMenuOpen && (
                <div id="account-menu" className="absolute end-0 top-full z-50 mt-2 min-w-52 rounded-xl border border-border bg-surface p-2 shadow-xl">
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-sm font-semibold text-text-primary">{accountName}</p>
                    <p className="mt-1 text-xs text-text-secondary">{accountRole}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-2 min-h-11 w-full rounded-lg px-3 py-2 text-start text-sm font-semibold text-danger transition hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
                  >
                    {t("roleHome.logout")}
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              aria-expanded={isNavigationOpen}
              aria-controls="role-navigation"
              onClick={() => setIsNavigationOpen((isOpen) => !isOpen)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {isNavigationOpen ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
              <span className="sr-only sm:not-sr-only">{t(isNavigationOpen ? "roleNavigation.close" : "roleNavigation.open")}</span>
            </button>
          </div>
        </div>
      </header>
      <div className="flex w-full flex-col md:min-h-[calc(100vh-72px)] md:flex-row">
        <aside className="w-full shrink-0 md:w-64 md:border-e md:border-border md:bg-surface">
          <nav
            id="role-navigation"
            aria-label={t("roleNavigation.label")}
            className={`${isNavigationOpen ? "block" : "hidden"} fixed inset-x-0 top-16 z-[60] max-h-[calc(100vh-4rem)] overflow-y-auto px-4 py-3 shadow-xl sm:px-6 md:sticky md:inset-x-auto md:top-[72px] md:z-auto md:block md:max-h-[calc(100vh-72px)] md:px-0 md:py-0 md:shadow-none`}
          >
            <ul className="space-y-1 rounded-xl border border-border bg-surface p-3 md:space-y-1 md:rounded-none md:border-0 md:bg-transparent md:px-3 md:py-5">
              {navigationItems.map((item) => {
                const label = t(item.label);

                return (
                  <li key={item.label}>
                    <NavLink
                      to={item.href}
                      end
                      onClick={() => setIsNavigationOpen(false)}
                      className={({ isActive }) => `flex min-h-11 items-center rounded-lg px-3 py-2 text-start text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        isActive
                          ? "bg-primary text-white"
                          : "text-text-secondary hover:bg-background hover:text-text-primary"
                      }`}
                    >
                      {label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>
        <main id="main-content" tabIndex={-1} className={`${mainClassName || ""} min-w-0 flex-1 focus:outline-none px-4 pt-6 sm:px-6 lg:px-8 ${role === "PATIENT" ? "pb-28" : "pb-10"}`}>{children}</main>
      </div>
    </div>
  );
}

export default RoleLayout;
