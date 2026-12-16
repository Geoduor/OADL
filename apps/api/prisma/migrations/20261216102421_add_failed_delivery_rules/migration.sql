-- CreateEnum
CREATE TYPE "FailureReason" AS ENUM ('NO_ANSWER', 'PHONE_OFF', 'ANOTHER_DAY', 'NO_MONEY', 'WRONG_LOCATION', 'REFUSED', 'CUSTOMER_CANCELLED', 'OTHER');

-- CreateEnum
CREATE TYPE "ManagerReviewReason" AS ENUM ('TOO_MANY_TRIES', 'TOO_MANY_DAYS', 'AGENT_REASON');

-- AlterTable
ALTER TABLE "order_status_history" ADD COLUMN     "failureReason" "FailureReason";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "firstAttemptAt" TIMESTAMP(3),
ADD COLUMN     "lastFailureReason" "FailureReason",
ADD COLUMN     "managerReviewedAt" TIMESTAMP(3),
ADD COLUMN     "needsManagerSince" TIMESTAMP(3),
ADD COLUMN     "needsManagerWhy" "ManagerReviewReason";

-- CreateIndex
CREATE INDEX "orders_needsManagerSince_idx" ON "orders"("needsManagerSince");

-- Backfill (D70): an open order's first try is the first time its agent
-- dispatched it or reported a failure. Fills only the new column.
UPDATE "orders" o
SET "firstAttemptAt" = h.first_try
FROM (
  SELECT hist."orderId", MIN(hist."createdAt") AS first_try
  FROM "order_status_history" hist
  JOIN "users" u ON u."id" = hist."changedByUserId"
  WHERE u."role" = 'AGENT'
    AND hist."toStatus" IN ('DISPATCHED', 'UNRESPONSIVE', 'RESCHEDULED')
  GROUP BY hist."orderId"
) h
WHERE o."id" = h."orderId";
