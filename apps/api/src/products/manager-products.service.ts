import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../prisma/unique-violation.js';
import { canHideBundle, canShowProduct } from './catalogue-rules.js';
import type {
  CreateProductInput,
  SetBundleInput,
  UpdateProductInput,
} from './manager-products.schemas.js';

// What the manager sees: hidden products and hidden bundles too. The "was"
// price stays out until Q25 is answered.
const managerProductSelect = {
  id: true,
  name: true,
  slug: true,
  active: true,
  prices: {
    orderBy: { quantity: 'asc' },
    select: { quantity: true, priceKes: true, active: true },
  },
} as const;

// The manager's catalogue (US-17). Orders keep the price they were placed at
// (OrderItem.lineTotalKes), so a change here only affects new orders. The
// shop reads products through a 60-second cache, so it shows changes within
// about a minute.
@Injectable()
export class ManagerProductsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.product.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: managerProductSelect,
    });
  }

  // A new product starts hidden: the manager adds its bundles, then shows it.
  async create(input: CreateProductInput) {
    try {
      return await this.prisma.product.create({
        data: { name: input.name, slug: input.slug, active: false },
        select: managerProductSelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Another product already uses this web address',
        );
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateProductInput) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id },
        select: managerProductSelect,
      });
      if (!product) {
        throw new NotFoundException('Product not found');
      }
      if (input.active === true && !canShowProduct(product.prices)) {
        throw new ConflictException(
          'Add a bundle price before showing this product on the shop',
        );
      }
      return tx.product.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
        select: managerProductSelect,
      });
    });
  }

  // Sets the price of one bundle size, creating it if new, and shows or
  // hides it. A shown product keeps at least one bundle on sale.
  async setBundle(id: string, quantity: number, input: SetBundleInput) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id },
        select: managerProductSelect,
      });
      if (!product) {
        throw new NotFoundException('Product not found');
      }
      if (
        !input.active &&
        !canHideBundle(product.active, product.prices, quantity)
      ) {
        throw new ConflictException(
          'This is the last bundle on sale. Hide the product instead',
        );
      }
      await tx.productPrice.upsert({
        where: { productId_quantity: { productId: id, quantity } },
        create: {
          productId: id,
          quantity,
          priceKes: input.priceKes,
          active: input.active,
        },
        update: { priceKes: input.priceKes, active: input.active },
      });
      return tx.product.findUniqueOrThrow({
        where: { id },
        select: managerProductSelect,
      });
    });
  }
}
