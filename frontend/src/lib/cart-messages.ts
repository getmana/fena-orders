export const removedNotice = (count: number): string => {
  if (count === 0) return '';
  return count === 1
    ? '1 item is no longer available and was removed from your cart.'
    : `${count} items are no longer available and were removed from your cart.`;
};
