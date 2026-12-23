import { db, DB_PATH } from './db.mjs';

const tableArg = process.argv[2];

const tables = db
  .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  .all()
  .map((r) => r.name);

console.log(`Unlocked encrypted SQLite vault: ${DB_PATH}`);

if (!tableArg) {
  console.log('\nTables & row counts:');
  for (const t of tables) {
    const count = db.prepare(`SELECT COUNT(*) AS c FROM "${t}"`).get().c;
    console.log(`  - ${t}: ${count} rows`);
  }
  console.log('\nTip: Inspect a specific table with: npm run db:inspect -- faculty');
} else {
  if (!tables.includes(tableArg)) {
    console.error(`Table "${tableArg}" not found. Available tables: ${tables.join(', ')}`);
    process.exit(1);
  }
  const rows = db.prepare(`SELECT * FROM "${tableArg}"`).all();
  console.table(rows);
}
