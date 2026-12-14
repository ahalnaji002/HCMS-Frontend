// Shared by the notifications page and the header bell.

export function isRead(notification) {
  return notification.is_read === true || notification.is_read === 1 || notification.is_read === "1";
}

// The server stores English text. When it also sends the event, build the
// text in the reader's language; otherwise show what the server sent.
export function notificationText(t, notification) {
  const { event, event_status: status, reference_id: id } = notification;
  if (!event || !t(`notifications.events.${event}.title`, { defaultValue: "" })) {
    return { title: notification.title, message: notification.message };
  }
  const values = { id, status: status ? t(`notifications.statuses.${status}`, { defaultValue: status }) : "" };
  return {
    title: t(`notifications.events.${event}.title`, values),
    message: t(`notifications.events.${event}.message`, values),
  };
}

// Where a notification leads for each role. List pages get "?highlight=<id>"
// so the page scrolls to the item and outlines it (useHighlightFromUrl).
// Anything without a better page opens the role's notifications page.
const highlight = (path) => (id) => `${path}?highlight=${id}`;

const LINKS = {
  EMERGENCY_ALERT: {
    PATIENT: highlight("/patient/emergency-alerts"),
    DOCTOR: highlight("/doctor/emergency-alerts"),
    ADMIN: highlight("/admin/emergency-alerts"),
  },
  TREATMENT_PLAN: { PATIENT: highlight("/patient/treatment-plans"), DOCTOR: "/doctor/patients" },
  ASSISTANCE_REQUEST: {
    PATIENT: highlight("/patient/assistance-requests"),
    DOCTOR: highlight("/doctor/assistance-requests"),
    NGO: (id) => `/ngo/assistance-requests/${id}`,
    ADMIN: highlight("/admin/assistance-requests"),
  },
  REMINDER: { PATIENT: highlight("/patient/reminders") },
  DOCTOR_PATIENT_ASSIGNMENT: { PATIENT: "/patient", DOCTOR: "/doctor/patients" },
  PATIENT_INTAKE: { ADMIN: highlight("/admin/patient-intakes") },
  JOIN_REQUEST: { ADMIN: highlight("/admin/join-requests") },
  // A conversation is named by the other participant's user id.
  CONVERSATION: {
    PATIENT: (id) => `/patient/messages?with=${id}`,
    DOCTOR: (id) => `/doctor/messages?with=${id}`,
  },
};

export function notificationLink(role, notification) {
  const target = LINKS[notification.reference_type]?.[role];
  if (typeof target === "function") return target(notification.reference_id);
  return target || `/${role.toLowerCase()}/notifications`;
}

// The page and the bell keep each other current: whoever marks something
// read announces it, and the other one reloads.
export const NOTIFICATIONS_CHANGED_EVENT = "hcms:notifications-changed";

export function announceNotificationsChanged(source) {
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT, { detail: { source } }));
}

// How often the bell refreshes the unread count while the tab is visible. A
// hidden tab does not poll; it refreshes as soon as it is shown again.
export const BELL_POLL_MS = 30000;
