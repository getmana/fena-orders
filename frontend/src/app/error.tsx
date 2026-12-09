'use client'; // Error boundaries must be Client Components.

import { useEffect } from 'react';

import { Button } from '@/components/ui/button';

type CatalogErrorProps = { error: unknown; retry: () => void };

// `retry` re-fetches and re-renders the segment; `reset` would only re-render it
// with the same failed data (bundled Next.js docs, file-conventions/error).
export default function CatalogError({ error, retry }: CatalogErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Products</h1>
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>We couldn&apos;t load the products. Please try again.</p>
        <Button onClick={() => retry()}>Try again</Button>
      </div>
    </>
  );
}
