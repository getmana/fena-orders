'use client';

import { Minus, Plus } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { clampQuantity, MAX_QUANTITY, MIN_QUANTITY } from '@/lib/limits';
import { useCartStore } from '@/stores/cart';

type QuantityControlProps = {
  productId: string;
  productName: string;
  quantity: number;
};

/** − / number input / +. Every change goes through the store, which clamps to 1–99. */
export const QuantityControl = ({
  productId,
  productName,
  quantity,
}: QuantityControlProps) => {
  const inputId = useId();
  const setQuantity = useCartStore((s) => s.setQuantity);
  // What the field shows while the customer types; null = show the stored quantity.
  const [draft, setDraft] = useState<string | null>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const typed = event.target.value;
    // An empty field isn't a quantity: keep it while typing, revert on blur.
    if (typed === '') {
      setDraft(typed);
      return;
    }
    const typedNumber = Number(typed);
    const clamped = clampQuantity(typedNumber);
    setQuantity(productId, clamped);
    setDraft(clamped === typedNumber ? typed : String(clamped));
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm text-muted-foreground">
        Quantity<span className="sr-only"> for {productName}</span>
      </label>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Decrease quantity of ${productName}`}
          // Stays focusable at the limit, so keyboard focus isn't lost to <body>.
          focusableWhenDisabled
          disabled={quantity <= MIN_QUANTITY}
          onClick={() => setQuantity(productId, quantity - 1)}
        >
          <Minus aria-hidden />
        </Button>
        <Input
          id={inputId}
          type="number"
          inputMode="numeric"
          min={MIN_QUANTITY}
          max={MAX_QUANTITY}
          step={1}
          value={draft ?? String(quantity)}
          onChange={handleChange}
          onBlur={() => setDraft(null)}
          className="h-7 w-14 [appearance:textfield] text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Increase quantity of ${productName}`}
          focusableWhenDisabled
          disabled={quantity >= MAX_QUANTITY}
          onClick={() => setQuantity(productId, quantity + 1)}
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  );
};
