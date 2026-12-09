import type {
  AttemptType,
  Currency,
  SimulatedOutcome,
} from '../generated/prisma/enums';

export type ProviderRequest = {
  /** The attempt id: the provider treats a repeated key as the same request. */
  idempotencyKey: string;
  type: AttemptType;
  amountMinor: number;
  currency: Currency;
  simulatedOutcome: SimulatedOutcome;
};

export type ProviderAcceptance = { providerReference: string };

// Abstract class rather than an interface so it is also the DI token. The
// result arrives later by webhook; request() only says the provider accepted.
// Throws ProviderUnavailableError (temporary) or ProviderRejectedError
// (permanent), from payment-provider.errors.ts.
export abstract class PaymentProvider {
  abstract request(request: ProviderRequest): Promise<ProviderAcceptance>;
}
