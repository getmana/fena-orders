'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import type { ProductPrice } from '@/lib/api/types';
import { MAX_CART_LINES } from '@/lib/limits';
import { priceIn } from '@/lib/products';
import { useCartStore } from '@/stores/cart';
import { useCurrencyStore } from '@/stores/currency';
import { useHydrated } from '@/stores/hydration';

type AddToCartButtonProps = {
  productId: string;
  prices: readonly ProductPrice[];
  /** In stock, or sold on backorder. */
  orderable: boolean;
};

type AddResult = { added: true; quantity: number } | { added: false };

const statusText = (result: AddResult | null): string => {
  if (!result) return '';
  if (!result.added) {
    return `Your cart is full (${MAX_CART_LINES} products). Remove one to add another.`;
  }

  return `Added to cart (${result.quantity} in cart).`;
};

export const AddToCartButton = ({
  productId,
  prices,
  orderable,
}: AddToCartButtonProps) => {
  const hydrated = useHydrated();
  const currency = useCurrencyStore((s) => s.currency);
  const add = useCartStore((s) => s.add);
  const [result, setResult] = useState<AddResult | null>(null);

  const disabled =
    !hydrated || !orderable || priceIn(prices, currency) === undefined;

  const handleAdd = () => {
    if (!add(productId)) {
      setResult({ added: false });
      return;
    }
    const line = useCartStore
      .getState()
      .items.find((item) => item.productId === productId);
    setResult({ added: true, quantity: line?.quantity ?? 1 });
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={disabled} onClick={handleAdd}>
          Add to cart
        </Button>
        {result?.added && (
          <Link href="/cart" className={buttonVariants({ variant: 'outline' })}>
            View cart
          </Link>
        )}
      </div>
      <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {statusText(result)}
      </p>
    </div>
  );
};
