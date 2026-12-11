#!/usr/bin/env node
/**
 * Publish an instant (over-the-air) update: JS/design changes reach phones without a new Play Store build.
 *   npm run update:prod -- "Better voice typing"
 *   npm run update:preview -- "Testing new goals screen"
 * Native changes (new libraries, app.json permissions/plugins, Kotlin) still need a new build.
 */
import { spawnSync } from 'node:child_process';

const channel = process.argv[2] ?? 'production';
const message = process.argv.slice(3).join(' ') || `Update ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
const env = {
  ...process.env,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || 'https://diya.jasdigitaltechnologies.com',
  EXPO_PUBLIC_SITE_URL: process.env.EXPO_PUBLIC_SITE_URL || 'https://diya.jasdigitaltechnologies.com',
};
console.log(`Publishing to "${channel}": ${message}`);
const r = spawnSync('npx', ['eas-cli@latest', 'update', '--channel', channel, '--message', message, '--platform', 'android', '--non-interactive'], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);
