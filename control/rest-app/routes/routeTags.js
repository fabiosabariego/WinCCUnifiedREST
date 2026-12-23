
import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';

import db from '../database/database.js';

const app = express.Router();

// ========================================
// MULTER CONFIGURATION
// ========================================

const storage = multer.memoryStorage();

const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10 MB
    },
    fileFilter: (req, file, callback) => {
        const extension = file.originalname
            .toLowerCase()
            .split('.')
            .pop();

        if (extension !== 'xlsx') {
            return callback(
                new Error('Only .xlsx files are allowed')
            );
        }

        callback(null, true);
    }
});


// ========================================
// GET - DATATYPES
// ========================================

app.get('/datatypes', (req, res) => {
    try {
        const datatypes = db.prepare(`
            SELECT id, datatype
            FROM datatypes
            ORDER BY datatype
        `).all();

        res.json({
            success: true,
            total: datatypes.length,
            data: datatypes
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Error loading Datatypes'
        });
    }
});


// ========================================
// GET - TAGS
// ========================================

app.get('/tags', (req, res) => {
    try {
        const tags = db.prepare(`
            SELECT
                tags.id,
                tags.name,
                tags.datatype_id,
                datatypes.datatype,
                tags.description
            FROM tags
            INNER JOIN datatypes
                ON tags.datatype_id = datatypes.id
            ORDER BY tags.id
        `).all();

        res.json({
            success: true,
            total: tags.length,
            data: tags
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Error loading Tags'
        });
    }
});


// ========================================
// POST - TAG
// ========================================

app.post('/tags', (req, res) => {

    const { name, datatype_id, description } = req.body;

    if (
        !name ||
        !Number.isInteger(Number(datatype_id)) ||
        Number(datatype_id) <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid Name or Datatype'
        });
    }

    try {
        const result = db.prepare(`
            INSERT INTO tags (
                name,
                datatype_id,
                description
            )
            VALUES (?, ?, ?)
        `).run(
            name.trim(),
            Number(datatype_id),
            description ?? null
        );

        res.status(201).json({
            success: true,
            message: 'Tag successfully registered',
            id: result.lastInsertRowid
        });

    } catch (error) {

        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(409).json({
                success: false,
                message: 'Tag name already exists'
            });
        }

        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Error registering Tag'
        });
    }
});


// ========================================
// IMPORT - TAGS FROM EXCEL
// ========================================

app.post('/tags/import', (req, res, next) => {

    upload.single('file')(req, res, error => {

        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        next();
    });

}, (req, res) => {

    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'No Excel file received'
        });
    }

    try {

        // Read Excel file from memory
        const workbook = XLSX.read(req.file.buffer, {
            type: 'buffer'
        });

        // Find Hmi Tags worksheet
        const worksheet = workbook.Sheets['Hmi Tags'];

        if (!worksheet) {
            return res.status(400).json({
                success: false,
                message: 'Worksheet "Hmi Tags" not found'
            });
        }

        // Convert worksheet into an array
        const rows = XLSX.utils.sheet_to_json(
            worksheet,
            {
                header: 1,
                defval: '',
                raw: false
            }
        );

        if (rows.length < 2) {
            return res.status(400).json({
                success: false,
                message: 'No Tags found in Excel file'
            });
        }

        // ========================================
        // IDENTIFY COLUMNS
        // ========================================

        const headers = rows[0].map(header =>
            String(header).trim()
        );

        const nameIndex = headers.indexOf('Name');
        const datatypeIndex = headers.indexOf('HMI DataType');
        const descriptionIndex = headers.indexOf('Comment [en-US]');

        if (
            nameIndex === -1 ||
            datatypeIndex === -1 ||
            descriptionIndex === -1
        ) {
            return res.status(400).json({
                success: false,
                message: 'Required Excel columns were not found'
            });
        }

        // ========================================
        // LOAD AVAILABLE DATATYPES
        // ========================================

        const datatypes = db.prepare(`
            SELECT id, datatype
            FROM datatypes
        `).all();

        const datatypeMap = new Map(
            datatypes.map(item => [
                item.datatype.trim().toLowerCase(),
                item.id
            ])
        );

        // ========================================
        // PREPARE SQL STATEMENTS
        // ========================================

        const findTag = db.prepare(`
            SELECT id
            FROM tags
            WHERE name = ?
        `);

        const insertOrUpdateTag = db.prepare(`
            INSERT INTO tags (
                name,
                datatype_id,
                description
            )
            VALUES (?, ?, ?)

            ON CONFLICT(name)
            DO UPDATE SET
                datatype_id = excluded.datatype_id,
                description = excluded.description
        `);

        // ========================================
        // IMPORT COUNTERS
        // ========================================

        let inserted = 0;
        let updated = 0;
        const errors = [];

        // ========================================
        // PROCESS IMPORT IN TRANSACTION
        // ========================================

        const importTransaction = db.transaction(() => {

            for (let i = 1; i < rows.length; i++) {

                const row = rows[i];

                // Ignore completely empty rows
                const hasContent = row.some(value =>
                    String(value ?? '').trim() !== ''
                );

                if (!hasContent) {
                    continue;
                }

                const name = String(
                    row[nameIndex] ?? ''
                ).trim();

                const datatype = String(
                    row[datatypeIndex] ?? ''
                ).trim();

                const description = String(
                    row[descriptionIndex] ?? ''
                ).trim();

                const excelRow = i + 1;

                // Validate Name
                if (!name) {
                    errors.push({
                        row: excelRow,
                        name: '',
                        message: 'Tag name is empty'
                    });

                    continue;
                }

                // Find Datatype ID
                const datatypeId = datatypeMap.get(
                    datatype.toLowerCase()
                );

                if (!datatypeId) {
                    errors.push({
                        row: excelRow,
                        name,
                        message: `Datatype "${datatype}" not found`
                    });

                    continue;
                }

                // Check if Tag already exists
                const existingTag = findTag.get(name);

                // Insert or Update
                insertOrUpdateTag.run(
                    name,
                    datatypeId,
                    description || null
                );

                if (existingTag) {
                    updated++;
                } else {
                    inserted++;
                }
            }
        });

        // Execute transaction
        importTransaction();

        // ========================================
        // IMPORT RESULT
        // ========================================

        res.json({
            success: true,
            message: 'Import completed',
            summary: {
                inserted,
                updated,
                errors: errors.length,
                totalProcessed: inserted + updated + errors.length
            },
            errorDetails: errors
        });

    } catch (error) {

        console.error('Import error:', error);

        res.status(500).json({
            success: false,
            message: 'Unexpected error during Excel import'
        });
    }
});


