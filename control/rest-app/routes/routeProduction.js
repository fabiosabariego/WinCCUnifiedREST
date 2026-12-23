import express from 'express';
import db from '../database/database.js';

const app = express.Router();

// ========================================
// SSE CLIENTS
// ========================================
const clients = new Set();

function notifyNewOrder(order) {
    const eventData = JSON.stringify({
        id: order.id,
        orderId: order.orderId,
        createdAt: order.createdAt
    });

    const message =
        `event: new-order\n` +
        `data: ${eventData}\n\n`;

    for (const client of clients) {
        client.write(message);
    };
};


// ========================================
// DATATYPE VALIDATION
// ========================================
function validateValue(datatype, value) {
    const integerRanges = {
        Byte: [0, 255],
        USInt: [0, 255],
        SInt: [-128, 127],
        Int: [-32768, 32767],
        UInt: [0, 65535],
        Dint: [-2147483648, 2147483647],
        UDInt: [0, 4294967295],
        Word: [0, 65535],
        DWord: [0, 4294967295]
    };

    // Boolean
    if (datatype === 'Bool') {
        return typeof value === 'boolean';
    };

    // Integer types with defined ranges
    if (integerRanges[datatype]) {
        const [min, max] = integerRanges[datatype];

        return (
            typeof value === 'number' &&
            Number.isSafeInteger(value) &&
            value >= min &&
            value <= max
        );
    };

    // 64-bit integer types.
    // Strings are accepted to avoid JavaScript precision loss.
    if (['LInt', 'ULInt', 'LWord'].includes(datatype)) {

        const isNumber =
            typeof value === 'number' &&
            Number.isSafeInteger(value);

        const isIntegerString =
            typeof value === 'string' &&
            /^-?\d+$/.test(value);

        if (!isNumber && !isIntegerString) {
            return false;
        };

        try {
            const number = BigInt(value);

            if (datatype === 'LInt') {
                return (
                    number >= -(2n ** 63n) &&
                    number <= (2n ** 63n) - 1n
                );
            };

            return (
                number >= 0n &&
                number <= (2n ** 64n) - 1n
            );

        } catch {
            return false;
        };
    };

    // LTime
    if (datatype === 'LTime') {
        return (
            (typeof value === 'number' &&
                Number.isSafeInteger(value)) ||
            (typeof value === 'string' &&
                /^-?\d+$/.test(value))
        );
    };

    // Real and LReal
    if (['Real', 'LReal'].includes(datatype)) {
        return (
            typeof value === 'number' &&
            Number.isFinite(value)
        );
    };

    // String
    if (datatype === 'WString') {
        return typeof value === 'string';
    };

    // Single character
    if (datatype === 'WChar') {
        return (
            typeof value === 'string' &&
            Array.from(value).length === 1
        );
    };

    // DateTime
    if (datatype === 'DateTime') {
        return (
            typeof value === 'string' &&
            !Number.isNaN(Date.parse(value))
        );
    };

    // Reject unsupported Datatypes
    return false;
};


// ========================================
// FORMAT ORDER
// ========================================
function formatOrder(row) {

    const tags = JSON.parse(row.tags_json);

    return {
        id: row.id,
        orderId: row.order_id,
        status: row.status,
        totalTags: tags.length,
        tags,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        finishedAt: row.finished_at,
        errorMessage: row.error_message
    };
};


// ========================================
// CLEANUP - KEEP LAST 3 FINISHED ORDERS
// ========================================
function cleanupFinishedOrders() {

    db.prepare(`
        DELETE FROM production_orders
        WHERE status IN ('Completed', 'Error')
        AND id NOT IN (
            SELECT id
            FROM production_orders
            WHERE status IN ('Completed', 'Error')
            ORDER BY finished_at DESC, id DESC
            LIMIT 3
        )
    `).run();
};


// ========================================
// SSE - EVENT CONNECTION
// ========================================
app.get('/api/production/events', (req, res) => {

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    res.flushHeaders();

    clients.add(res);

    res.write('event: connected\ndata: {}\n\n');

    // Keep the connection alive.
    const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
    }, 30000);

    req.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(res);
    });
});


// ========================================
// POST - RECEIVE PRODUCTION ORDER
// ========================================

