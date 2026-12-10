// Texts shared by more than one page.

export const EMAIL_INVALID = 'Enter a valid email address.';
export const CUSTOMER_NOT_FOUND =
  "We couldn't find an account with this email.";

/** "1 item", "3 items". */
export const itemsLabel = (count: number): string =>
  `${count} ${count === 1 ? 'item' : 'items'}`;
