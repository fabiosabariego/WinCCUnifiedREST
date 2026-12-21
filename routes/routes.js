import express from 'express';

const router = express.Router();

router.get('/', (req, res) => {
    console.log('Get Route working');
    res.json({
        message: 'It works'
    });
});

export default router;