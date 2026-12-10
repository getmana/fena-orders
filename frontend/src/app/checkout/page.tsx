import type { Metadata } from 'next';

import { CheckoutScreen } from '@/components/checkout/CheckoutScreen';

export const metadata: Metadata = { title: 'Checkout · Fena Orders' };

export default function CheckoutPage() {
  return <CheckoutScreen />;
}
