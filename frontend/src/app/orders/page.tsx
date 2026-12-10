import type { Metadata } from 'next';

import { OrdersScreen } from '@/components/orders/OrdersScreen';

export const metadata: Metadata = { title: 'Your orders · Fena Orders' };

// A static shell, like the cart: the email lives in component state and the list
// is fetched in the browser, so nothing customer-specific is in the cached HTML.
export default function OrdersPage() {
  return <OrdersScreen />;
}
