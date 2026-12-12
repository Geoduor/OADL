import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-types.js';
import { requireManager } from '../auth/require-role.js';
import {
  bundleQuantitySchema,
  createProductSchema,
  setBundleSchema,
  updateProductSchema,
  type CreateProductInput,
  type SetBundleInput,
  type UpdateProductInput,
} from './manager-products.schemas.js';
import { ManagerProductsService } from './manager-products.service.js';

// Manager-only catalogue (US-17). Not @Public: the global guard requires a
// signed-in user, and the manager role is checked here on the server.
@Controller('manager/products')
export class ManagerProductsController {
  constructor(private readonly products: ManagerProductsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    requireManager(user);
    return this.products.list();
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createProductSchema }) body: CreateProductInput,
  ) {
    requireManager(user);
    return this.products.create(body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: updateProductSchema }) body: UpdateProductInput,
  ) {
    requireManager(user);
    return this.products.update(id, body);
  }

  @Put(':id/prices/:quantity')
  setBundle(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('quantity') rawQuantity: string,
    @Body({ schema: setBundleSchema }) body: SetBundleInput,
  ) {
    requireManager(user);
    const quantity = bundleQuantitySchema.safeParse(rawQuantity);
    if (!quantity.success) {
      throw new BadRequestException(
        'Bundle size must be a whole number from 1 to 50',
      );
    }
    return this.products.setBundle(id, quantity.data, body);
  }
}
