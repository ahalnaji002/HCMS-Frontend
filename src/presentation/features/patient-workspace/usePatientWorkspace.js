import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { hasChanges } from "@/presentation/utils/hasChanges";
import { FULL_NAME_MAX, isValidPhone } from "@/domain/profile/profileRules";
import { useToast } from "@/presentation/components/ui";
import { useAuth } from "@/presentation/context/useAuth";

const EMPTY_FORM = {
  current_problem: "",
  symptoms: "",
  symptom_onset: "",
  chronic_conditions_answer: "UNKNOWN",
  chronic_conditions_details: "",
  medications_answer: "UNKNOWN",
  medications_details: "",
  allergies_answer: "UNKNOWN",
  allergies_details: "",
  additional_information: "",
};

const EMPTY_PROFILE_FORM = {
  full_name: "",
  phone: "",
  date_of_birth: "",
  gender: "",
  address: "",
};

function profileFormFrom(profile) {
  return {
    full_name: profile.full_name || "",
    phone: profile.phone || "",
    date_of_birth: profile.date_of_birth || "",
    gender: profile.gender || "",
    address: profile.address || "",
  };
}

function requestErrorMessage(error, t, fallback) {
  const status = error.response?.status;
  if (status === 403) return t("patientWorkspace.errors.forbidden");
  if (status >= 500) return t("patientWorkspace.errors.server");
  if (!error.response) return t("patientWorkspace.errors.network");
  return t(fallback);
}

function requestErrorKey(error, fallback) {
  const status = error.response?.status;
  if (status === 403) return "patientWorkspace.errors.forbidden";
  if (status >= 500) return "patientWorkspace.errors.server";
  if (!error.response) return "patientWorkspace.errors.network";
  return fallback;
}

function isValidDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function localToday() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function validateProfile(form, t) {
  const errors = {};
  if (!form.full_name.trim()) errors.full_name = t("patientWorkspace.profileValidation.nameRequired");
  else if (form.full_name.trim().length > FULL_NAME_MAX) errors.full_name = t("patientWorkspace.profileValidation.nameTooLong");
  if (form.phone && !isValidPhone(form.phone)) errors.phone = t("patientWorkspace.profileValidation.phone");
  if (!isValidDateOnly(form.date_of_birth)) errors.date_of_birth = t("patientWorkspace.profileValidation.date");
  else if (form.date_of_birth > localToday()) errors.date_of_birth = t("patientWorkspace.profileValidation.futureDate");
  if (!["MALE", "FEMALE"].includes(form.gender)) errors.gender = t("patientWorkspace.profileValidation.gender");
  if (form.address.length > 255) errors.address = t("patientWorkspace.profileValidation.address");
  return errors;
}

function serverProfileFieldErrors(error, t) {
  const serverErrors = error.response?.data?.errors;
  if (!serverErrors || typeof serverErrors !== "object") return {};
  return Object.fromEntries(Object.keys(EMPTY_PROFILE_FORM)
    .filter((field) => Object.prototype.hasOwnProperty.call(serverErrors, field))
    .map((field) => [field, t("patientWorkspace.profileValidation.serverField")]));
}

function formFromIntake(intake) {
  return Object.fromEntries(
    Object.keys(EMPTY_FORM).map((field) => [field, intake[field] ?? EMPTY_FORM[field]]),
  );
}

// What an intake says: details of an answer other than YES do not count.
function intakeContent(form) {
  const content = { ...form };
  for (const name of ["chronic_conditions", "medications", "allergies"]) {
    if (content[`${name}_answer`] !== "YES") content[`${name}_details`] = "";
  }
  return content;
}

