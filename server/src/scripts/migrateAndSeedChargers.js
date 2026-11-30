import mongoose from 'mongoose';
import { Charger } from '../models/charger.model.js';
import { User } from '../models/user.model.js';
import { config } from '../config/env.js';
import { invalidateChargerDiscoveryCache } from '../services/cache.service.js';

export const migrateAndSeedChargers = async () => {
  console.log('=== EV-SHARE CHARGER GEOLOCATION MIGRATION & SEED SCRIPT ===');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(config.mongodbUri);
    console.log(`Connected to MongoDB at: ${config.mongodbUri}`);
  }

  // Ensure 2dsphere geospatial index exists
  await Charger.collection.createIndex({ location: '2dsphere' });
  console.log('✓ 2dsphere index verified on Charger collection');

  // 1. Audit and migrate existing chargers with invalid/out-of-bounds coordinates
  const existingChargers = await Charger.find({});
  console.log(`Found ${existingChargers.length} existing chargers in database:`);

  for (const c of existingChargers) {
    const coords = c.location?.coordinates;
    const isMissing = !coords || coords.length !== 2;
    const [lng, lat] = coords || [0, 0];

    // India coordinates range: Longitude 68 to 98, Latitude 8 to 38
    const isOutOfBounds = lng < 68 || lng > 98 || lat < 8 || lat > 38;

    if (isMissing || isOutOfBounds) {
      console.log(`- Charger [${c._id}] "${c.title}" in "${c.city}" has invalid coordinates: [${coords}]`);

      // Determine corrected coordinates based on address/city
      let newLng = 77.2090;
      let newLat = 28.6139;

      const cityLower = (c.city || '').toLowerCase();
      const addrLower = (c.address || '').toLowerCase();

      if (cityLower.includes('kanpur') || addrLower.includes('mandhana') || addrLower.includes('mandhna')) {
        newLng = 80.2372;
        newLat = 26.5458;
      } else if (cityLower.includes('haryana') || cityLower.includes('gurugram') || cityLower.includes('gurgaon') || addrLower.includes('sector 43')) {
        newLng = 77.0867;
        newLat = 28.4526;
        if (cityLower === 'haryana') {
          c.city = 'Gurugram';
        }
      } else if (cityLower.includes('noida')) {
        newLng = 77.3639;
        newLat = 28.6258;
      }

      c.location = {
        type: 'Point',
        coordinates: [newLng, newLat]
      };
      c.status = 'ACTIVE';
      c.verificationStatus = 'APPROVED';
      await c.save();
      console.log(`  ✓ Updated to valid coordinates: [${newLng}, ${newLat}], City: "${c.city}", Status: ACTIVE, Verification: APPROVED`);
    } else {
      console.log(`  ✓ Charger [${c._id}] "${c.title}" already has valid coordinates: [${lng}, ${lat}]`);
    }
  }

  // 2. Ensure test host user exists to associate with seed chargers
  let hostUser = await User.findOne({ role: 'host' });
  if (!hostUser) {
    hostUser = await User.create({
      name: 'Default Host',
      email: 'host@evshare.com',
      mobile: '+919876543210',
      password: 'Password@123',
      role: 'host',
      status: 'active'
    });
    console.log(`Created default host account: ${hostUser.email}`);
  }

  // 3. Ensure verified chargers exist for each key location: Noida, Gurugram, Delhi, Kanpur
  const targetLocations = [
    {
      title: 'Noida Sector 62 EV Fast Hub',
      description: 'Ultra-fast public charging hub near Logix Cyber Park and Metro Station.',
      address: 'Plot B-9, Sector 62',
      city: 'Noida',
      state: 'Uttar Pradesh',
      postalCode: '201309',
      country: 'India',
      location: {
        type: 'Point',
        coordinates: [77.3639, 28.6258] // [longitude, latitude]
      },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 60,
      chargingSpeed: 'RAPID',
      pricing: { type: 'PER_KWH', amount: 16.5, currency: 'INR' },
      amenities: ['Parking', 'Restroom', 'WiFi', 'CCTV', 'Waiting Area', 'Food'],
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    },
    {
      title: 'Cyber City Rapid Charger',
      description: 'Dedicated high-speed EV charging stations in DLF Cyber City.',
      address: 'DLF Cyber City, Building 10',
      city: 'Gurugram',
      state: 'Haryana',
      postalCode: '122002',
      country: 'India',
      location: {
        type: 'Point',
        coordinates: [77.0878, 28.4908] // [longitude, latitude]
      },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 22,
      chargingSpeed: 'FAST',
      pricing: { type: 'PER_KWH', amount: 14.0, currency: 'INR' },
      amenities: ['Covered Parking', 'CCTV', 'Security', 'Restroom', 'Food'],
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    },
    {
      title: 'Connaught Place EV Supercharger',
      description: 'Central Delhi fast charging facility located in Inner Circle CP.',
      address: 'Block B, Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      country: 'India',
      location: {
        type: 'Point',
        coordinates: [77.2167, 28.6315] // [longitude, latitude]
      },
      chargerType: 'DC_FAST',
      connectorType: 'CCS2',
      powerOutput: 50,
      chargingSpeed: 'RAPID',
      pricing: { type: 'PER_KWH', amount: 18.0, currency: 'INR' },
      amenities: ['Parking', 'CCTV', 'Restroom', 'Waiting Area', 'Food', 'Security'],
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    },
    {
      title: 'Kanpur Central Rapid Charge',
      description: 'Reliable fast charging station near Kanpur Central Station & Mall Road.',
      address: 'Station Road, Cantonment',
      city: 'Kanpur',
      state: 'Uttar Pradesh',
      postalCode: '208001',
      country: 'India',
      location: {
        type: 'Point',
        coordinates: [80.3507, 26.4539] // [longitude, latitude]
      },
      chargerType: 'WALLBOX',
      connectorType: 'TYPE_2',
      powerOutput: 11,
      chargingSpeed: 'NORMAL',
      pricing: { type: 'PER_KWH', amount: 13.5, currency: 'INR' },
      amenities: ['Parking', 'CCTV', 'Restroom'],
      status: 'ACTIVE',
      verificationStatus: 'APPROVED'
    }
  ];

  for (const item of targetLocations) {
    const existing = await Charger.findOne({ title: item.title });
    if (!existing) {
      await Charger.create({
        ...item,
        host: hostUser._id
      });
      console.log(`✓ Created verified charger: "${item.title}" in ${item.city} [${item.location.coordinates}]`);
    } else {
      existing.location = item.location;
      existing.status = 'ACTIVE';
      existing.verificationStatus = 'APPROVED';
      await existing.save();
      console.log(`✓ Verified existing charger: "${item.title}" in ${item.city} [${item.location.coordinates}]`);
    }
  }

  // 4. Invalidate Redis and in-memory discovery cache
  await invalidateChargerDiscoveryCache();
  console.log('✓ Discovery cache invalidated successfully');

  const allActive = await Charger.find({ status: 'ACTIVE', verificationStatus: 'APPROVED' }).select('title city location');
  console.log(`\nMigration complete. Total active & approved chargers: ${allActive.length}`);
  for (const c of allActive) {
    console.log(`- "${c.title}" | City: ${c.city} | GeoJSON [lng, lat]: [${c.location.coordinates[0]}, ${c.location.coordinates[1]}]`);
  }
};

// Execute if run directly
if (process.argv[1]?.endsWith('migrateAndSeedChargers.js')) {
  migrateAndSeedChargers()
    .then(() => {
      console.log('Migration script finished successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
