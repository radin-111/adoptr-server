const express = require('express')
const app = express()
const cors = require('cors')
const port = process.env.PORT || 3000
require('dotenv').config()
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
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
const pets = database.collection('pets');


async function run() {
    try {
        app.post('/users', async (req, res) => {
            const info = req.body;
            const existingUser = await users.findOne({ email: info.email });


            if (existingUser) {
                return res.send({ message: 'Email already exists' });
            }

            const result = await users.insertOne(info);
            res.send(result);
        });

        app.get('/users', async (req, res) => {

            const qery = req.query.email;
            let search = {}
            if (qery) {
                search = { email: qery }
                const result = await users.find(search).toArray();
                res.send(result)

            }
            else {

                res.send({ message: 'unauthorized' })
            }


        })
        // user verify needed
        app.post('/pets', async (req, res) => {
            const pet = req.body;
            pet.createdAt = new Date();
            pet.adopted = false;

            const result = await database.collection('pets').insertOne(pet);
            res.send(result);
        });
        app.get('/pets', async (req, res) => {
            const email = req.query.email;
            if (email) {
                const cursor = pets.find({ email: email });
                const result = await cursor.toArray();
                res.send(result);
            }
            else{
                res.send({message:'NOT FOUND'})
            }
        })


        app.get('/pets', async (req, res) => {
            const result = await pets.find().toArray();
            res.send(result);
        })


        // admin verify needed

        app.get('/users/details', async (req, res) => {
            const result = await users.find().toArray();
            res.send(result)
        })

        // admin verify needed
        // ✅ Make a user admin
        app.patch('/users/admin/:id', async (req, res) => {
            const id = req.params.id;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = { $set: { role: 'admin' } };

            const result = await users.updateOne(filter, updateDoc);
            res.send(result);
        });
        // admin verify needed
        // ✅ Remove a user from admin
        app.patch('/users/remove-admin/:id', async (req, res) => {
            const id = req.params.id;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = { $set: { role: 'user' } };

            const result = await users.updateOne(filter, updateDoc);
            res.send(result);
        });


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



