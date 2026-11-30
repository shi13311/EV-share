import { logger } from '../utils/logger.js';
import { getCache, setCache } from './cache.service.js';
import { Charger } from '../models/charger.model.js';

/**
 * Predefined geographic coordinates for major Indian cities, hubs, and regions.
 * Guarantees zero-latency, infallible local resolution without external API dependency.
 */
const KNOWN_LOCATIONS = [
  {
    aliases: ['noida', 'sector 62', 'sector 62 noida', 'gautam buddha nagar'],
    name: 'Sector 62, Noida, Uttar Pradesh, India',
    city: 'Noida',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 28.6258,
    longitude: 77.3639
  },
  {
    aliases: ['central noida', 'noida city', 'sector 18 noida'],
    name: 'Noida, Uttar Pradesh, India',
    city: 'Noida',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 28.5706,
    longitude: 77.3272
  },
  {
    aliases: ['greater noida'],
    name: 'Greater Noida, Uttar Pradesh, India',
    city: 'Greater Noida',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 28.4744,
    longitude: 77.5040
  },
  {
    aliases: ['gurugram', 'gurgaon', 'cyber city', 'sector 29 gurugram', 'dlf phase 2'],
    name: 'Gurugram, Haryana, India',
    city: 'Gurugram',
    state: 'Haryana',
    country: 'India',
    latitude: 28.4595,
    longitude: 77.0266
  },
  {
    aliases: ['sector 43 gurugram', 'sector 43 haryana', 'sector 43'],
    name: 'Sector 43, Gurugram, Haryana, India',
    city: 'Gurugram',
    state: 'Haryana',
    country: 'India',
    latitude: 28.4526,
    longitude: 77.0867
  },
  {
    aliases: ['connaught place', 'cp', 'cp delhi'],
    name: 'Connaught Place, New Delhi, Delhi, India',
    city: 'New Delhi',
    state: 'Delhi',
    country: 'India',
    latitude: 28.6315,
    longitude: 77.2167
  },
  {
    aliases: ['delhi', 'new delhi', 'delhi ncr'],
    name: 'New Delhi, Delhi, India',
    city: 'New Delhi',
    state: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.2090
  },
  {
    aliases: ['nehru place', 'nehru place delhi'],
    name: 'Nehru Place, New Delhi, Delhi, India',
    city: 'New Delhi',
    state: 'Delhi',
    country: 'India',
    latitude: 28.5494,
    longitude: 77.2533
  },
  {
    aliases: ['kanpur', 'kanpur city', 'kanpur central', 'green park kanpur', 'mall road kanpur'],
    name: 'Kanpur, Uttar Pradesh, India',
    city: 'Kanpur',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.4609,
    longitude: 80.3218
  },
  {
    aliases: ['mandhana', 'mandhna', 'mandhana kanpur'],
    name: 'Mandhana, Kanpur, Uttar Pradesh, India',
    city: 'Kanpur',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.5458,
    longitude: 80.2372
  },
  {
    aliases: ['lucknow', 'lucknow city', 'hazratganj'],
    name: 'Lucknow, Uttar Pradesh, India',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 26.8467,
    longitude: 80.9462
  },
  {
    aliases: ['bengaluru', 'bangalore', 'koramangala', 'indiranagar', 'whitefield'],
    name: 'Bengaluru, Karnataka, India',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    latitude: 12.9716,
    longitude: 77.5946
  },
  {
    aliases: ['mumbai', 'bombay', 'bandra', 'andheri'],
    name: 'Mumbai, Maharashtra, India',
    city: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    latitude: 19.0760,
    longitude: 72.8777
  },
  {
    aliases: ['pune', 'hinjewadi', 'kothrud'],
    name: 'Pune, Maharashtra, India',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    latitude: 18.5204,
    longitude: 73.8567
  },
  {
    aliases: ['hyderabad', 'secunderabad', 'hitec city', 'gachibowli'],
    name: 'Hyderabad, Telangana, India',
    city: 'Hyderabad',
    state: 'Telangana',
    country: 'India',
    latitude: 17.3850,
    longitude: 78.4867
  },
  {
    aliases: ['chennai', 'madras'],
    name: 'Chennai, Tamil Nadu, India',
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India',
    latitude: 13.0827,
    longitude: 80.2707
  },
  {
    aliases: ['kolkata', 'calcutta'],
    name: 'Kolkata, West Bengal, India',
    city: 'Kolkata',
    state: 'West Bengal',
    country: 'India',
    latitude: 22.5726,
    longitude: 88.3639
  },
  {
    aliases: ['jaipur', 'pink city'],
    name: 'Jaipur, Rajasthan, India',
    city: 'Jaipur',
    state: 'Rajasthan',
    country: 'India',
    latitude: 26.9124,
    longitude: 75.7873
  },
  {
    aliases: ['ahmedabad'],
    name: 'Ahmedabad, Gujarat, India',
    city: 'Ahmedabad',
    state: 'Gujarat',
    country: 'India',
    latitude: 23.0225,
    longitude: 72.5714
  },
  {
    aliases: ['chandigarh'],
    name: 'Chandigarh, India',
    city: 'Chandigarh',
    state: 'Chandigarh',
    country: 'India',
    latitude: 30.7333,
    longitude: 76.7794
  },
  {
    aliases: ['faridabad'],
    name: 'Faridabad, Haryana, India',
    city: 'Faridabad',
    state: 'Haryana',
    country: 'India',
    latitude: 28.4089,
    longitude: 77.3178
  },
  {
    aliases: ['ghaziabad'],
    name: 'Ghaziabad, Uttar Pradesh, India',
    city: 'Ghaziabad',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 28.6692,
    longitude: 77.4538
  }
];

