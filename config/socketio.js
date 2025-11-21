import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";

let io;

export async function initSocketIO(server) {
    io = new Server(server, { cors: { origin: "*" } });

    const pubClient = createClient({
        password: process.env.REDIS_PASSWORD,
        socket: {
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT,
        },
    });
    await pubClient.connect();

    const subClient = pubClient.duplicate();
    await subClient.connect();

    io.adapter(createAdapter(pubClient, subClient));

    console.log("Socket initiated.")
    io.on("connection", (socket) => {
        console.log("Client connected:", socket.id);

        socket.on("joinRoom", (conversationId) => {
            socket.join(conversationId);
            console.log(`Client ${socket.id} joined room ${conversationId}`);
        });

        socket.on("disconnect", () => {
            console.log("Client disconnected:", socket.id);
        });
    });

    return io;
}

export function getIO() {
    if (!io) {
        throw new Error("Socket.IO not initialized. Call initSocketIO(server) first.");
    }
    return io;
}
