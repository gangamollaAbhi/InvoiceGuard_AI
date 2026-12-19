const dns = require('dns');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');
const { USER_ROLES } = require('../src/constants/invoiceConstants');

dns.setServers(['8.8.8.8', '1.1.1.1']);

const ADMIN_EMAIL = 'admin@citycouncil.gov';
const ADMIN_PASSWORD = 'AdminPassword123!';
const ADMIN_NAME = 'City Council Admin';

async function seedAdmin() {
  try {
    await mongoose.connect(env.mongodbUri);
    let admin = await User.findOne({ email: ADMIN_EMAIL });
    if (admin) {
      admin.role = USER_ROLES.ADMIN;
      admin.isActive = true;
      await admin.save();
      console.log('Existing admin updated:', ADMIN_EMAIL);
    } else {
      admin = await User.create({
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        role: USER_ROLES.ADMIN,
        isActive: true,
      });
      console.log('Admin seeded:', ADMIN_EMAIL);
    }
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seedAdmin();

