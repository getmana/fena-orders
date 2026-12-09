/*
  Warnings:

  - Made the column `simulated_outcome` on table `payment_attempts` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "payment_attempts" ALTER COLUMN "simulated_outcome" SET NOT NULL;
