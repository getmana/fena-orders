import { ProductCard, ProductGrid } from '@/components/ProductCard';
import { serverApiFetch } from '@/lib/api/server';
import type { ProductView } from '@/lib/api/types';

export const revalidate = 60;

export default async function CatalogPage() {
  const products = await serverApiFetch<ProductView[]>('/products');

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Products</h1>
      <ProductGrid>
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ProductGrid>
    </>
  );
}
