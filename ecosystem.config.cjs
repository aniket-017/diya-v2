/**
 * PM2 process file for Diya API + static website (apps/frontend/public).
 *
 * Server prep (once):
 *   cp apps/server/.env.example .env
 *   # set MONGODB_URI, JWT_SECRET, GEMINI_API_KEY, etc.
 *   # PORT should be 7412; PUBLIC_URL / CORS_ORIGINS → https://diya.jasdigitaltechnologies.com
 *
 * Start / reload:
 *   pm2 startOrReload ecosystem.config.cjs --env production
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;

function loadEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i === -1) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const fileEnv = {
  ...loadEnvFile(path.join(root, '.env')),
  ...loadEnvFile(path.join(root, 'apps', 'server', '.env')),
};

module.exports = {
  apps: [
    {
      name: 'diya',
      cwd: root,
      script: 'apps/server/dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 20,
      min_uptime: '5s',
      watch: false,
      time: true,
      env: {
        ...fileEnv,
        NODE_ENV: 'production',
        PORT: fileEnv.PORT || '7412',
        HOST: fileEnv.HOST || '0.0.0.0',
        PUBLIC_URL: fileEnv.PUBLIC_URL || 'https://diya.jasdigitaltechnologies.com',
        CORS_ORIGINS:
          fileEnv.CORS_ORIGINS ||
          'https://diya.jasdigitaltechnologies.com,http://localhost:3000,http://localhost:8081',
        FRONTEND_DIR:
          fileEnv.FRONTEND_DIR || path.join(root, 'apps', 'frontend', 'public'),
      },
    },
  ],
};
