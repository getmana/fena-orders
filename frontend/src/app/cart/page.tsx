import type { Metadata } from 'next';

import { CartScreen } from '@/components/cart/CartScreen';

export const metadata: Metadata = { title: 'Cart · Fena Orders' };

export default function CartPage() {
  return <CartScreen />;
}
