// Rules for the editable account fields, shared by the patient and doctor
// profile forms. The backend enforces them too.
export const FULL_NAME_MAX = 150;

export function isValidPhone(phone) {
  return /^(059|056)\d{7}$/.test(phone.trim());
}
