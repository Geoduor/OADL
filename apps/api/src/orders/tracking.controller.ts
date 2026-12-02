import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { OrdersService } from './orders.service.js';
import { isTrackingToken } from './tracking-token.js';

// Public, no login (D49). The long random token in the link is the only key.
// The answer is the order number and the status and nothing else: no name,
// phone, address, price or agent (Q43). Every miss looks the same (404), so
// the endpoint does not say which tokens exist.
// TODO(confirm): the limit is a starting point, not a client rule.
@Public()
@Controller('track')
export class TrackingController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  async track(@Param('token') token: string) {
    const found = isTrackingToken(token)
      ? await this.orders.findByTrackingToken(token)
      : null;
    if (!found) {
      throw new NotFoundException('Order not found');
    }
    return found;
  }
}
