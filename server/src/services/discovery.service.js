import mongoose from 'mongoose';
import { Charger } from '../models/charger.model.js';
import { AppError } from '../utils/appError.js';
import { getCache, setCache, generateCacheKey } from './cache.service.js';
import { logger } from '../utils/logger.js';

/**
 * Escape special characters in user input string for safe RegExp matching
 */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Calculate Great-Circle distance between two coordinates in kilometers (Haversine formula)
 */
export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

/**
 * Search and discover chargers with geospatial distance, filters, sorting, and pagination
 */
export const discoverChargers = async (params) => {
  const {
    latitude,
    longitude,
    radius = 10,
    search,
    city,
    location,
    chargerType,
    connectorType,
    chargingSpeed,
    minPrice,
    maxPrice,
    minPower,
    maxPower,
    amenities,
    sort = 'nearest',
    page = 1,
    limit = 20,
    strictCity
  } = params;

  // 1. Check Redis Cache First
  const cacheKey = generateCacheKey('chargers:discovery', params);
  const cachedResult = await getCache(cacheKey);
  if (cachedResult) {
    logger.debug(`Discovery cache HIT: [${cacheKey}]`);
    return cachedResult;
  }

  // 2. Resolve Coordinates: direct lat/lng or location geocoding
  let finalLat =
    latitude !== undefined && latitude !== null && !isNaN(Number(latitude))
      ? Number(latitude)
      : null;
  let finalLng =
    longitude !== undefined && longitude !== null && !isNaN(Number(longitude))
      ? Number(longitude)
      : null;
  let searchLocationLabel = null;

  if ((finalLat === null || finalLng === null) && location && typeof location === 'string' && location.trim()) {
    try {
      const { geocodeAddress } = await import('./geocoding.service.js');
      const geocoded = await geocodeAddress(location.trim());
      if (geocoded) {
        finalLat = geocoded.latitude;
        finalLng = geocoded.longitude;
        searchLocationLabel = geocoded.displayName;
      }
    } catch (gErr) {
      logger.warn(`Discovery location geocode warning: ${gErr.message}`);
    }
  }

  const hasCoordinates = finalLat !== null && finalLng !== null;

  // 3. Build Base Filter Query (CRITICAL RULE: Only ACTIVE + APPROVED)
  const filterQuery = {
    status: 'ACTIVE',
    verificationStatus: 'APPROVED'
  };

  // City filter: applied in non-geospatial mode, or when strictCity is explicitly requested.
  // In geospatial mode, spatial distance bounds the search without blocking neighboring locations.
  if (city && typeof city === 'string' && city.trim() && (!hasCoordinates || strictCity === 'true' || strictCity === true)) {
    filterQuery.city = new RegExp(`^${escapeRegex(city.trim())}$`, 'i');
  }

  if (search && typeof search === 'string' && search.trim()) {
    const safeTerm = escapeRegex(search.trim());
    const termRegex = new RegExp(safeTerm, 'i');
    filterQuery.$or = [
      { title: termRegex },
      { city: termRegex },
      { address: termRegex },
      { state: termRegex },
      { connectorType: termRegex },
      { chargerType: termRegex }
    ];
  }

  if (chargerType) {
    filterQuery.chargerType = chargerType;
  }

  if (connectorType) {
    filterQuery.connectorType = connectorType;
  }

  if (chargingSpeed) {
    filterQuery.chargingSpeed = chargingSpeed;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filterQuery['pricing.amount'] = {};
    if (minPrice !== undefined) filterQuery['pricing.amount'].$gte = Number(minPrice);
    if (maxPrice !== undefined) filterQuery['pricing.amount'].$lte = Number(maxPrice);
  }

  if (minPower !== undefined || maxPower !== undefined) {
    filterQuery.powerOutput = {};
    if (minPower !== undefined) filterQuery.powerOutput.$gte = Number(minPower);
    if (maxPower !== undefined) filterQuery.powerOutput.$lte = Number(maxPower);
  }

  if (amenities) {
    const amenitiesList = Array.isArray(amenities)
      ? amenities
      : String(amenities).split(',').map((a) => a.trim()).filter(Boolean);
    if (amenitiesList.length > 0) {
      filterQuery.amenities = { $all: amenitiesList };
    }
  }

  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (parsedPage - 1) * parsedLimit;

  let chargers = [];
  let total = 0;

  // 4. Execution: Geospatial vs Standard Query
  if (hasCoordinates) {
    const parsedLat = finalLat;
    const parsedLng = finalLng;
    const parsedRadiusKm = Math.min(100, Math.max(1, Number(radius) || 10));
    const maxDistanceMeters = parsedRadiusKm * 1000;

    // Define custom sorting stages if requested
    let sortStage = [];
    if (sort === 'price_asc') {
      sortStage = [{ $sort: { 'pricing.amount': 1, distanceMeters: 1 } }];
    } else if (sort === 'price_desc') {
      sortStage = [{ $sort: { 'pricing.amount': -1, distanceMeters: 1 } }];
    } else if (sort === 'power_desc') {
      sortStage = [{ $sort: { powerOutput: -1, distanceMeters: 1 } }];
    } else {
      // Default: Nearest
      sortStage = [{ $sort: { distanceMeters: 1 } }];
    }

    const pipeline = [
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [parsedLng, parsedLat] },
          distanceField: 'distanceMeters',
          maxDistance: maxDistanceMeters,
          spherical: true,
          query: filterQuery
        }
      },
      ...sortStage,
      {
        $facet: {
          metadata: [{ $count: 'total' }],
          data: [
            { $skip: skip },
            { $limit: parsedLimit },
            {
              $project: {
                _id: 1,
                title: 1,
                description: 1,
                address: 1,
                city: 1,
                state: 1,
                postalCode: 1,
                country: 1,
                location: 1,
                chargerType: 1,
                connectorType: 1,
                powerOutput: 1,
                powerUnit: 1,
                chargingSpeed: 1,
                pricing: 1,
                amenities: 1,
                images: 1,
                status: 1,
                verificationStatus: 1,
                ratingAverage: 1,
                ratingCount: 1,
                distanceMeters: 1,
                distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 1] },
                createdAt: 1
              }
            }
          ]
        }
      }
    ];

    const [aggregateResult] = await Charger.aggregate(pipeline);
    total = aggregateResult.metadata[0]?.total || 0;
    chargers = aggregateResult.data || [];
  } else {
    // Non-geospatial query (Search by city/text without GPS coordinates)
    total = await Charger.countDocuments(filterQuery);

    let mongoSort = { createdAt: -1 };
    if (sort === 'price_asc') {
      mongoSort = { 'pricing.amount': 1 };
    } else if (sort === 'price_desc') {
      mongoSort = { 'pricing.amount': -1 };
    } else if (sort === 'power_desc') {
      mongoSort = { powerOutput: -1 };
    } else {
      mongoSort = { createdAt: -1 };
    }

    chargers = await Charger.find(filterQuery)
      .select('-__v -host')
      .sort(mongoSort)
      .skip(skip)
      .limit(parsedLimit)
      .lean();
  }

  const result = {
    chargers,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.ceil(total / parsedLimit) || 1
    },
    searchLocation: hasCoordinates
      ? {
          latitude: finalLat,
          longitude: finalLng,
          radius: Number(radius) || 10,
          ...(searchLocationLabel ? { label: searchLocationLabel } : {})
        }
      : null
  };

  // 4. Save to Cache with 60s TTL
  await setCache(cacheKey, result, 60);

  return result;
};

/**
 * Get a specific publicly visible charger listing by ID
 * CRITICAL RULE: Returns ONLY if status === 'ACTIVE' AND verificationStatus === 'APPROVED'.
 * Otherwise returns 404 to avoid leaking internal states.
 */
export const getPublicChargerById = async (chargerId, userCoords = null) => {
  if (!mongoose.Types.ObjectId.isValid(chargerId)) {
    throw new AppError('Charger not found', 404);
  }

  const charger = await Charger.findOne({
    _id: chargerId,
    status: 'ACTIVE',
    verificationStatus: 'APPROVED'
  })
    .select('-__v -host')
    .lean();

  if (!charger) {
    throw new AppError('Charger listing not found', 404);
  }

  // Calculate distance from user location if coordinates provided
  if (
    userCoords &&
    userCoords.latitude !== undefined &&
    userCoords.longitude !== undefined &&
    !isNaN(Number(userCoords.latitude)) &&
    !isNaN(Number(userCoords.longitude)) &&
    charger.location?.coordinates
  ) {
    const [cLng, cLat] = charger.location.coordinates;
    charger.distanceKm = calculateDistanceKm(
      Number(userCoords.latitude),
      Number(userCoords.longitude),
      cLat,
      cLng
    );
  }

  return charger;
};
