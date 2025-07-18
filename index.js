const express = require('express');
const app = express();
const cors = require('cors');
let admin = require("firebase-admin");
const port = process.env.PORT || 3000
require('dotenv').config()
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const uri = process.env.URI;
const Stripe = require('stripe');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);





const decodedKey = Buffer.from(process.env.FB_KEY, 'base64').toString('utf8');
let serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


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
const donationCampaigns = database.collection('donation_campaigns');
const donations = database.collection('donations');


async function run() {
    try {

        // middlewares

        const verifyUser = async (req, res, next) => {

            const authHeader = req.headers.authorization;


            if (!authHeader) {
                return res.status(401).send({ message: 'unauthorized access' })
            }
            const token = authHeader.split(' ')[1];


            if (!token) {
                return res.status(401).send({ message: 'unauthorized access' })
            }

            // verify the token
            try {
                const decoded = await admin.auth().verifyIdToken(token);
                req.decoded = decoded;
                next();
            }
            catch (error) {
                return res.status(403).send({ message: 'forbidden access' })
            }
        }


        const verifyAdmin = async (req, res, next) => {
            const email = req.decoded.email;
            const query = { email }
            const user = await users.findOne(query);


            if (!user || user.role !== 'admin') {
                return res.status(403).send({ message: 'forbidden access' })
            }
            next();
        }







        // Store contact messages
        app.post('/contact', async (req, res) => {
            const { name, email, message } = req.body;

            if (!name || !email || !message) {
                return res.status(400).send({ message: 'All fields are required' });
            }

            try {
                const result = await database.collection('contact_messages').insertOne({
                    name,
                    email,
                    message,
                    submittedAt: new Date(),
                });
                res.send({ success: true, insertedId: result.insertedId });
            } catch (error) {
                console.error('Error saving contact message:', error);
                res.status(500).send({ message: 'Failed to save message' });
            }
        });


        app.post('/users', async (req, res) => {
            const info = req.body;
            const existingUser = await users.findOne({ email: info.email });


            if (existingUser) {
                return res.send({ message: 'Email already exists' });
            }

            const result = await users.insertOne(info);
            res.send(result);
        });

        app.get('/users', verifyUser, async (req, res) => {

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
        app.get('/admin/pets', verifyUser, verifyAdmin, async (req, res) => {
            try {
                const allPets = await pets.find().toArray();
                res.send(allPets);
            } catch (err) {
                res.status(500).send({ message: 'Error fetching pets' });
            }
        });
        // admin verify needed
        // Delete a pet by id
        app.delete('/admin/pets/:id', verifyUser, verifyAdmin, async (req, res) => {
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
        app.patch('/admin/pets/:id/toggle-adopted', verifyUser, verifyAdmin, async (req, res) => {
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
        app.patch('/admin/pets/:id', verifyUser, verifyAdmin, async (req, res) => {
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
        app.get('/my_pets', verifyUser, async (req, res) => {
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
        app.post('/pets', verifyUser, async (req, res) => {
            const pet = req.body;
            pet.createdAt = new Date();
            pet.adopted = false;

            const result = await database.collection('pets').insertOne(pet);
            res.send(result);
        });


        // admin verify needed

        app.get('/users/details', verifyUser, verifyAdmin, async (req, res) => {
            const result = await users.find().toArray();
            res.send(result)
        })

        // admin verify needed
        // ✅ Make a user admin
        app.patch('/users/admin/:id', verifyUser, verifyAdmin, async (req, res) => {
            const id = req.params.id;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = { $set: { role: 'admin' } };

            const result = await users.updateOne(filter, updateDoc);
            res.send(result);
        });
        // admin verify needed
        // ✅ Remove a user from admin
        app.patch('/users/remove-admin/:id', verifyUser, verifyAdmin, async (req, res) => {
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
        // user verify needed

        app.put('/pets/:id', verifyUser, async (req, res) => {
            const { id } = req.params;
            const updatedPet = req.body;
            const result = await pets.updateOne(
                { _id: new ObjectId(id) },
                { $set: updatedPet }
            );
            res.send(result);
        });

        // user verify needed
        app.post('/adoption-requests', verifyUser, async (req, res) => {
            const data = req.body;
            const result = await database.collection('adoption_requests').insertOne(data);
            res.send(result);
        });
        // user verify needed
        app.delete('/my_pets/:id', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const result = await database.collection('pets').deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (error) {
                res.status(500).send({ message: 'Failed to delete pet' });
            }
        });









        // user verify needed
        app.get('/adoption-requests/count', verifyUser, async (req, res) => {
            const ownerEmail = req.query.owner_email;
            if (!ownerEmail) return res.status(400).send({ message: 'Missing owner email' });

            try {
                // Join pets + adoption requests
                const pets = await database.collection('pets').find({ created_by_email: ownerEmail }).toArray();
                const petIds = pets.map(p => p._id.toString());

                const count = await database.collection('adoption_requests').countDocuments({
                    pet_id: { $in: petIds },
                    status: 'pending'
                });

                res.send({ count });
            } catch (err) {
                res.status(500).send({ message: 'Failed to count requests' });
            }
        });


        // user verify needed
        app.get('/adoption-requests/received', verifyUser, async (req, res) => {
            const ownerEmail = req.query.owner_email;

            if (!ownerEmail) {
                return res.status(400).send({ message: 'Missing owner email' });
            }

            try {
                const pets = await database.collection('pets').find({ created_by_email: ownerEmail }).toArray();
                const petIds = pets.map(p => p._id.toString());

                const requests = await database.collection('adoption_requests').find({
                    pet_id: { $in: petIds }
                }).toArray();

                res.send(requests);
            } catch (error) {
                console.error(error);
                res.status(500).send({ message: 'Failed to fetch adoption requests' });
            }
        });

        // user verify needed
        // GET /adoption-requests?pet_id=...&req_submit_email=...
        app.get('/adoption-requests', verifyUser, async (req, res) => {
            const { pet_id, req_submit_email } = req.query;

            if (!pet_id || !req_submit_email) {
                return res.status(400).send({ message: 'Missing pet_id or req_submit_email query parameters' });
            }

            try {
                const requests = await database.collection('adoption_requests').find({
                    pet_id,
                    req_submit_email
                }).toArray();

                res.send(requests);
            } catch (error) {
                console.error('Error fetching adoption requests:', error);
                res.status(500).send({ message: 'Failed to fetch adoption requests' });
            }
        });



        // user verify needed
        // Accept adoption request: update request accepted=true & pet adopted=true
        app.patch('/adoption-requests/:id/accept', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const adoptionRequestsColl = database.collection('adoption_requests');
                const petsColl = database.collection('pets');

                // Update adoption request to accepted:true
                const updateRequestResult = await adoptionRequestsColl.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { accepted: true } }
                );

                // Find the adoption request to get pet_id
                const adoptionRequest = await adoptionRequestsColl.findOne({ _id: new ObjectId(id) });
                if (!adoptionRequest) {
                    return res.status(404).send({ message: 'Adoption request not found' });
                }

                // Update pet adopted to true
                const updatePetResult = await petsColl.updateOne(
                    { _id: new ObjectId(adoptionRequest.pet_id) },
                    { $set: { adopted: true } }
                );

                res.send({ updateRequestResult, updatePetResult });
            } catch (err) {
                console.error(err);
                res.status(500).send({ message: 'Failed to accept adoption request' });
            }
        });
        // user verify needed
        // Reject adoption request: delete request
        app.delete('/adoption-requests/:id', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const adoptionRequestsColl = database.collection('adoption_requests');
                const deleteResult = await adoptionRequestsColl.deleteOne({ _id: new ObjectId(id) });
                res.send(deleteResult);
            } catch (err) {
                console.error(err);
                res.status(500).send({ message: 'Failed to reject adoption request' });
            }
        });

        // user verify needed 
        // Get all adoption requests submitted by a user with status info
        app.get('/adoption-requests/submitted', verifyUser, async (req, res) => {
            const userEmail = req.query.user_email;
            if (!userEmail) {
                return res.status(400).send({ message: 'Missing user email' });
            }

            try {
                const requests = await database.collection('adoption_requests').find({ req_submit_email: userEmail }).toArray();

                // Map to include status text
                const requestsWithStatus = requests.map(req => ({
                    ...req,
                    status: req.accepted ? 'Approved' : 'Under Review',
                }));

                res.send(requestsWithStatus);
            } catch (error) {
                console.error(error);
                res.status(500).send({ message: 'Failed to fetch submitted adoption requests' });
            }
        });

        // user verify needed
        // Delete adoption request by id (cancel request)
        app.delete('/adoption-requests/:id/cancel', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const result = await database.collection('adoption_requests').deleteOne({ _id: new ObjectId(id) });
                if (result.deletedCount === 0) {
                    return res.status(404).send({ message: 'Adoption request not found' });
                }
                res.send({ message: 'Adoption request cancelled successfully' });
            } catch (error) {
                console.error(error);
                res.status(500).send({ message: 'Failed to cancel adoption request' });
            }
        });



        // user verify needed






        app.post('/donation-campaigns', verifyUser, async (req, res) => {
            const {
                petName,
                petPicture,
                maxDonationAmount,
                lastDate,
                shortDesc,
                longDesc,
                createdAt,
                createdByEmail
            } = req.body;
            console.log(req.body)

            if (
                !petName ||
                !petPicture ||
                !maxDonationAmount ||
                !lastDate ||
                !shortDesc ||
                !longDesc ||
                !createdAt ||
                !createdByEmail
            ) {
                return res.status(400).send({ message: 'All fields are required' });
            }

            try {
                const campaign = {
                    petName,
                    petPicture,
                    maxDonationAmount: Number(maxDonationAmount),
                    lastDate,
                    shortDesc,
                    longDesc,
                    createdAt: new Date(createdAt),
                    createdByEmail,
                    totalDonated: 0,
                    status: 'active', // for pause/resume
                    donors: [], // optional if you want to track donors
                };

                const result = await donationCampaigns.insertOne(campaign);
                res.status(201).send({ success: true, insertedId: result.insertedId });
            } catch (err) {
                console.error('Failed to create campaign:', err);
                res.status(500).send({ message: 'Failed to create campaign' });
            }
        });

        //  admin verify needed

        // Get all contact messages
        app.get('/contact', async (req, res) => {
            try {
                const messages = await database.collection('contact_messages').find().sort({ submittedAt: -1 }).toArray();
                res.send(messages);
            } catch (err) {
                res.status(500).send({ message: 'Error fetching messages' });
            }
        });
        //  admin verify needed

        // Delete a message by ID
        app.delete('/contact/:id', verifyUser, verifyAdmin, async (req, res) => {
            try {
                const { id } = req.params;
                const result = await database.collection('contact_messages').deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (err) {
                res.status(500).send({ message: 'Failed to delete message' });
            }
        });





        // 📌 Get all donation campaigns created by the logged-in user
        app.get('/donation-campaigns/mine', verifyUser, async (req, res) => {
            const email = req.query.email;
            if (!email) {
                return res.status(400).send({ message: 'Missing email' });
            }
            try {
                const campaigns = await donationCampaigns
                    .find({ createdByEmail: email })
                    .sort({ createdAt: -1 })
                    .toArray();
                res.send(campaigns);
            } catch (err) {
                res.status(500).send({ message: 'Failed to fetch campaigns' });
            }
        });

        // 📌 Pause or unpause a donation campaign
        app.patch('/donation-campaigns/:id/toggle', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const campaign = await donationCampaigns.findOne({ _id: new ObjectId(id) });
                if (!campaign) {
                    return res.status(404).send({ message: 'Campaign not found' });
                }
                const newStatus = campaign.status === 'active' ? 'paused' : 'active';
                const result = await donationCampaigns.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { status: newStatus } }
                );
                res.send(result);
            } catch (err) {
                res.status(500).send({ message: 'Failed to toggle campaign status' });
            }
        });

        // 📌 Update donation campaign info
        app.put('/donation-campaigns/:id', verifyUser, async (req, res) => {
            const id = req.params.id;
            const update = req.body;

            try {
                const result = await donationCampaigns.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: update },
                    { upsert: true } // <-- added this
                );
                res.send(result);
            } catch (err) {

                res.status(500).send({ message: 'Failed to update campaign' });
            }
        });


        // 📌 Get donors for a specific campaign
        app.get('/donation-campaigns/:id/donors', verifyUser, async (req, res) => {
            const id = req.params.id;
            try {
                const campaign = await donationCampaigns.findOne({ _id: new ObjectId(id) });
                if (!campaign) {
                    return res.status(404).send({ message: 'Campaign not found' });
                }
                res.send(campaign.donors || []);
            } catch (err) {
                res.status(500).send({ message: 'Failed to fetch donors' });
            }
        });

        // Admin: Get all donation campaigns
        app.get('/donation-campaigns/all', verifyUser, verifyAdmin, async (req, res) => {
            try {
                const campaigns = await donationCampaigns.find().sort({ createdAt: -1 }).toArray();
                res.send(campaigns);
            } catch (err) {
                res.status(500).send({ message: 'Failed to fetch campaigns' });
            }
        });
        // DELETE /donation-campaigns/:id
        app.delete('/donation-campaigns/:id', verifyUser, verifyAdmin, async (req, res) => {
            const id = req.params.id;
            try {
                const result = await donationCampaigns.deleteOne({ _id: new ObjectId(id) });
                if (result.deletedCount === 1) {
                    res.send({ message: 'Campaign deleted', deletedCount: 1 });
                } else {
                    res.status(404).send({ message: 'Campaign not found' });
                }
            } catch (err) {
                res.status(500).send({ message: 'Failed to delete campaign' });
            }
        });



        // PUT /donation-campaigns/:id - update campaign by id (admin protected)
        // app.put('/donation-campaigns/:id', verifyAdmin, async (req, res) => {
        //     const { id } = req.params;
        //     const updateData = req.body;

        //     try {
        //         const result = await donationCampaigns.updateOne(
        //             { _id: new ObjectId(id) },
        //             { $set: updateData }
        //         );

        //         if (result.matchedCount === 0) {
        //             return res.status(404).send({ message: 'Campaign not found' });
        //         }

        //         res.send({ message: 'Campaign updated successfully' });
        //     } catch (err) {
        //         console.error('Update campaign error:', err);
        //         res.status(500).send({ message: 'Failed to update campaign' });
        //     }
        // });

        app.get('/my_donations', verifyUser, async (req, res) => {
            const email = req.query.email;
            const query = {}
            if (email) {
                query.email = email;
                const result = await donations.find(query).toArray();
                res.send(result);
            } else {
                res.status(400).send({ message: 'unauthorized' });
            }

        })


        app.get('/donation-campaigns/:id', async (req, res) => {
            const id = req.params.id;

            const query = { _id: new ObjectId(id) }

            const result = await donationCampaigns.findOne(query);

            res.send(result)

        });
        app.get('/donation-campaigns', async (req, res) => {
            try {
                // Parse pagination query params with defaults
                const page = parseInt(req.query.page) || 1;
                const limit = parseInt(req.query.limit) || 6;
                const skip = (page - 1) * limit;

                // Query campaigns sorted by createdAt descending
                // No filtering on status so both active and paused appear
                const campaignsCursor = donationCampaigns
                    .find({})
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit);

                const campaigns = await campaignsCursor.toArray();

                // Optional: get total count for client-side pagination if needed
                const totalCount = await donationCampaigns.countDocuments();

                res.send({
                    page,
                    limit,
                    totalCount,
                    campaigns,
                });
            } catch (error) {
                console.error('Failed to fetch donation campaigns:', error);
                res.status(500).send({ message: 'Failed to fetch donation campaigns' });
            }
        });





        // Create PaymentIntent route
        app.post('/create-payment-intent', async (req, res) => {
            const { amount } = req.body;

            try {
                if (!amount || isNaN(amount)) {
                    return res.status(400).json({ error: 'Invalid amount' });
                }

                const paymentIntent = await stripe.paymentIntents.create({
                    amount: Math.round(amount), // should be in cents
                    currency: 'usd',
                    automatic_payment_methods: {
                        enabled: true,
                    },
                });

                res.send({ clientSecret: paymentIntent.client_secret });
            } catch (error) {
                console.error('Stripe Error:', error.message);
                res.status(500).json({ error: error.message });
            }
        });

        app.post('/my_donations', verifyUser, async (req, res) => {
            const donation = req.body;

            const result = await donations.insertOne(donation);
            res.send(result)
        })

        // Admin-only: Get aggregated dashboard stats
        app.get('/admin/dashboard-stats', verifyUser, verifyAdmin, async (req, res) => {
            try {
                const totalUsers = await users.estimatedDocumentCount();
                const totalPets = await pets.estimatedDocumentCount();
                const adoptedPets = await pets.countDocuments({ adopted: true });
                const totalCampaigns = await donationCampaigns.estimatedDocumentCount();

                const donationAgg = await donations.aggregate([
                    {
                        $group: {
                            _id: null,
                            totalDonatedAmount: { $sum: "$amount" },
                            totalDonations: { $sum: 1 }
                        }
                    }
                ]).toArray();

                const { totalDonatedAmount = 0, totalDonations = 0 } = donationAgg[0] || {};

                const pendingRequests = await database.collection('adoption_requests').countDocuments({
                    accepted: { $ne: true }
                });

                res.send({
                    totalUsers,
                    totalPets,
                    adoptedPets,
                    totalCampaigns,
                    totalDonations,
                    totalDonatedAmount,
                    pendingRequests
                });


            } catch (error) {
                console.error('Admin dashboard aggregation error:', error);
                res.status(500).send({ message: 'Failed to get admin stats' });
            }
        });


        // Add this inside your run() function, after other routes

        app.get('/user/dashboard-stats', verifyUser, async (req, res) => {
            const userEmail = req.query.email;
            if (!userEmail) {
                return res.status(400).send({ message: 'Missing email query parameter' });
            }

            try {
                // 1. Count pets created by user
                const totalPets = await pets.countDocuments({ created_by_email: userEmail });

                // 2. Fetch all adoption requests submitted by user
                const userRequests = await database
                    .collection('adoption_requests')
                    .find({ req_submit_email: userEmail })
                    .toArray();

                const totalRequests = userRequests.length;
                const approvedRequests = userRequests.filter(r => r.accepted).length;
                const pendingRequests = totalRequests - approvedRequests;

                // 3. Count donation campaigns created by user
                const totalCampaigns = await donationCampaigns.countDocuments({ createdByEmail: userEmail });

                // 4. Fetch all donations made by user and sum amount
                const userDonations = await donations.find({ email: userEmail }).toArray();
                const totalDonations = userDonations.length;
                const totalDonatedAmount = userDonations.reduce((sum, d) => sum + (d.amount || 0), 0);

                res.send({
                    totalPets,
                    totalRequests,
                    approvedRequests,
                    pendingRequests,
                    totalCampaigns,
                    totalDonations,
                    totalDonatedAmount,
                });
            } catch (error) {
                console.error('Error fetching user dashboard stats:', error);
                res.status(500).send({ message: 'Failed to fetch user dashboard stats' });
            }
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



