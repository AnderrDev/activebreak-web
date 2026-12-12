/** Test helper: makes `matchMedia` report a phone (or not) for `injectIsPhone` and the hub guard. */
export function stubViewport(phone: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      matches: phone,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

export function restoreViewport(): void {
  Reflect.deleteProperty(window, 'matchMedia');
}
