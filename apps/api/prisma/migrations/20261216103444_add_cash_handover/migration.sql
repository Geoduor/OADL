-- CreateTable
CREATE TABLE "agent_expenses" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "amountKes" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "spentOn" DATE NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_handovers" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "amountKes" INTEGER NOT NULL,
    "mpesaCode" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "confirmedByUserId" TEXT,

    CONSTRAINT "cash_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_expenses_agentId_spentOn_idx" ON "agent_expenses"("agentId", "spentOn");

-- CreateIndex
CREATE INDEX "cash_handovers_agentId_createdAt_idx" ON "cash_handovers"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "cash_handovers_confirmedAt_idx" ON "cash_handovers"("confirmedAt");

-- AddForeignKey
ALTER TABLE "agent_expenses" ADD CONSTRAINT "agent_expenses_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_expenses" ADD CONSTRAINT "agent_expenses_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
