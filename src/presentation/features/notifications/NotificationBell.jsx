import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";
import {
  BELL_POLL_MS, NOTIFICATIONS_CHANGED_EVENT, announceNotificationsChanged, isRead, notificationLink, notificationText,
} from "./notificationHelpers";

const PREVIEW_SIZE = 5;

function formatCount(count) {
  return count > 99 ? "99+" : String(count);
}

/**
 * Header bell for every signed-in role: unread badge, kept current by polling,
 * and a panel with the latest notifications. Opening one marks it read and
 * goes to the page it is about (an emergency alert opens the alerts page).
 */
function NotificationBell({ role }) {
  const { t } = useTranslation();
  const { dateTime } = useFormatDate();
  const navigate = useNavigate();
  const { notifications } = useApplicationServices();
  const [unread, setUnread] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [preview, setPreview] = useState({ loading: false, error: false, items: [] });
  const [busy, setBusy] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const previousUnread = useRef(null);

  const refreshCount = useCallback(() => {
    notifications.getUnreadNotificationCount()
      .then((response) => {
        const count = Number(response?.data?.unread_count ?? 0);
        // Tell screen-reader users when something new arrives, not on first load.
        if (previousUnread.current !== null && count > previousUnread.current) {
          setAnnouncement(t("notifications.bell.newArrived"));
        }
        previousUnread.current = count;
        setUnread(count);
      })
      .catch(() => {});
  }, [notifications, t]);

  const loadPreview = useCallback(() => {
    setPreview((current) => ({ ...current, loading: true, error: false }));
    notifications.listNotifications({ page: 1, limit: PREVIEW_SIZE })
      .then((response) => setPreview({ loading: false, error: false, items: response?.data?.notifications ?? [] }))
      .catch(() => setPreview({ loading: false, error: true, items: [] }));
  }, [notifications]);

  // Poll while visible; refresh when the tab comes back or the page marks
  // notifications read.
  useEffect(() => {
    refreshCount();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshCount();
    }, BELL_POLL_MS);
    function onVisible() {
      if (document.visibilityState === "visible") refreshCount();
    }
    function onChanged(event) {
      if (event.detail?.source !== "bell") refreshCount();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [refreshCount]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function close(event) {
      if (event.type === "keydown") {
        if (event.key !== "Escape") return;
        setIsOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (containerRef.current?.contains(event.target)) return;
      setIsOpen(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  function toggle() {
    if (!isOpen) {
      loadPreview();
      refreshCount();
    }
    setIsOpen((open) => !open);
  }

  async function openNotification(notification) {
    setIsOpen(false);
    if (!isRead(notification)) {
      try {
        await notifications.markNotificationRead(notification.id);
        setUnread((count) => Math.max(0, (count ?? 1) - 1));
        previousUnread.current = Math.max(0, (previousUnread.current ?? 1) - 1);
        announceNotificationsChanged("bell");
      } catch {
        // Still open the page; the badge corrects itself on the next refresh.
      }
    }
    navigate(notificationLink(role, notification));
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await notifications.markAllNotificationsRead();
      setUnread(0);
      previousUnread.current = 0;
      setPreview((current) => ({ ...current, items: current.items.map((item) => ({ ...item, is_read: true })) }));
      announceNotificationsChanged("bell");
    } catch {
      setPreview((current) => ({ ...current, error: true }));
    } finally {
      setBusy(false);
    }
  }

  const count = unread ?? 0;
  const label = count > 0
    ? t("notifications.bell.labelWithCount", { count })
    : t("notifications.bell.label");

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls="notification-panel"
        onClick={toggle}
        className="relative inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text-secondary transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold leading-none text-white ring-2 ring-surface"
            aria-hidden="true"
          >
            {formatCount(count)}
          </span>
        )}
      </button>
      <p className="sr-only" aria-live="polite">{announcement}</p>

      {/* Pinned to the header's end edge below xl, so it never runs off a
          narrow screen; under the bell itself on wide screens. */}
      {isOpen && (
        <div
          id="notification-panel"
          role="region"
          aria-label={t("notifications.bell.title")}
          className="fixed inset-x-4 top-16 z-[60] rounded-xl border border-border bg-surface shadow-xl sm:inset-x-auto sm:end-4 sm:w-96 md:top-[72px] xl:absolute xl:end-0 xl:top-full xl:mt-2"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="text-sm font-bold">{t("notifications.bell.title")}</h2>
            <button
              type="button"
              onClick={markAllRead}
              disabled={busy || count === 0}
              className="min-h-9 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:text-text-secondary disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t("notifications.markAllRead")}
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {preview.loading && preview.items.length === 0 ? (
              <p role="status" className="px-4 py-6 text-center text-sm text-text-secondary">{t("notifications.loading")}</p>
            ) : preview.error ? (
              <div className="px-4 py-6 text-center text-sm">
                <p role="alert" className="text-danger">{t("notifications.bell.loadError")}</p>
                <button type="button" onClick={loadPreview} className="mt-2 font-semibold text-primary underline underline-offset-4">{t("notifications.retry")}</button>
              </div>
            ) : preview.items.length === 0 ? (
              <p role="status" className="px-4 py-6 text-center text-sm text-text-secondary">{t("notifications.empty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {preview.items.map((notification) => {
                  const read = isRead(notification);
                  const text = notificationText(t, notification);
                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => openNotification(notification)}
                        className={`flex w-full gap-3 px-4 py-3 text-start transition hover:bg-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${read ? "" : "bg-primary/5"}`}
                      >
                        <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${read ? "bg-transparent" : "bg-primary"}`} />
                        <span className="min-w-0">
                          <span className={`block text-sm ${read ? "font-medium" : "font-bold"}`}>
                            {text.title}
                            {!read && <span className="sr-only"> ({t("notifications.unread")})</span>}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-text-secondary">{text.message}</span>
                          <span className="mt-1 block text-[11px] text-text-secondary">{dateTime(notification.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="border-t border-border p-2">
            <Link
              to={`/${role.toLowerCase()}/notifications`}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t("notifications.bell.viewAll")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
