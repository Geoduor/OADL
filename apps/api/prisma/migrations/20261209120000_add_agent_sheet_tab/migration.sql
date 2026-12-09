-- AlterTable
ALTER TABLE "agents" ADD COLUMN     "sheetTabId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "agents_sheetTabId_key" ON "agents"("sheetTabId");

