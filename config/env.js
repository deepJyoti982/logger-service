import dotenv from 'dotenv';
dotenv.config();

const env = Object.freeze({
  node_env: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 9004,
  dbUrl: process.env.DB_URL,
  dbName: process.env.DB_NAME,
  jwtSecret: process.env.JWT_SECRET,
  notifierUrl: process.env.NOTIFIER_URL || 'http://localhost:9009',
  CRYPTO_SECRET_KEY: process.env.CRYPTO_SECRET_KEY || 'GARI_App@Dev',
  authUrl: process.env.AUTH_URL || 'http://localhost:9016',
  walletUrl: process.env.WALLET_URL || 'http://localhost:9080',
  paymentUrl: process.env.PAYMENT_URL || 'http://localhost:9010',
  kafkaBrokers: process.env.KAFKA_BROKERS?.split(',') || ['localhost:9092'],
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  mapServiceUrl: process.env.MAP_SERVICE_URL || 'http://localhost:9007',
  rideServiceUrl: process.env.RIDE_SERVICE_URL || 'http://localhost:9008',
  walletUrl: process.env.WALLET_URL || 'http://localhost:9080',
  paymentUrl: process.env.PAYMENT_URL || 'http://localhost:9010',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  mapServiceUrl: process.env.MAP_SERVICE_URL || 'http://localhost:9007',
  rideServiceUrl: process.env.RIDE_SERVICE_URL || 'http://localhost:9008',

  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSerect: process.env.CLOUDINARY_API_SECRET,

  /**********************LOGGER CONFIGURATION***************** */
  PARENTS_APPLICATION_NAME: "GET-A-RIDE",
  LOGGER_SETTINGS: {
    logger_generate_level: 2, //0=>NOTHING, 1=>ERROR ONLY, 2=>INFO AND ERROR BOTH
    logger_enable_write: true, //ENABLE LOGGER TO WRITE
    logger_error_write_all: true,
    generate_sql_query_log: true,
    logger_enable_application_name: '', //APPLICATION NAME IF WANT TO GENERATE LOGGER ONLY FOR THAT APPLICATION
    logger_enable_module_name: '', //MODULE NAME IF WANT TO GENERATE ONLY PARTICULAR MODULE'S LOGGER EXAMPLE: controller name
  },
});

export default env