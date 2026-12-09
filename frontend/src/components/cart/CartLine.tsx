'use client';

import { Trash2 } from 'lucide-react';
import type { Ref } from 'react';

import { QuantityControl } from '@/components/cart/QuantityControl';
import { Price } from '@/components/Price';
import { Button } from '@/components/ui/button';
import type { ApiCurrency, ProductView } from '@/lib/api/types';
import type { EstimatedLine } from '@/lib/cart-estimate';
import { formatMoney } from '@/lib/money';

type CartLineProps = {
  product: ProductView;
  quantity: number;
  /** Undefined when the product isn't sold in `currency`. */
  estimate: EstimatedLine | undefined;
  currency: ApiCurrency;
  removeButtonRef: Ref<HTMLButtonElement>;
  onRemove: () => void;
};

export const CartLine = ({
  product,
  quantity,
  estimate,
  currency,
  removeButtonRef,
  onRemove,
}: CartLineProps) => (
  <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h2 className="font-medium">{product.name}</h2>
      <Price prices={product.prices} />
    </div>
    {/* Mobile: Remove always on its own row, whatever the subtotal's width; sm+: one row. */}
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-end sm:gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <QuantityControl
          productId={product.id}
          productName={product.name}
          quantity={quantity}
        />
        {/* Always rendered, so unpriced lines keep the quantity control in line with the others. */}
        <p className="flex flex-col sm:min-w-32 sm:text-right">
          <span className="text-sm text-muted-foreground">Subtotal</span>
          {estimate ? (
            <span>
              <span className="font-semibold">
                {formatMoney(estimate.lineSubtotalMinor, currency)}
              </span>{' '}
              <span className="text-sm text-muted-foreground">excl. VAT</span>
            </span>
          ) : (
            <span className="text-sm leading-6 text-muted-foreground">
              No price in {currency}
            </span>
          )}
        </p>
      </div>
      <Button
        ref={removeButtonRef}
        variant="ghost"
        // Starts with the visible text "Remove" (WCAG 2.5.3, label in name).
        aria-label={`Remove ${product.name}`}
        onClick={onRemove}
      >
        <Trash2 aria-hidden />
        Remove
      </Button>
    </div>
  </li>
);