export default function usePatientWorkspace() {
  const { t } = useTranslation();
  const { patientIntake, patientWorkspace, profile: profileService } = useApplicationServices();
  // Results of actions go to the shared toast; failed loads stay in their
  // section with a retry; the emergency dialog keeps its own messages.
  const toast = useToast();
  const { updateUser } = useAuth();
  const [intake, setIntake] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileForm, setProfileForm] = useState(EMPTY_PROFILE_FORM);
  const [profileFieldErrors, setProfileFieldErrors] = useState({});
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [medicalRecord, setMedicalRecord] = useState(null);
  const [medicalRecordLoading, setMedicalRecordLoading] = useState(true);
  const [medicalRecordAbsent, setMedicalRecordAbsent] = useState(false);
  const [medicalRecordError, setMedicalRecordError] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState("");
  const [cancellingAlertId, setCancellingAlertId] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");
  const [diagnoses, setDiagnoses] = useState([]);
  const [diagnosesLoading, setDiagnosesLoading] = useState(true);
  const [diagnosesError, setDiagnosesError] = useState("");
  const [alertForm, setAlertForm] = useState({ phone: "", location: "", description: "" });
  const [alertNotice, setAlertNotice] = useState("");
  const [alertError, setAlertError] = useState("");
  const [isAlertSubmitting, setIsAlertSubmitting] = useState(false);
  const [isAlertDialogOpen, setIsAlertDialogOpen] = useState(false);
  const [correctionRequests, setCorrectionRequests] = useState([]);
  const [correctionMessage, setCorrectionMessage] = useState("");
  const [isCorrectionSubmitting, setIsCorrectionSubmitting] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const response = await profileService.getOwnProfile();
      setProfile(response.data.profile);
      setProfileForm(profileFormFrom(response.data.profile));
    } catch (requestError) {
      if (requestError.response?.status === 403) {
        setProfile(null);
        setProfileForm(EMPTY_PROFILE_FORM);
      }
      setProfileError(requestErrorMessage(requestError, t, "patientWorkspace.profileError"));
    } finally {
      setProfileLoading(false);
    }
  }, [profileService, t]);

  const loadMedicalRecord = useCallback(async () => {
    try {
      const response = await patientWorkspace.getOwnMedicalRecord();
      setMedicalRecord(response.data.medical_record);
      setMedicalRecordAbsent(false);
      setMedicalRecordError("");
    } catch (requestError) {
      setMedicalRecord(null);
      if (requestError.response?.status === 404) {
        setMedicalRecordAbsent(true);
        setMedicalRecordError("");
      } else {
        setMedicalRecordAbsent(false);
        setMedicalRecordError(requestErrorMessage(requestError, t, "patientWorkspace.medicalRecord.errors.generic"));
      }
    } finally {
      setMedicalRecordLoading(false);
    }
  }, [patientWorkspace, t]);

  const loadAlerts = useCallback(async () => {
    try {
      const response = await patientWorkspace.getPatientAlerts();
      setAlerts(response.data.emergency_alerts);
    } catch (requestError) {
      setAlerts([]);
      setAlertsError(requestErrorMessage(requestError, t, "patientWorkspace.alertLoadError"));
    } finally {
      setAlertsLoading(false);
    }
  }, [patientWorkspace, t]);

  const loadAssignments = useCallback(async () => {
    try {
      const response = await patientWorkspace.getPatientAssignments();
      setAssignments(response.data.assignments);
    } catch (requestError) {
      setAssignments([]);
      setAssignmentsError(requestErrorMessage(requestError, t, "patientWorkspace.assignmentsError"));
    } finally {
      setAssignmentsLoading(false);
    }
  }, [patientWorkspace, t]);

  const loadDiagnoses = useCallback(async () => {
    try {
      const response = await patientWorkspace.listOwnDiagnoses();
      setDiagnoses(response.data.diagnoses);
    } catch (requestError) {
      setDiagnoses([]);
      setDiagnosesError(requestErrorMessage(requestError, t, "patientWorkspace.diagnosesError"));
    } finally {
      setDiagnosesLoading(false);
    }
  }, [patientWorkspace, t]);

  useEffect(() => {
    let active = true;
    patientIntake.getPatientIntake()
      .then((response) => {
        if (!active) return;
        const savedIntake = response.data.intake;
        setIntake(savedIntake);
        if (!savedIntake) return;

        setForm(formFromIntake(savedIntake));
        if (["UNDER_REVIEW", "DOCTOR_ASSIGNED"].includes(savedIntake.status)) {
          patientWorkspace.listPatientIntakeCorrectionRequests()
            .then((response) => active && setCorrectionRequests(response.data.requests))
            .catch(() => {});
        }
        if (savedIntake.status === "DOCTOR_ASSIGNED") {
          loadAssignments();
          loadDiagnoses();
        }
      })
      .catch(() => {
        if (active) setError(t("patientWorkspace.loadError"));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [loadAssignments, loadDiagnoses, patientIntake, patientWorkspace, t]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      loadProfile();
      loadAlerts();
      loadMedicalRecord();
    });
    return () => { active = false; };
  }, [loadAlerts, loadMedicalRecord, loadProfile]);

  function updateProfileField(event) {
    const { name, value } = event.target;
    setProfileForm((current) => ({ ...current, [name]: value }));
    setProfileFieldErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors[name];
      return nextErrors;
    });
  }

  function retryProfile() {
    setProfileLoading(true);
    setProfileError("");
    loadProfile();
  }

  function retryAlerts() {
    setAlertsLoading(true);
    setAlertsError("");
    loadAlerts();
  }

  function retryMedicalRecord() {
    setMedicalRecordLoading(true);
    setMedicalRecordAbsent(false);
    setMedicalRecordError("");
    loadMedicalRecord();
  }

  function retryAssignments() {
    setAssignmentsLoading(true);
    setAssignmentsError("");
    loadAssignments();
  }

  function retryDiagnoses() {
    setDiagnosesLoading(true);
    setDiagnosesError("");
    loadDiagnoses();
  }

  function cancelProfileEdit() {
    if (profile) setProfileForm(profileFormFrom(profile));
    setProfileFieldErrors({});
    setProfileError("");
    setProfileEditing(false);
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    const validationErrors = validateProfile(profileForm, t);
    setProfileFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length) return;

    setProfileSaving(true);
    const payload = {
      full_name: profileForm.full_name.trim(),
      phone: profileForm.phone.trim() || null,
      date_of_birth: profileForm.date_of_birth,
      gender: profileForm.gender,
      address: profileForm.address.trim() || null,
    };
    try {
      const response = await profileService.updateOwnProfile(payload);
      const updatedProfile = response.data.profile;
      setProfile(updatedProfile);
      setProfileForm(profileFormFrom(updatedProfile));
      setProfileEditing(false);
      updateUser({ full_name: updatedProfile.full_name });
      setProfileFieldErrors({});
      toast.success({ key: "patientWorkspace.profileSaved" });
    } catch (requestError) {
      if (requestError.response?.status === 403) {
        setProfile(null);
        setProfileForm(EMPTY_PROFILE_FORM);
        setProfileEditing(false);
      }
      toast.error({ key: requestErrorKey(requestError, "patientWorkspace.profileSaveError") });
      setProfileFieldErrors(serverProfileFieldErrors(requestError, t));
    } finally {
      setProfileSaving(false);
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSaving(true);
    try {
      const request = intake ? patientIntake.updatePatientIntake : patientIntake.submitPatientIntake;
      const response = await request(form);
      setIntake(response.data.intake);
      setForm(formFromIntake(response.data.intake));
      toast.success({ key: intake ? "patientWorkspace.updated" : "patientWorkspace.submitted" });
    } catch (requestError) {
      toast.error({ key: requestError.response?.status === 409 ? "patientWorkspace.lockedError" : "patientWorkspace.saveError" });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAlertSubmit(event) {
    event.preventDefault();
    setIsAlertSubmitting(true);
    setAlertError("");
    setAlertNotice("");
    try {
      const response = await patientWorkspace.createPatientAlert(alertForm);
      setAlerts((current) => [response.data.emergency_alert, ...current]);
      setAlertForm({ phone: profile?.phone || "", location: "", description: "" });
      setAlertNotice(t("patientWorkspace.alertSubmitted"));
    } catch {
      setAlertError(t("patientWorkspace.alertError"));
    } finally {
      setIsAlertSubmitting(false);
    }
  }

  async function handleCancelPatientAlert(alertId) {
    setCancellingAlertId(alertId);
    try {
      await patientWorkspace.cancelPatientAlert(alertId);
      toast.success({ key: "patientWorkspace.alertCancelled" });
      await loadAlerts();
    } catch (requestError) {
      const status = requestError.response?.status;
      if (status === 400 || status === 409) {
        toast.error({ key: "patientWorkspace.alertCancelConflict" });
        await loadAlerts();
      } else if (status === 403) {
        toast.error({ key: "patientWorkspace.errors.forbidden" });
      } else if (status >= 500 || !requestError.response) {
        toast.error({ key: "patientWorkspace.errors.server" });
      } else {
        toast.error({ key: "patientWorkspace.alertCancelError" });
      }
    } finally {
      setCancellingAlertId(null);
    }
  }

  // The emergency form is reachable from every scroll position through a
  // floating button; the phone number is pre-filled from the patient profile.
  function openAlertDialog() {
    setAlertError("");
    setAlertNotice("");
    setAlertForm((current) => ({ ...current, phone: current.phone || profile?.phone || "" }));
    setIsAlertDialogOpen(true);
  }

  function closeAlertDialog() {
    setIsAlertDialogOpen(false);
  }

  async function handleCorrectionSubmit(event) {
    event.preventDefault();
    setIsCorrectionSubmitting(true);
    try {
      const response = await patientWorkspace.createPatientIntakeCorrectionRequest(correctionMessage);
      setCorrectionRequests((current) => [response.data.request, ...current]);
      setCorrectionMessage("");
      toast.success({ key: "patientWorkspace.correctionSent" });
    } catch (requestError) {
      toast.error({ server: requestError.response?.data?.message, key: "patientWorkspace.correctionError" });
    } finally {
      setIsCorrectionSubmitting(false);
    }
  }

  const canEdit = !intake || intake.status === "SUBMITTED";
  const statusLabel = intake
    ? t(`patientWorkspace.status.${intake.status}`)
    : t("patientWorkspace.status.NOT_SUBMITTED");

  // A first submission always may be sent; an update only when it differs.
  const intakeChanged = !intake || hasChanges(intakeContent(form), intakeContent(formFromIntake(intake)));

  return {
    t, intake, form, isLoading, isSaving, error,
    profile, profileLoading, profileError, profileForm, profileFieldErrors,
    profileEditing, profileSaving, alerts, alertsLoading, alertsError,
    cancellingAlertId,
    medicalRecord, medicalRecordLoading, medicalRecordAbsent, medicalRecordError,
    assignments, assignmentsLoading, assignmentsError, diagnoses, diagnosesLoading, diagnosesError,
    alertForm, setAlertForm, alertNotice, alertError,
    isAlertSubmitting, isAlertDialogOpen, openAlertDialog, closeAlertDialog, correctionRequests, correctionMessage, setCorrectionMessage,
    isCorrectionSubmitting, canEdit, intakeChanged, statusLabel,
    updateField, handleSubmit, handleAlertSubmit, handleCancelPatientAlert, handleCorrectionSubmit,
    retryProfile, retryAlerts, retryAssignments, retryDiagnoses, retryMedicalRecord,
    updateProfileField, cancelProfileEdit, handleProfileSubmit, setProfileEditing,
  };
}
