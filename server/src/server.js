const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`InvoiceGuard AI Server running on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

