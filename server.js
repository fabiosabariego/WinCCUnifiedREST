import express from 'express';
import routes from './routes/routes.js';

const app = express();

// Middleware
app.use(express.json());

// Rotas
app.use('/', routes);

app.listen(3000, ()=> {
    console.log('Server running on port 3000');
});