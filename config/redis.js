import { createClient } from 'redis';

class RedisClient {
    constructor() {
        this.client = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
        this.client.on('error', (err) => console.error('Redis error:', err));
        this.client.connect();
    }


    async geoAdd(key, member, lat, long) {
        return await this.client.geoAdd(key, {
            latitude: lat,
            longitude: long,
            member
        });
    }

    async geoSearch(key, userLat, userLng, radiusMeters = 2000) {
        return await this.client.geoSearch(key, {
            longitude: userLng,
            latitude: userLat,
            radius: radiusMeters,
            unit: "m",
            WITHDIST: true,
            COUNT: 10,
            SORT: "ASC"
        });
    }
}

const redisClient = new RedisClient();

export default redisClient;