// ========================================
// PUT - TAG
// ========================================

app.put('/tags/:id', (req, res) => {

    const { id } = req.params;
    const { name, datatype_id, description } = req.body;

    if (
        !name ||
        !Number.isInteger(Number(datatype_id)) ||
        Number(datatype_id) <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid Name or Datatype'
        });
    }

    try {
        const result = db.prepare(`
            UPDATE tags
            SET
                name = ?,
                datatype_id = ?,
                description = ?
            WHERE id = ?
        `).run(
            name.trim(),
            Number(datatype_id),
            description ?? null,
            id
        );

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Tag not found'
            });
        }

        res.json({
            success: true,
            message: 'Tag successfully updated'
        });

    } catch (error) {

        if (error.code?.startsWith('SQLITE_CONSTRAINT')) {
            return res.status(409).json({
                success: false,
                message: 'Invalid Datatype or duplicate Tag name'
            });
        }

        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Error updating Tag'
        });
    }
});


// ========================================
// DELETE - TAG
// ========================================

app.delete('/tags/:id', (req, res) => {

    const { id } = req.params;

    try {
        const result = db.prepare(`
            DELETE FROM tags
            WHERE id = ?
        `).run(id);

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Tag not found'
            });
        }

        res.json({
            success: true,
            message: 'Tag successfully deleted'
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Error deleting Tag'
        });
    }
});



// ========================================
//   DELETE MULTIPLE TAGS
// ========================================
app.delete('/tags', (req, res) => {

    try {
        const { ids } = req.body;
        if (
            !Array.isArray(ids) ||
            ids.length === 0 ||
            !ids.every(id => Number.isSafeInteger(id) && id > 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'A valid list of Tag IDs is required.'
            });
        }

        const uniqueIds = [...new Set(ids)];
        const deleteStatement = db.prepare(
            'DELETE FROM tags WHERE id = ?'
        );

        const deleteTransaction = db.transaction((tagIds) => {

            let deleted = 0;
            for (const id of tagIds) {
                deleted += deleteStatement.run(id).changes;
            };
            return deleted;
        });

        const deleted = deleteTransaction(uniqueIds);
        return res.status(200).json({
            success: true,
            message: `${deleted} Tag(s) successfully deleted.`,
            deleted
        });
    } catch (error) {
        console.error('Bulk delete error:', error);
        return res.status(500).json({
            success: false,
            message: 'Error deleting Tags.'
        });
    }
});

export default app;
