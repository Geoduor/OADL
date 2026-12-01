-- CreateEnum
CREATE TYPE "OutboxType" AS ENUM ('SHEET_UPSERT_ORDER', 'SMS_DISPATCH');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "outbox_items" (
    "id" TEXT NOT NULL,
    "type" "OutboxType" NOT NULL,
    "payload" JSONB,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "orderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_items_status_nextAttemptAt_idx" ON "outbox_items"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "outbox_items_orderId_idx" ON "outbox_items"("orderId");

-- AddForeignKey
ALTER TABLE "outbox_items" ADD CONSTRAINT "outbox_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
