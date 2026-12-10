import { useId, type FormEvent, type Ref } from 'react';

import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MAX_EMAIL_LENGTH } from '@/lib/limits';
import { useHydrated } from '@/stores/hydration';

type EmailFormProps = {
  onSubmit: (email: string) => void;
  error?: string;
  inputRef: Ref<HTMLInputElement>;
  submitLabel: string;
};

/**
 * Browser validation first (`type="email"`, `required`); the API's answer is shown in `error`.
 * Submit is disabled until hydrated: a native submit before React runs would be a
 * GET that puts the email in the URL. A disabled default button also blocks
 * implicit submission with Enter (HTML spec, "implicit submission").
 */
export const EmailForm = ({
  onSubmit,
  error,
  inputRef,
  submitLabel,
}: EmailFormProps) => {
  const hydrated = useHydrated();
  const inputId = useId();
  const errorId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    if (typeof email === 'string') onSubmit(email.trim());
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 sm:flex-row sm:items-start"
    >
      <Field data-invalid={error !== undefined} className="sm:max-w-sm">
        <FieldLabel htmlFor={inputId}>Email</FieldLabel>
        <Input
          ref={inputRef}
          id={inputId}
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={MAX_EMAIL_LENGTH}
          aria-invalid={error !== undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <FieldError id={errorId}>{error}</FieldError>
      </Field>
      {/* Lines the button up with the input, under the label. */}
      <Button type="submit" disabled={!hydrated} className="sm:mt-6">
        {submitLabel}
      </Button>
    </form>
  );
};
