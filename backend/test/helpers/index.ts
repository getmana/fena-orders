import {
  DomainError,
  type DomainErrorCode,
} from '../../src/errors/domain-error';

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
