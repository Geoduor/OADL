import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SheetsModule } from '../sheets/sheets.module.js';
import { SmsModule } from '../sms/sms.module.js';
import { StockModule } from '../stock/stock.module.js';
import { TurnstileModule } from '../turnstile/turnstile.module.js';
import { AgentOrdersController } from './agent-orders.controller.js';
import { AgentOrdersService } from './agent-orders.service.js';
import { AutoAssignService } from './auto-assign.service.js';
import { FailedDeliveryReviewService } from './failed-delivery-review.service.js';
import { ManagerOrdersController } from './manager-orders.controller.js';
import { ManagerOrdersService } from './manager-orders.service.js';
import { OrderStatusService } from './order-status.service.js';
import { OrdersController } from './orders.controller.js';
import { OrderReturnsService } from './order-returns.service.js';
import { OrdersService } from './orders.service.js';
import { TrackingController } from './tracking.controller.js';

@Module({
  imports: [
    PrismaModule,
    TurnstileModule,
    StockModule,
    NotificationsModule,
    SmsModule,
    SheetsModule,
  ],
  controllers: [
    OrdersController,
    ManagerOrdersController,
    AgentOrdersController,
    TrackingController,
  ],
  providers: [
    OrdersService,
    OrderStatusService,
    ManagerOrdersService,
    AgentOrdersService,
    AutoAssignService,
    FailedDeliveryReviewService,
    OrderReturnsService,
  ],
})
export class OrdersModule {}
