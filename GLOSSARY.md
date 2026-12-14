# HCMS Frontend

The language of the Healthcare Conflict Management System as its users meet it.

## Assistance

**Assistance request**:
A doctor's request, on a patient's behalf, for humanitarian or medical support from an organisation.
_Avoid_: aid ticket, support request

**Submitting doctor**:
The doctor who made a given assistance request. Being the patient's doctor now does not make someone its submitting doctor.
_Avoid_: the patient's doctor, assigned doctor

## Accounts

**Profile**:
The signed-in user's own account information. Every role has one; only patients and doctors may change theirs.
_Avoid_: account page, settings

**Change password**:
A signed-in user who knows their current password chooses a new one.
_Avoid_: reset password

**Password reset**:
Regaining access after forgetting the password. Not part of the system.
_Avoid_: change password, password recovery

## Sessions

**Session**:
One signed-in use of an account on one browser or device, from login until it expires or is ended. All tabs of that browser share it. A user may have several at once.
_Avoid_: login (that is the act that starts a Session)

**Log out**:
The user ends their current Session themselves. It signs out every tab of that browser; Sessions elsewhere stay.
_Avoid_: session expired, sign out everywhere
