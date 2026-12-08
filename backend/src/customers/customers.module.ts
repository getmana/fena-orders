import { Module } from '@nestjs/common';
import { CouponsService } from './services/coupons.service';
import { CustomersService } from './services/customers.service';

@Module({
  providers: [CustomersService, CouponsService],
  exports: [CustomersService, CouponsService],
})
export class CustomersModule {}
