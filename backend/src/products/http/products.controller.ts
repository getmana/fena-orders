import { Controller, Get, Param } from '@nestjs/common';
import { pgStringSchema } from '../../validation/strings';
import {
  ProductsService,
  type ProductView,
} from '../services/products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  findAll(): Promise<ProductView[]> {
    return this.products.findAll();
  }

  @Get(':id')
  findOne(
    @Param('id', { schema: pgStringSchema }) id: string,
  ): Promise<ProductView> {
    return this.products.findOne(id);
  }
}
