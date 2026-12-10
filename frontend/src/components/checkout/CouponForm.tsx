import { useId, useState, type FormEvent, type Ref } from 'react';

import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MAX_COUPON_CODE_LENGTH } from '@/lib/limits';

type CouponFormProps = {
  appliedCoupon?: string;
  onApply: (code: string) => void;
  onRemove: () => void;
  error?: string;
  inputRef: Ref<HTMLInputElement>;
};

/** `couponInput` is what's typed; the applied coupon (what's sent) lives in the quote hook. */
export const CouponForm = ({
  appliedCoupon,
  onApply,
  onRemove,
  error,
  inputRef,
}: CouponFormProps) => {
  const inputId = useId();
  const errorId = useId();
  const [couponInput, setCouponInput] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = couponInput.trim();
    if (code) onApply(code);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Field data-invalid={error !== undefined}>
        <FieldLabel htmlFor={inputId}>Coupon code</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input
            ref={inputRef}
            id={inputId}
            value={couponInput}
            onChange={(event) => setCouponInput(event.target.value)}
            autoComplete="off"
            required
            maxLength={MAX_COUPON_CODE_LENGTH}
            aria-invalid={error !== undefined}
            aria-describedby={error ? errorId : undefined}
            className="max-w-48 uppercase"
          />
          <Button type="submit" variant="outline">
            Apply
          </Button>
          {appliedCoupon !== undefined && (
            <Button type="button" variant="ghost" onClick={onRemove}>
              Remove coupon
            </Button>
          )}
        </div>
        <FieldError id={errorId}>{error}</FieldError>
      </Field>
    </form>
  );
};
