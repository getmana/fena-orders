import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { clampQuantity, MAX_CART_LINES } from '@/lib/limits';

/** One line per product. Never holds prices, names or the email (DECISIONS, "Checkout flow" #1). */
export type CartItem = { productId: string; quantity: number };

type CartState = {
  items: CartItem[];
  /** Adds `quantity` to the product's line, or a new line. `false` when a new line would exceed the line cap. */
  add: (productId: string, quantity?: number) => boolean;
  /** Sets an existing line's quantity (clamped); does nothing for a product not in the cart. */
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  /** Drops lines whose product id isn't in `productIds` (products the API no longer returns). */
  retainOnly: (productIds: readonly string[]) => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (productId, quantity = 1) => {
        const { items } = get();
        const existing = items.find((item) => item.productId === productId);
        if (existing) {
          set({
            items: items.map((item) =>
              item.productId === productId
                ? { ...item, quantity: clampQuantity(item.quantity + quantity) }
                : item,
            ),
          });
          return true;
        }
        if (items.length >= MAX_CART_LINES) return false;
        set({
          items: [...items, { productId, quantity: clampQuantity(quantity) }],
        });
        return true;
      },
      setQuantity: (productId, quantity) =>
        set(({ items }) => ({
          items: items.map((item) =>
            item.productId === productId
              ? { ...item, quantity: clampQuantity(quantity) }
              : item,
          ),
        })),
      remove: (productId) =>
        set(({ items }) => ({
          items: items.filter((item) => item.productId !== productId),
        })),
      clear: () => set({ items: [] }),
      retainOnly: (productIds) => {
        const keep = new Set(productIds);
        set(({ items }) => ({
          items: items.filter((item) => keep.has(item.productId)),
        }));
      },
    }),
    {
      name: 'fena-cart',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ items }) => ({ items }),
      skipHydration: true,
    },
  ),
);
