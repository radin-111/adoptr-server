const express = require('express')
const app = express()
const cors = require('cors')
const port = process.env.PORT || 3000
require('dotenv').config()
const { MongoClient, ServerApiVersion } = require('mongodb');
const uri = process.env.URI;

app.use(cors())
app.use(express.json())





// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

const database = client.db('adoptr')
const users = database.collection('users')

async function run() {
    try {
        app.post('/users', async (req, res) => {
            const info = req.body;
            const existingUser = await users.findOne({ email: info.email });

            if (existingUser) {
                return res.status(409).send({ error: true, message: 'Email already exists' });
            }

            const result = await users.insertOne(info);
            res.send(result);
        });

        app.get('/users/details', async (req, res) => {
            const result = await users.find().toArray();
            res.send(result)
        })

    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);


app.get('/', (req, res) => {
    res.send("Adoptr is running")
})

app.listen(port, () => {
    console.log('We are fond of pets')
})



