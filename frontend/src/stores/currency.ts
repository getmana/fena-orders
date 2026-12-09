import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const CURRENCIES = ['GBP', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = 'GBP';

export const isCurrency = (value: unknown): value is Currency =>
  CURRENCIES.includes(value as Currency);

type CurrencyState = {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
};

type PersistedCurrency = Pick<CurrencyState, 'currency'>;

export const useCurrencyStore = create<CurrencyState>()(
  persist(
    (set) => ({
      currency: DEFAULT_CURRENCY,
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: 'fena-currency',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ currency }): PersistedCurrency => ({ currency }),
      // An unknown stored value (edited by hand, or a currency since removed)
      // falls back to the default, so the switcher always has a selection.
      merge: (persisted, current) => {
        const stored = (persisted as Partial<PersistedCurrency> | undefined)
          ?.currency;
        return {
          ...current,
          currency: isCurrency(stored) ? stored : DEFAULT_CURRENCY,
        };
      },
      skipHydration: true,
    },
  ),
);
