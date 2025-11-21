import app from './app.js';
import config from './config/env.js';
import { connectDB } from './config/db.js';
import { createUserIndexes } from './models/indexes.js';
import http from "http";
import { initSocketIO } from "./config/socketio.js";
import { biddingRideConsumer } from './services/kafka/consumer/bidding.consumer.js';

const PORT = config.port;

(async () => {
  try {
    //socket.io initiated
    const server = http.createServer(app);
    await initSocketIO(server);

    // Kafka consumer starter
    await biddingRideConsumer().catch(console.error);

    const db = await connectDB();
    await createUserIndexes(db);

    const modeEmoji = config.env === 'production' ? '🟢' : '⚙️';
    const modeLabel = config.env === 'production' ? 'PRODUCTION' : 'DEVELOPMENT';

    server.listen(PORT, () => {
      console.log(`${modeEmoji} User Service running on port ${PORT} in ${modeLabel} mode`);
    });
  } catch (error) {
    console.error('❌ Failed to start User Service:', error.message);
    process.exit(1);
  }
})();
