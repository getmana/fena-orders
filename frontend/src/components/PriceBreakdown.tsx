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

/** The priced fields a quote and an order share (`OrderView` has all of them). */
export type PriceSummary = Pick<
  QuoteView,
  | 'currency'
  | 'deliveryCountry'
  | 'vatRateBps'
  | 'subtotalMinor'
  | 'discountMinor'
  | 'vatMinor'
  | 'totalMinor'
  | 'coupon'
  | 'lines'
>;

/**
 * Every amount as the API returns it (quote or order), formatted in its currency.
 * Totals are a list below the table rather than its footer, so on narrow
 * screens only the line columns scroll (inside shadcn Table's own container)
 * and the totals are always in view.
 */
export const PriceBreakdown = ({
  summary,
  headingId,
}: {
  summary: PriceSummary;
  headingId: string;
}) => {
  const money = (amountMinor: number) =>
    formatMoney(amountMinor, summary.currency);
  const country = countryName(summary.deliveryCountry);

  return (
    <div className="flex flex-col gap-3">
      <p>
        Delivering to {country}, paying in {summary.currency}.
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
          {summary.lines.map((line) => (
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
        <TotalRow label="Subtotal" amount={money(summary.subtotalMinor)} />
        {summary.coupon && (
          <TotalRow
            label={`Discount (${summary.coupon.code}, ${formatPercentBps(summary.coupon.discountPercentBps)})`}
            amount={money(summary.discountMinor)}
          />
        )}
        <TotalRow
          label={`VAT (${formatPercentBps(summary.vatRateBps)}, ${country})`}
          amount={money(summary.vatMinor)}
        />
        <TotalRow label="Total" amount={money(summary.totalMinor)} strong />
      </dl>
    </div>
  );
};