// Mutex / timestamp for rate-limiting external geocoding requests (max 1 request per 1.1s for Nominatim)
let lastExternalRequestTime = 0;
const EXTERNAL_RATE_LIMIT_MS = 1100;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Check known predefined locations dictionary
 */
const findKnownLocation = (normalizedQuery) => {
  const clean = normalizedQuery.toLowerCase().trim();

  // 1. Exact match on alias
  for (const loc of KNOWN_LOCATIONS) {
    if (loc.aliases.some((alias) => alias.toLowerCase() === clean)) {
      return loc;
    }
  }

  // 2. Substring match on alias (e.g., "sector 62 in noida" or "noida up")
  for (const loc of KNOWN_LOCATIONS) {
    if (loc.aliases.some((alias) => clean.includes(alias.toLowerCase()))) {
      return loc;
    }
  }

  return null;
};

/**
 * Geocode an address/area string to geographic coordinates
 *
 * @param {string} address - Freeform location, city, area, or landmark
 * @returns {Promise<{ latitude: number, longitude: number, displayName: string, city: string, source: string } | null>}
 */
export const geocodeAddress = async (address) => {
  if (!address || typeof address !== 'string' || !address.trim()) {
    return null;
  }

  const cleanQuery = address.trim();
  const cacheKey = `geocoding:${cleanQuery.toLowerCase()}`;

  // 1. Check Redis / Memory cache first
  try {
    const cached = await getCache(cacheKey);
    if (cached) {
      logger.debug(`Geocoding cache HIT for [${cleanQuery}]`);
      return { ...cached, source: 'cache' };
    }
  } catch (err) {
    logger.warn(`Geocoding cache read error: ${err.message}`);
  }

  // 2. Check predefined known Indian locations lookup table
  const known = findKnownLocation(cleanQuery);
  if (known) {
    const result = {
      latitude: known.latitude,
      longitude: known.longitude,
      displayName: known.name,
      city: known.city,
      state: known.state,
      country: known.country,
      source: 'predefined'
    };
    await setCache(cacheKey, result, 86400); // 24 hours TTL
    return result;
  }

  // 3. External Geocoding Provider
  // If an external API key is provided, use it (OpenCage, Mapbox, Google, LocationIQ)
  const apiKey = process.env.GEOCODING_API_KEY;
  const provider = (process.env.GEOCODING_PROVIDER || 'nominatim').toLowerCase().trim();

  try {
    if (apiKey && provider === 'opencage') {
      const url = `https://api.opencagedata.com/geocode/v1/json?q=${encodeURIComponent(cleanQuery)}&key=${apiKey}&limit=1&countrycode=in`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = await res.json();
        const hit = data.results?.[0];
        if (hit?.geometry) {
          const result = {
            latitude: hit.geometry.lat,
            longitude: hit.geometry.lng,
            displayName: hit.formatted,
            city: hit.components?.city || hit.components?.state_district || hit.components?.state || cleanQuery,
            source: 'opencage'
          };
          await setCache(cacheKey, result, 86400);
          return result;
        }
      }
    } else {
      // OpenStreetMap Nominatim with strict rate limiting
      const now = Date.now();
      const elapsed = now - lastExternalRequestTime;
      if (elapsed < EXTERNAL_RATE_LIMIT_MS) {
        await delay(EXTERNAL_RATE_LIMIT_MS - elapsed);
      }
      lastExternalRequestTime = Date.now();

      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanQuery)}&limit=1&addressdetails=1`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'EV-Share-App/1.0 (evshare-platform@evshare.org)',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(5000)
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const hit = data[0];
          const lat = parseFloat(hit.lat);
          const lon = parseFloat(hit.lon);

          if (!isNaN(lat) && !isNaN(lon)) {
            const cityName =
              hit.address?.city ||
              hit.address?.town ||
              hit.address?.municipality ||
              hit.address?.county ||
              cleanQuery;

            const result = {
              latitude: lat,
              longitude: lon,
              displayName: hit.display_name,
              city: cityName,
              source: 'nominatim'
            };
            await setCache(cacheKey, result, 86400);
            return result;
          }
        }
      }
    }
  } catch (extErr) {
    logger.warn(`External geocoding failed for [${cleanQuery}]: ${extErr.message}`);
  }

  // 4. Fallback: Check if any charger in MongoDB matches this city/address
  try {
    const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingCharger = await Charger.findOne({
      $or: [
        { city: new RegExp(`^${escaped}$`, 'i') },
        { address: new RegExp(escaped, 'i') }
      ],
      'location.coordinates': { $exists: true, $size: 2 }
    }).lean();

    if (existingCharger?.location?.coordinates) {
      const [lng, lat] = existingCharger.location.coordinates;
      const result = {
        latitude: lat,
        longitude: lng,
        displayName: `${existingCharger.city}, India (from charger listings)`,
        city: existingCharger.city,
        source: 'database_fallback'
      };
      await setCache(cacheKey, result, 3600); // 1 hour TTL
      return result;
    }
  } catch (dbErr) {
    logger.warn(`Database geocoding fallback error: ${dbErr.message}`);
  }

  return null;
};
