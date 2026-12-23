import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import routeTags from './routes/routeTags.js';
import routeProduction from './routes/routeProduction.js';

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ========================================
// MIDDLEWARE
// ========================================

app.use(express.json({
    limit: '1mb'
}));

// ========================================
// FRONTEND
// ========================================

app.use(express.static(
    path.join(__dirname, 'frontend')
));

// ========================================
// ROUTES
// ========================================

app.use(routeTags);
app.use(routeProduction);

// ========================================
// SERVER
// ========================================

app.listen(3000, () => {
    console.log('Server running on port 3000');
});
