import type { Metadata } from 'next';

import { OrderScreen } from '@/components/order/OrderScreen';

export const metadata: Metadata = { title: 'Order · Fena Orders' };

// Awaiting params on this dynamic route renders it per request: never cached.
export default async function OrderPage({ params }: PageProps<'/orders/[id]'>) {
  const { id } = await params;
  return <OrderScreen id={id} />;
}
