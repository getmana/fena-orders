import {
  DomainError,
  type DomainErrorCode,
} from '../../src/errors/domain-error';

// Runs `run`, asserts it throws a DomainError with `code`, and returns the
// error so the caller can check its details.
export const expectDomainError = (
  run: () => unknown,
  code: DomainErrorCode,
): DomainError => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return error as DomainError;
  }
  throw new Error(`expected DomainError ${code}`);
};