app.post('/api/production/orders', (req, res) => {

    try {

        const { orderId, tags } = req.body ?? {};

        // Validate order ID
        if (typeof orderId !== 'string' || !orderId.trim()){
            return res.status(400).json({
                success: false,
                message: 'A valid orderId is required.'
            });
        };

        // Validate Tags object
        if (!tags || typeof tags !== 'object' || Array.isArray(tags) || Object.keys(tags).length === 0){
            return res.status(400).json({
                success: false,
                message: 'A non-empty Tags object is required.'
            });
        };

        const entries = Object.entries(tags);

        if (entries.length > 500) {
            return res.status(400).json({
                success: false,
                message: 'Maximum of 500 Tags per order.'
            });
        };

        const findTag = db.prepare(`
            SELECT
                tags.name,
                datatypes.datatype
            FROM tags
            INNER JOIN datatypes
                ON tags.datatype_id = datatypes.id
            WHERE tags.name = ?
        `);

        const validatedTags = [];
        const errors = [];

        // Validate each received Tag
        for (const [name, value] of entries) {

            const registeredTag = findTag.get(name);

            if (!registeredTag) {
                errors.push({
                    name,
                    message: 'Tag is not registered.'
                });

                continue;
            };

            if (!validateValue(registeredTag.datatype, value)) {
                errors.push({
                    name,
                    datatype: registeredTag.datatype,
                    message: 'Value is incompatible with the registered Datatype.'
                });

                continue;
            };

            validatedTags.push({
                name: registeredTag.name,
                datatype: registeredTag.datatype,
                value
            });
        };

        // Reject the complete order if any Tag is invalid
        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Order validation failed.',
                errors
            });
        };

        // Save order
        const result = db.prepare(`
            INSERT INTO production_orders (
                order_id,
                status,
                tags_json
            )
            VALUES (?, 'Pending', ?)
        `).run(
            orderId.trim(),
            JSON.stringify(validatedTags)
        );

        const createdOrder = db.prepare(`
            SELECT *
            FROM production_orders
            WHERE id = ?
        `).get(result.lastInsertRowid);

        // Notify connected CWC clients
        notifyNewOrder({
            id: createdOrder.id,
            orderId: createdOrder.order_id,
            createdAt: createdOrder.created_at
        });

        return res.status(202).json({
            success: true,
            message: 'Production order accepted.',
            id: createdOrder.id,
            orderId: createdOrder.order_id,
            status: createdOrder.status,
            totalTags: validatedTags.length
        });

    } catch (error) {

        console.error('Production order error:', error);

        return res.status(500).json({
            success: false,
            message: 'Error receiving production order.'
        });
    };
});


// ========================================
// GET - PENDING ORDERS
// ========================================
app.get('/api/production/orders/pending', (req, res) => {

    try {

        const orders = db.prepare(`
            SELECT *
            FROM production_orders
            WHERE status = 'Pending'
            ORDER BY id ASC
        `).all();

        return res.json({
            success: true,
            total: orders.length,
            data: orders.map(formatOrder)
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: 'Error loading pending orders.'
        });
    };
});


// ========================================
// GET - ORDER HISTORY
// ========================================
app.get('/api/production/orders', (req, res) => {

    try {

        const orders = db.prepare(`
            SELECT *
            FROM production_orders
            ORDER BY id DESC
            LIMIT 50
        `).all();

        return res.json({
            success: true,
            total: orders.length,
            data: orders.map(formatOrder)
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: 'Error loading production orders.'
        });
    };
});


// ========================================
// GET - ORDER BY ID
// ========================================
app.get('/api/production/orders/:id', (req, res) => {

    try {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        };

        const order = db.prepare(`
            SELECT *
            FROM production_orders
            WHERE id = ?
        `).get(id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Production order not found.'
            });
        };

        return res.json({
            success: true,
            data: formatOrder(order)
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: 'Error loading production order.'
        });
    };
});


// ========================================
// PATCH - UPDATE ORDER STATUS
// ========================================

app.patch('/api/production/orders/:id/status', (req, res) => {

    try {

        const id = Number(req.params.id);
        const { status, errorMessage } = req.body ?? {};

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        };

        const allowedStatuses = [
            'Processing',
            'Completed',
            'Error'
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status.'
            });
        };

        const order = db.prepare(`
            SELECT *
            FROM production_orders
            WHERE id = ?
        `).get(id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Production order not found.'
            });
        };

        // Validate status transitions
        const allowedTransitions = {
            Pending: ['Processing', 'Error'],
            Processing: ['Completed', 'Error']
        };

        if (
            order.status !== status &&
            !allowedTransitions[order.status]?.includes(status)
        ) {
            return res.status(409).json({
                success: false,
                message: `Cannot change status from ${order.status} to ${status}.`
            });
        };

        // Avoid unnecessary updates when status is unchanged
        if (order.status === status) {
            return res.json({
                success: true,
                message: 'Order already has this status.',
                status
            });
        };

        const isFinished =
            status === 'Completed' ||
            status === 'Error';

        db.prepare(`
            UPDATE production_orders
            SET
                status = ?,
                updated_at = CURRENT_TIMESTAMP,
                finished_at = ?,
                error_message = ?
            WHERE id = ?
        `).run(
            status,
            isFinished ? new Date().toISOString() : null,
            status === 'Error'
                ? String(errorMessage || 'Processing error')
                : null,
            id
        );

        // Keep only the last 3 finished orders
        if (isFinished) {
            cleanupFinishedOrders();
        };

        return res.json({
            success: true,
            message: 'Production order status updated.',
            id,
            status
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: 'Error updating production order status.'
        });
    };
});

export default app;