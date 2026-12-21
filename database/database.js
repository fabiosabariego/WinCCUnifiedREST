import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create database connection
const db = new Database(path.join(__dirname, 'database.sqlite'));

// Enable Write-Ahead Logging
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create Tags table if it does not exist
db.exec(`
    -- Creating Datatype Table:
    CREATE TABLE IF NOT EXISTS datatypes(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        datatype TEXT NOT NULL UNIQUE
    );

    -- Creating Tag Table:
    CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        datatype_id INTEGER NOT NULL,
        description TEXT,
        FOREIGN KEY (datatype_id) REFERENCES datatypes(id)
    );
`);

//Insert Siemens Principal Datatypes
const insertDataType = db.prepare(`
    INSERT OR IGNORE INTO datatypes (datatype)
    VALUES (?)
`);

// Principal Data types on WinCC Unified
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
    for (const datatype of initialDatatypes){
        insertDataType.run(datatype);
    };
});

insertInitialDatatypes();

export default db;
