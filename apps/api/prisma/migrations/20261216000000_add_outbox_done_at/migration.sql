-- AlterTable
ALTER TABLE "outbox_items" ADD COLUMN     "doneAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "outbox_items_type_status_doneAt_idx" ON "outbox_items"("type", "status", "doneAt");
