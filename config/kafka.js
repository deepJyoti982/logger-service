import { Kafka, Partitioners } from 'kafkajs';
import env from './env.js'

export const kafka = new Kafka({
    clientId: 'user-service',
    brokers: env.kafkaBrokers,
    logLevel: 2, // ERROR level only
    retry: {
        initialRetryTime: 300,
        retries: 8,
        maxRetryTime: 5000
    }
});

export const producer = kafka.producer({
    createPartitioner: Partitioners.LegacyPartitioner, // Silences the warning
    allowAutoTopicCreation: false
});

export const consumer = kafka.consumer({
    groupId: 'bidding-user-group',
    sessionTimeout: 30000,      // 30 seconds
    rebalanceTimeout: 60000,    // 60 seconds
    heartbeatInterval: 5000,    // 5 seconds
    maxBytesPerPartition: 1048576, // 1MB
    maxBytes: 5242880,          // 5MB total
    maxWaitTimeInMs: 5000       // 5 seconds
});