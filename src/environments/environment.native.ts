/**
 * Replaced at build time by `--define` (see scripts/build-native.mjs and the `native`
 * configuration in angular.json). Set NATIVE_API_URL when running `npm run build:native`.
 */
declare const NATIVE_API_URL: string;

export const environment = {
  production: true,
  /** Absolute URL: inside the app there is no reverse proxy to resolve a relative `/api`. */
  apiUrl: NATIVE_API_URL,
};
