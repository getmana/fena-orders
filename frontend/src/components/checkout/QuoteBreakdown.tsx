import Link from 'next/link';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { QuoteView } from '@/lib/api/types';
import { countryName, formatMoney, formatPercentBps } from '@/lib/money';
import { cn } from '@/lib/utils';

type TotalRowProps = { label: string; amount: string; strong?: boolean };

/** One label/amount pair of the totals list. */
const TotalRow = ({ label, amount, strong }: TotalRowProps) => (
  <div
    className={cn(
      'flex justify-between gap-4 py-1',
      strong && 'border-t pt-2 text-base font-semibold',
    )}
  >
    <dt>{label}</dt>
    <dd className="text-right whitespace-nowrap">{amount}</dd>
  </div>
);

/**
 * Every amount as the quote returns it, formatted in the quote's currency.
 * Totals are a list below the table rather than its footer, so on narrow
 * screens only the line columns scroll (inside shadcn Table's own container)
 * and the totals are always in view.
 */
export const QuoteBreakdown = ({
  quote,
  headingId,
}: {
  quote: QuoteView;
  headingId: string;
}) => {
  const money = (amountMinor: number) =>
    formatMoney(amountMinor, quote.currency);
  const country = countryName(quote.deliveryCountry);

  return (
    <div className="flex flex-col gap-3">
      <p>
        Delivering to {country}, paying in {quote.currency}.
      </p>
      <Table aria-labelledby={headingId}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Item</TableHead>
            <TableHead scope="col" className="text-right">
              Qty
            </TableHead>
            <TableHead scope="col" className="text-right">
              Unit price
            </TableHead>
            <TableHead scope="col" className="text-right">
              Subtotal
            </TableHead>
            <TableHead scope="col" className="text-right">
              Discount
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {quote.lines.map((line) => (
            <TableRow key={line.productId}>
              <TableHead scope="row" className="font-normal">
                {line.productName}
              </TableHead>
              <TableCell className="text-right">{line.quantity}</TableCell>
              <TableCell className="text-right">
                {money(line.unitPriceMinor)}
              </TableCell>
              <TableCell className="text-right">
                {money(line.subtotalMinor)}
              </TableCell>
              <TableCell className="text-right">
                {money(line.discountMinor)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <dl className="flex flex-col text-sm sm:ml-auto sm:w-80">
        <TotalRow label="Subtotal" amount={money(quote.subtotalMinor)} />
        {quote.coupon && (
          <TotalRow
            label={`Discount (${quote.coupon.code}, ${formatPercentBps(quote.coupon.discountPercentBps)})`}
            amount={money(quote.discountMinor)}
          />
        )}
        <TotalRow
          label={`VAT (${formatPercentBps(quote.vatRateBps)}, ${country})`}
          amount={money(quote.vatMinor)}
        />
        <TotalRow label="Total" amount={money(quote.totalMinor)} strong />
      </dl>
      <Link href="/cart" className="self-start underline underline-offset-4">
        Edit cart
      </Link>
    </div>
  );
};
