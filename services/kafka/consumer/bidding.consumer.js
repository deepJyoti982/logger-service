import { consumer } from '../../../config/kafka.js';

export const biddingRideConsumer = async () => {
    await consumer.connect();
    console.log("User consumer connected");
    await consumer.subscribe({ topic: 'bidding-ride', fromBeginning: true });
    console.log("User consumer subscribed to bidding-ride");
    await consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            console.log(topic, "===>>", partition)
            const { key, value } = message
            console.log(key.toString(), JSON.parse(value.toString()))
        }
    });
};