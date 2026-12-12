import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ManagerProductsController } from './manager-products.controller.js';
import { ManagerProductsService } from './manager-products.service.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ProductsController, ManagerProductsController],
  providers: [ProductsService, ManagerProductsService],
})
export class ProductsModule {}
