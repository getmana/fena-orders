import Link from 'next/link';

import { CartLink } from '@/components/CartLink';
import { CurrencySwitcher } from '@/components/CurrencySwitcher';
import { buttonVariants } from '@/components/ui/button';

export const SiteHeader = () => (
  <header className="border-b">
    <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
      {/* "Fena" on narrow screens so the header fits one row at 375 px; the
          accessible name is always "Fena Orders". */}
      <Link href="/" className="mr-auto truncate font-semibold">
        Fena<span className="sr-only sm:not-sr-only"> Orders</span>
      </Link>
      <CurrencySwitcher />
      <nav aria-label="Main" className="flex items-center gap-2">
        <Link href="/orders" className={buttonVariants({ variant: 'ghost' })}>
          Orders
        </Link>
        <CartLink />
      </nav>
    </div>
  </header>
);
