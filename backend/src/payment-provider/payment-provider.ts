import type {
  AttemptType,
  Currency,
  SimulatedOutcome,
} from '../generated/prisma/enums';

export type ProviderRequest = {
  idempotencyKey: string;
  type: AttemptType;
  amountMinor: number;
  currency: Currency;
  simulatedOutcome: SimulatedOutcome;
};

export type ProviderAcceptance = { providerReference: string };

export abstract class PaymentProvider {
  abstract request(request: ProviderRequest): Promise<ProviderAcceptance>;
}
