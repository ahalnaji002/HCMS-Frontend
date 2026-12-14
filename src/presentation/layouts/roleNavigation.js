// Sidebar entries per role. Only items with `available: true` are shown, and
// the profile entry stays last.
// Entries without it are planned screens (mostly Sprint 10): when a screen is
// built, add its route and set `available: true` with its `href` here.
const roleNavigation = {
  PATIENT: [
    { label: "roleNavigation.patient.home", href: "/patient", available: true },
    { label: "roleNavigation.patient.intake", href: "/patient/health-information", available: true },
    { label: "roleNavigation.patient.medicalRecords", href: "/patient/medical-record", available: true },
    { label: "roleNavigation.patient.treatmentPlans", href: "/patient/treatment-plans", available: true },
    { label: "roleNavigation.patient.medicationsAppointments", href: "/patient/medications-appointments", available: true },
    { label: "roleNavigation.patient.emergencyAlerts", href: "/patient/emergency-alerts", available: true },
    { label: "roleNavigation.patient.assistanceRequests", href: "/patient/assistance-requests", available: true },
    { label: "roleNavigation.patient.messages", href: "/patient/messages", available: true },
    { label: "roleNavigation.patient.reminders", href: "/patient/reminders", available: true },
    { label: "roleNavigation.patient.notifications", href: "/patient/notifications", available: true },
    { label: "roleNavigation.patient.profile", href: "/patient/profile", available: true },
  ],
  DOCTOR: [
    { label: "roleNavigation.doctor.home", href: "/doctor", available: true },
    { label: "roleNavigation.doctor.patients", href: "/doctor/patients", available: true },
    { label: "roleNavigation.doctor.emergencyAlerts", href: "/doctor/emergency-alerts", available: true },
    { label: "roleNavigation.doctor.assistanceRequests", href: "/doctor/assistance-requests", available: true },
    { label: "roleNavigation.doctor.messages", href: "/doctor/messages", available: true },
    { label: "roleNavigation.doctor.notifications", href: "/doctor/notifications", available: true },
    { label: "roleNavigation.doctor.profile", href: "/doctor/profile", available: true },
  ],
  NGO: [
    { label: "roleNavigation.ngo.home", href: "/ngo", available: true },
    { label: "roleNavigation.ngo.assistanceRequests", href: "/ngo/assistance-requests", available: true },
    { label: "roleNavigation.ngo.resources" },
    { label: "roleNavigation.ngo.notifications", href: "/ngo/notifications", available: true },
    { label: "roleNavigation.ngo.profile", href: "/ngo/profile", available: true },
  ],
  ADMIN: [
    { label: "roleNavigation.admin.home", href: "/admin", available: true },
    { label: "roleNavigation.admin.emergencyAlerts", href: "/admin/emergency-alerts", available: true },
    { label: "roleNavigation.admin.patientIntakes", href: "/admin/patient-intakes", available: true },
    { label: "roleNavigation.admin.assignments", href: "/admin/assignments", available: true },
    { label: "roleNavigation.admin.doctorWorkload", href: "/admin/doctor-workload", available: true },
    { label: "roleNavigation.admin.joinRequests", href: "/admin/join-requests", available: true },
    { label: "roleNavigation.admin.support", href: "/admin/support", available: true },
    { label: "roleNavigation.admin.userManagement", href: "/admin/users", available: true },
    { label: "roleNavigation.admin.assistanceRequests", href: "/admin/assistance-requests", available: true },
    { label: "roleNavigation.admin.reports", href: "/admin/reports", available: true },
    { label: "roleNavigation.admin.activityLogs", href: "/admin/activity-logs", available: true },
    { label: "roleNavigation.admin.settings", href: "/admin/settings", available: true },
    { label: "roleNavigation.admin.notifications", href: "/admin/notifications", available: true },
    { label: "roleNavigation.admin.profile", href: "/admin/profile", available: true },
  ],
};

export default roleNavigation;
