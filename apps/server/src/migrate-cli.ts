import { loadConfig } from './config.js';
import { migrate, pgDb } from './db.js';

const config = loadConfig();
const db = pgDb(config.DATABASE_URL, config.DB_SSL === 'true');
const applied = await migrate(db);
console.log(applied.length ? `applied: ${applied.join(', ')}` : 'database is up to date');
await db.close();
