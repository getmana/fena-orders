import { create } from 'zustand';

/** Set once the persisted stores have been restored from localStorage (see StoreHydrator). */
export const useHydrationStore = create<{ hydrated: boolean }>()(() => ({
  hydrated: false,
}));

export const useHydrated = (): boolean => useHydrationStore((s) => s.hydrated);
