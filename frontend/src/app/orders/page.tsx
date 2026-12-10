import type { Metadata } from 'next';

import { OrdersScreen } from '@/components/orders/OrdersScreen';

export const metadata: Metadata = { title: 'Your orders · Fena Orders' };

export default function OrdersPage() {
  return <OrdersScreen />;
}
