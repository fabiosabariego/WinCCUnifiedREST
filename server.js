import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import routeTags from './routes/routeTags.js';

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middleware
app.use(express.json());

//Frontend
app.use(express.static(path.join(__dirname, 'frontend')));

// Rotas
app.use(routeTags);

app.listen(3000, ()=> {
    console.log('Server running on port 3000');
});