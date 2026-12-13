import { useState } from "react";
import { Button, Field, cx } from "@/presentation/components/ui";

function EyeIcon({ crossed }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M4 4l16 16" />}
    </svg>
  );
}

// Password input with its own show/hide toggle. The toggle keeps one label and
// reports its state through aria-pressed.
function PasswordField({ label, toggleLabel, hint, error, ...props }) {
  const [shown, setShown] = useState(false);

  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <div className="flex items-center gap-2">
          {/* Passwords are typed left to right in both languages. */}
          <input {...control} {...props} type={shown ? "text" : "password"} dir="ltr" className={cx(control.className, "min-w-0 flex-1")} />
          <Button variant="secondary" className="shrink-0" onClick={() => setShown((value) => !value)} aria-label={toggleLabel} aria-pressed={shown}>
            <EyeIcon crossed={shown} />
          </Button>
        </div>
      )}
    </Field>
  );
}

export default PasswordField;
