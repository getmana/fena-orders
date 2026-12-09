import type { Metadata } from 'next';

import { CartView } from '@/components/cart/CartView';

export const metadata: Metadata = { title: 'Cart · Fena Orders' };

// The HTML is a static shell (the skeleton): the cart lives in localStorage and
// the products are fetched in the browser, so nothing customer-specific is cached.
export default function CartPage() {
  return <CartView />;
}
