import type { Metadata } from 'next';

import { CheckoutView } from '@/components/checkout/CheckoutView';

export const metadata: Metadata = { title: 'Checkout · Fena Orders' };

export default function CheckoutPage() {
  return <CheckoutView />;
}
