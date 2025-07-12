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
        // admin verify needed
        app.get('/admin/pets', async (req, res) => {
            try {
                const allPets = await pets.find().toArray();
                res.send(allPets);
            } catch (err) {
                res.status(500).send({ message: 'Error fetching pets' });
            }
        });
        // admin verify needed
        // Delete a pet by id
        app.delete('/admin/pets/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const result = await pets.deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (err) {
                res.status(500).send({ message: 'Error deleting pet' });
            }
        });
        // admin verify needed
        // Toggle adopted status
        app.patch('/admin/pets/:id/toggle-adopted', async (req, res) => {
            try {
                const id = req.params.id;
                const pet = await pets.findOne({ _id: new ObjectId(id) });
                if (!pet) return res.status(404).send({ message: 'Pet not found' });

                const updated = await pets.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { adopted: !pet.adopted } }
                );
                res.send(updated);
            } catch (err) {
                res.status(500).send({ message: 'Error updating adopted status' });
            }
        });
        // admin verify needed
        // Update pet info (example: name, category, location, shortDesc)
        app.patch('/admin/pets/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const updateFields = req.body; // validate this in production!
                const updated = await pets.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: updateFields }
                );
                res.send(updated);
            } catch (err) {
                res.status(500).send({ message: 'Error updating pet info' });
            }
        });
        // user verify needed
        app.get('/my_pets', async (req, res) => {
            const email = req.query.email;
            if (email) {
                const cursor = pets.find({ created_by_email: email });
                const result = await cursor.toArray();
                res.send(result);
            }
            else {
                res.send({ message: 'NOT FOUND' })
            }
        })


        app.get('/pets', async (req, res) => {
            const result = await pets.find().toArray();
            res.send(result);
        })
        app.post('/pets', async (req, res) => {
            const pet = req.body;
            pet.createdAt = new Date();
            pet.adopted = false;

            const result = await database.collection('pets').insertOne(pet);
            res.send(result);
        });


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

        app.get('/pets/:id', async (req, res) => {
            const { id } = req.params;
            const pet = await pets.findOne({ _id: new ObjectId(id) });
            res.send(pet);
        });

        // Update pet
        app.put('/pets/:id', async (req, res) => {
            const { id } = req.params;
            const updatedPet = req.body;
            const result = await pets.updateOne(
                { _id: new ObjectId(id) },
                { $set: updatedPet }
            );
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



