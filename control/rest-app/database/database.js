import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create database connection
const db = new Database(
    path.join(__dirname, 'database.sqlite')
);

// Enable database settings
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create database tables
db.exec(`
    CREATE TABLE IF NOT EXISTS datatypes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        datatype TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        datatype_id INTEGER NOT NULL,
        description TEXT,
        FOREIGN KEY (datatype_id) REFERENCES datatypes(id)
    );

    CREATE TABLE IF NOT EXISTS production_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        tags_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT,
        finished_at TEXT,
        error_message TEXT
    );
`);

// Insert Siemens principal Datatypes
const insertDataType = db.prepare(`
    INSERT OR IGNORE INTO datatypes (datatype)
    VALUES (?)
`);

// Principal WinCC Unified Datatypes
const initialDatatypes = [
    'Bool',
    'Byte',
    'DateTime',
    'Dint',
    'DWord',
    'Int',
    'LInt',
    'LReal',
    'LTime',
    'LWord',
    'Real',
    'SInt',
    'UDInt',
    'UInt',
    'ULInt',
    'USInt',
    'WChar',
    'Word',
    'WString'
];

const insertInitialDatatypes = db.transaction(() => {
    for (const datatype of initialDatatypes) {
        insertDataType.run(datatype);
    }
});

insertInitialDatatypes();

export default db;
