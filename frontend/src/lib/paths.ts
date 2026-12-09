/** True when `pathname` is `prefix` itself or a path below it ("/orders", "/orders/123"; not "/ordersx"). */
export const isUnderPath = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);
