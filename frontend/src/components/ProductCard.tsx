import type { ReactNode } from 'react';

import { AddToCartButton } from '@/components/AddToCartButton';
import { Price } from '@/components/Price';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Category, ProductView } from '@/lib/api/types';
import { availabilityLabel, canBeOrdered } from '@/lib/products';

const CATEGORY_LABEL: Record<Category, string> = {
  furniture: 'Furniture',
  electronics: 'Electronics',
};
const NO_CATEGORY_LABEL = 'Uncategorised';

/** The grid of product cards, shared by the page and its loading state. */
export const ProductGrid = ({ children }: { children: ReactNode }) => (
  <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {children}
  </ul>
);

export const ProductCard = ({ product }: { product: ProductView }) => (
  <Card className="h-full">
    <CardHeader>
      <Badge variant="secondary">
        {product.category
          ? CATEGORY_LABEL[product.category]
          : NO_CATEGORY_LABEL}
      </Badge>
      <CardTitle>
        <h2>{product.name}</h2>
      </CardTitle>
      <CardDescription>{product.shortDescription}</CardDescription>
    </CardHeader>
    <CardContent className="mt-auto flex flex-col gap-1">
      <p className="text-sm">{availabilityLabel(product)}</p>
      <Price prices={product.prices} />
    </CardContent>
    <CardFooter>
      <AddToCartButton
        productId={product.id}
        prices={product.prices}
        orderable={canBeOrdered(product)}
      />
    </CardFooter>
  </Card>
);

/** Placeholder with the card's layout, for the route's loading state. */
export const ProductCardSkeleton = () => (
  <Card className="h-full" aria-hidden>
    <CardHeader>
      <Skeleton className="h-5 w-20 rounded-4xl" />
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-full" />
    </CardHeader>
    <CardContent className="mt-auto flex flex-col gap-1">
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-7 w-36" />
    </CardContent>
    <CardFooter>
      <Skeleton className="h-8 w-24" />
    </CardFooter>
  </Card>
);
