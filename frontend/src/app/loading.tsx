import { ProductCardSkeleton, ProductGrid } from '@/components/ProductCard';

const PLACEHOLDER_CARDS = 6;

export default function CatalogLoading() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Products</h1>
      <p className="sr-only" role="status">
        Loading products…
      </p>
      <ProductGrid>
        {Array.from({ length: PLACEHOLDER_CARDS }, (_, index) => (
          <li key={index}>
            <ProductCardSkeleton />
          </li>
        ))}
      </ProductGrid>
    </>
  );
}
