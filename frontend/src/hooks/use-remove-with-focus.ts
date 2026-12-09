'use client';

import { useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';

import { useCartStore } from '@/stores/cart';

/**
 * Removes a cart line and keeps keyboard focus on the list: on the next line's
 * remove button (the previous one's when the last line goes), or on the empty
 * state's heading when the cart is now empty.
 *
 * `lineIds` are the product ids in the order the lines are rendered.
 */
export const useRemoveWithFocus = (lineIds: readonly string[]) => {
  const remove = useCartStore((s) => s.remove);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null);

  const removeButtonRef = useCallback(
    (productId: string) => (element: HTMLButtonElement | null) => {
      if (!element) return;
      removeButtons.current.set(productId, element);
      return () => {
        removeButtons.current.delete(productId);
      };
    },
    [],
  );

  const removeLine = (productId: string) => {
    const index = lineIds.indexOf(productId);
    const nextId = lineIds[index + 1] ?? lineIds[index - 1];
    // Commit the removal now, so the empty state's heading exists before we focus it.
    flushSync(() => remove(productId));
    const target =
      (nextId && removeButtons.current.get(nextId)) || emptyHeadingRef.current;
    target?.focus();
  };

  return { removeButtonRef, emptyHeadingRef, removeLine };
};
