import express from 'express';
import db from "../database/database.js";

const app = express.Router();

//Prepare SQL statement
const insertTag = db.prepare(`
    INSERT INTO tags (name, datatype_id, description)
    VALUES (?, ?, ?);    
`);

// TAGS POST - Register a new Tag
app.post('/tags', (req, res) =>{
    const {name, datatype_id, description} = req.body;

    //Validating received data
    if(!name || datatype_id === undefined){
        return res.status(400).json({
            success: false,
            message: "Name and Data type are Required!"
        });
    };

    try{
        //Insert Data into Database
        const result = insertTag.run(
            name,
            datatype_id,
            description ?? null
        );

        res.status(201).json({
            success: true,
            message: "Tag successfully registered",
            id: result.lastInsertRowid
        });

    }catch(error){
        console.error(error);
        res.status(500).json({
            success: false,
            message: "Error registering tag"
        });
    };

});

// TAGS GET - Get values of Registered Tags
app.get('/tags', (req, res) => {

    const tags = db.prepare(`
        SELECT tags.id, tags.name, tags.datatype_id, datatypes.datatype, tags.description
        FROM tags
        INNER JOIN datatypes ON tags.datatype_id = datatypes.id
        ORDER BY tags.id
    `).all();

    res.json({
        success: true,
        total: tags.length,
        data: tags
    });

});

// TAGS PUT - Update existent Tags in Database
app.put('/tags/:id', (req, res) => {
    const {id} = req.params;
    const {name, datatype_id, description} = req.body;

    //Validating data recived
    if(!name || datatype_id === undefined){
        return res.status(400).json({
            success: false,
            message: "Name and Datatype are required!"
        });
    };

    // Update database
    try{
        const result = db.prepare(`
            UPDATE tags
            SET name = ?,
                datatype_id = ?,
                description = ?
            WHERE id = ?  
        `).run(name, datatype_id, description ?? null, id);

        if(result.changes === 0){
            return res.status(404).json({
                success: false,
                message: 'Tag not Found'
            });
        };

        res.json({
            success: true,
            message: "Tag successfully updated"
        });

    }catch(error){
        if(error.code?.startsWith('SQLITE_CONSTRAINT')){
            return res.status(409).json({
                success: false,
                message: "Invalid datatype or duplicate Tag name"
            });
        };

        console.error(error);
        res.status(500).json({
            success: false,
            message: "Error updating Tag"
        });
    };
});


//TAG DELETE - Remove tag from Database
app.delete('/tags/:id', (req, res) => {
    const {id} = req.params;
    const result = db.prepare(`
        DELETE FROM tags
        WHERE id = ?    
    `).run(id);

    if(result.changes === 0){
        return res.status(400).json({
            success: false,
            message: "Tag not found"
        });
    };

    res.json({
        success: true,
        message: "Tag successfully removed"
    });

});


// DATATYPE GET - Get values of Registered Data Types
app.get('/datatypes', (req, res) => {

    const datatypes = db.prepare(`
        SELECT id, datatype FROM datatypes;    
    `).all();

    res.json({
        success: true,
        total: datatypes.length,
        data: datatypes
    });

});



export default app;