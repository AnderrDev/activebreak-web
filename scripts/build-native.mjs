// Builds the `native` configuration and syncs it into android/ and ios/.
// The API URL is configurable without touching code:
//   NATIVE_API_URL=http://localhost:3000/api npm run build:native   (iOS simulator)
// Default (angular.json): http://10.0.2.2:3000/api (Android emulator).
import { spawnSync } from 'node:child_process';

const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: false });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const apiUrl = process.env.NATIVE_API_URL?.trim();
const defineArgs = apiUrl ? ['--define', `NATIVE_API_URL=${JSON.stringify(apiUrl)}`] : [];

run('npx', ['ng', 'build', '--configuration', 'native', ...defineArgs]);
run('npx', ['cap', 'sync']);
