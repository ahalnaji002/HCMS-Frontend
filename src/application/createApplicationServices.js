import { isUserRole } from "@/domain/auth/roles";

function execute(repositoryOperation) {
  return (...args) => repositoryOperation(...args).then((response) => response.data);
}

export function createApplicationServices(repositories) {
  const { admin, adminReports, auth, dashboard, doctorWorkspace, ngoWorkspace, patientIntake, patientWorkspace, profile, publicEmergency, messaging, notifications, reminders, session } = repositories;

  return {
    session,
    auth: {
      login: execute(auth.login),
      logout: execute(auth.logout),
      getCurrentUser: execute(auth.getCurrentUser),
      registerPatient: execute(auth.registerPatient),
      registerDoctor: execute(auth.registerDoctor),
      registerNgo: execute(auth.registerNgo),
    },
    patientIntake: {
      getPatientIntake: execute(patientIntake.getPatientIntake),
      submitPatientIntake: execute(patientIntake.submitPatientIntake),
      updatePatientIntake: execute(patientIntake.updatePatientIntake),
    },
    profile: {
      getOwnProfile: execute(profile.getOwnProfile),
      updateOwnProfile: execute(profile.updateOwnProfile),
      changeOwnPassword: execute(profile.changeOwnPassword),
    },
    patientWorkspace: {
      getOwnMedicalRecord: execute(patientWorkspace.getOwnMedicalRecord),
      listOwnTreatmentPlans: execute(patientWorkspace.listOwnTreatmentPlans),
      getOwnTreatmentPlan: execute(patientWorkspace.getOwnTreatmentPlan),
      listOwnTreatmentPlanMedications: execute(patientWorkspace.listOwnTreatmentPlanMedications),
      listOwnTreatmentPlanAppointments: execute(patientWorkspace.listOwnTreatmentPlanAppointments),
      getPatientAlerts: execute(patientWorkspace.getPatientAlerts),
      createPatientAlert: execute(patientWorkspace.createPatientAlert),
      cancelPatientAlert: execute(patientWorkspace.cancelPatientAlert),
      listPatientAssistanceRequests: execute(patientWorkspace.listPatientAssistanceRequests),
      listPatientAssistanceRequestResources: execute(patientWorkspace.listPatientAssistanceRequestResources),
      getPatientAssignments: execute(patientWorkspace.getPatientAssignments),
      listOwnDiagnoses: execute(patientWorkspace.listOwnDiagnoses),
      listPatientIntakeCorrectionRequests: execute(patientWorkspace.listPatientIntakeCorrectionRequests),
      createPatientIntakeCorrectionRequest: execute(patientWorkspace.createPatientIntakeCorrectionRequest),
    },
    doctorWorkspace: {
      listAssignedPatients: execute(doctorWorkspace.listAssignedPatients),
      getAssignedPatientIntake: execute(doctorWorkspace.getAssignedPatientIntake),
      listOwnPatientNotes: execute(doctorWorkspace.listOwnPatientNotes),
      listPatientDiagnoses: execute(doctorWorkspace.listPatientDiagnoses),
      createPatientDiagnosis: execute(doctorWorkspace.createPatientDiagnosis),
      getPatientMedicalRecord: execute(doctorWorkspace.getPatientMedicalRecord),
      createPatientMedicalRecord: execute(doctorWorkspace.createPatientMedicalRecord),
      updatePatientMedicalRecord: execute(doctorWorkspace.updatePatientMedicalRecord),
      createPatientMedicalNote: execute(doctorWorkspace.createPatientMedicalNote),
      createPatientAssistanceRequest: execute(doctorWorkspace.createPatientAssistanceRequest),
      listSubmittedAssistanceRequests: execute(doctorWorkspace.listSubmittedAssistanceRequests),
      listSubmittedAssistanceRequestResources: execute(doctorWorkspace.listSubmittedAssistanceRequestResources),
      getPatientProgress: execute(doctorWorkspace.getPatientProgress),
      listPatientTreatmentPlans: execute(doctorWorkspace.listPatientTreatmentPlans),
      getPatientTreatmentPlan: execute(doctorWorkspace.getPatientTreatmentPlan),
      createPatientTreatmentPlan: execute(doctorWorkspace.createPatientTreatmentPlan),
      updatePatientTreatmentPlan: execute(doctorWorkspace.updatePatientTreatmentPlan),
      listTreatmentPlanMedications: execute(doctorWorkspace.listTreatmentPlanMedications),
      getTreatmentPlanMedication: execute(doctorWorkspace.getTreatmentPlanMedication),
      createTreatmentPlanMedication: execute(doctorWorkspace.createTreatmentPlanMedication),
      updateTreatmentPlanMedication: execute(doctorWorkspace.updateTreatmentPlanMedication),
      deleteTreatmentPlanMedication: execute(doctorWorkspace.deleteTreatmentPlanMedication),
      listTreatmentPlanAppointments: execute(doctorWorkspace.listTreatmentPlanAppointments),
      getTreatmentPlanAppointment: execute(doctorWorkspace.getTreatmentPlanAppointment),
      createTreatmentPlanAppointment: execute(doctorWorkspace.createTreatmentPlanAppointment),
      updateTreatmentPlanAppointment: execute(doctorWorkspace.updateTreatmentPlanAppointment),
      deleteTreatmentPlanAppointment: execute(doctorWorkspace.deleteTreatmentPlanAppointment),
      listAssignedEmergencyAlerts: execute(doctorWorkspace.listAssignedEmergencyAlerts),
      updateEmergencyAlertStatus: execute(doctorWorkspace.updateEmergencyAlertStatus),
    },
    ngoWorkspace: {
      listAssistanceRequests: execute(ngoWorkspace.listAssistanceRequests),
      getAssistanceRequest: execute(ngoWorkspace.getAssistanceRequest),
      listAssistanceRequestResources: execute(ngoWorkspace.listAssistanceRequestResources),
      updateAssistanceRequestStatus: execute(ngoWorkspace.updateAssistanceRequestStatus),
      createResourceAllocation: execute(ngoWorkspace.createResourceAllocation),
      updateResourceAllocation: execute(ngoWorkspace.updateResourceAllocation),
      deleteResourceAllocation: execute(ngoWorkspace.deleteResourceAllocation),
    },
    messaging: {
      listConversations: execute(messaging.listConversations),
      getConversationHistory: execute(messaging.getConversationHistory),
      sendMessage: execute(messaging.sendMessage),
      markMessageRead: execute(messaging.markMessageRead),
      listMessageContacts: execute(messaging.listMessageContacts),
    },
    notifications: {
      listNotifications: execute(notifications.listNotifications),
      getUnreadNotificationCount: execute(notifications.getUnreadNotificationCount),
      markNotificationRead: execute(notifications.markNotificationRead),
      markAllNotificationsRead: execute(notifications.markAllNotificationsRead),
    },
    publicEmergency: {
      createAlert: execute(publicEmergency.createPublicEmergencyAlert),
    },
    reminders: {
      listOwnReminders: execute(reminders.listOwnReminders),
      createOwnReminder: execute(reminders.createOwnReminder),
      cancelOwnReminder: execute(reminders.cancelOwnReminder),
    },
    admin: {
      listJoinRequests: execute(admin.listJoinRequests),
      getJoinRequest: execute(admin.getJoinRequest),
      approveJoinRequest: execute(admin.approveJoinRequest),
      rejectJoinRequest: execute(admin.rejectJoinRequest),
      listPatientIntakes: execute(admin.listPatientIntakes),
      listActiveDoctors: execute(admin.listActiveDoctors),
      listAdminEmergencyAlerts: execute(admin.listAdminEmergencyAlerts),
      assignDoctorToEmergencyAlert: execute(admin.assignDoctorToEmergencyAlert),
      updateDoctorWorkload: execute(admin.updateDoctorWorkload),
      startPatientIntakeReview: execute(admin.startPatientIntakeReview),
      assignDoctorToPatient: execute(admin.assignDoctorToPatient),
      listDoctorPatientAssignments: execute(admin.listDoctorPatientAssignments),
      updateDoctorPatientAssignmentStatus: execute(admin.updateDoctorPatientAssignmentStatus),
      listIntakeCorrectionRequests: execute(admin.listIntakeCorrectionRequests),
      resolveIntakeCorrectionRequest: execute(admin.resolveIntakeCorrectionRequest),
      listSystemSettings: execute(admin.listSystemSettings),
      updateSystemSetting: execute(admin.updateSystemSetting),
      listUsers: execute(admin.listUsers),
      updateUserStatus: execute(admin.updateUserStatus),
      listNgos: execute(admin.listNgos),
      listAdminAssistanceRequests: execute(admin.listAdminAssistanceRequests),
      assignNgoToAssistanceRequest: execute(admin.assignNgoToAssistanceRequest),
      listActivityLogs: execute(admin.listActivityLogs),
    },
    adminReports: {
      getPatientReport: execute(adminReports.getPatientReport),
      getTreatmentPlanReport: execute(adminReports.getTreatmentPlanReport),
      getAssistanceRequestReport: execute(adminReports.getAssistanceRequestReport),
    },
    dashboard: {
      getRoleDashboard(role) {
        if (!isUserRole(role)) throw new Error(`Unsupported dashboard role: ${role}`);
        return execute(dashboard.getRoleDashboard)(role);
      },
    },
  };
}
