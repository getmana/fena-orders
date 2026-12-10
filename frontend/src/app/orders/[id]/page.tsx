import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Order · Fena Orders' };

// Placeholder until stage 7.5 (the order page) replaces it.
export default async function OrderPage({ params }: PageProps<'/orders/[id]'>) {
  const { id } = await params;
  return (
    <h1 tabIndex={-1} className="text-2xl font-semibold">
      Order {id}
    </h1>
  );
}
