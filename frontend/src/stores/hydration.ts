import { create } from 'zustand';

export const useHydrationStore = create<{ hydrated: boolean }>()(() => ({
  hydrated: false,
}));

export const useHydrated = (): boolean => useHydrationStore((s) => s.hydrated);
