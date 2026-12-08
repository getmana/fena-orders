import { z } from 'zod';
import { pgStringSchema } from '../../../validation/strings';

export const MAX_EMAIL_LENGTH = 254;
export const MAX_ORDER_LINES = 50;
export const MAX_LINE_QUANTITY = 99;
export const MAX_COUPON_CODE_LENGTH = 50;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_EMAIL_LENGTH)
  .pipe(z.email());

const orderItemSchema = z.strictObject({
  productId: pgStringSchema.trim().min(1),
  quantity: z.int().min(1).max(MAX_LINE_QUANTITY),
});

const orderItemsSchema = z
  .array(orderItemSchema)
  .min(1)
  .max(MAX_ORDER_LINES)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach(({ productId }, index) => {
      if (seen.has(productId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Repeated productId: ${productId}`,
          path: [index, 'productId'],
        });
      }
      seen.add(productId);
    });
  });

export const orderRequestSchema = z.strictObject({
  email: emailSchema,
  items: orderItemsSchema,
  couponCode: pgStringSchema
    .trim()
    .toUpperCase()
    .min(1)
    .max(MAX_COUPON_CODE_LENGTH)
    .optional(),
});

export type OrderRequestDto = z.infer<typeof orderRequestSchema>;
