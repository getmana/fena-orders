import Link from 'next/link';

import { CartLink } from '@/components/CartLink';
import { CurrencySwitcher } from '@/components/CurrencySwitcher';

export const SiteHeader = () => (
  <header className="border-b">
    <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
      <Link href="/" className="mr-auto truncate font-semibold">
        Fena Orders
      </Link>
      <CurrencySwitcher />
      <CartLink />
    </div>
  </header>
);
