const dns = require('dns');
const mongoose = require('mongoose');
const env = require('./env');

// Fix Node.js querySrv ECONNREFUSED on Windows networks for mongodb+srv://
dns.setServers(['8.8.8.8', '1.1.1.1']);

async function connectDB() {
  try {
    const conn = await mongoose.connect(env.mongodbUri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    throw error;
  }
}

module.exports = connectDB;

