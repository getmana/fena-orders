'use client';

import { useEffect } from 'react';

import { useCartStore } from '@/stores/cart';
import { useCurrencyStore } from '@/stores/currency';
import { useHydrationStore } from '@/stores/hydration';

/**
 * Restores the persisted stores after mount, so the first client render matches
 * the server HTML (DECISIONS, "Checkout flow" #7, "Hydration"). Renders nothing.
 */
export const StoreHydrator = () => {
  useEffect(() => {
    // `finally`: even if a stored value can't be read, the UI leaves its
    // skeleton state and shows the defaults.
    void Promise.all([
      useCurrencyStore.persist.rehydrate(),
      useCartStore.persist.rehydrate(),
    ]).finally(() => useHydrationStore.setState({ hydrated: true }));
  }, []);

  return null;
};
