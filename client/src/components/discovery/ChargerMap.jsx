import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * Custom SVG DivIcon Generators for Crisp, Self-Contained Leaflet Markers
 */
const createUserLocationIcon = () =>
  L.divIcon({
    className: 'user-location-marker',
    html: `
      <div class="user-marker-pulse"></div>
      <div class="user-marker-dot"></div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  });

const createChargerIcon = (isSelected = false) =>
  L.divIcon({
    className: `charger-marker ${isSelected ? 'selected' : ''}`,
    html: `
      <div class="charger-pin ${isSelected ? 'pin-active' : ''}">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
      </div>
    `,
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -40]
  });

export const ChargerMap = ({
  chargers = [],
  userLocation = null,
  selectedCharger = null,
  onSelectCharger = () => {},
  radius = 10,
  center = [28.6139, 77.2090], // Default center: Delhi NCR
  zoom = 12
}) => {
  const navigate = useNavigate();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const userRadiusCircleRef = useRef(null);

  // 1. Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter = userLocation
      ? [userLocation.latitude, userLocation.longitude]
      : center;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: zoom,
      zoomControl: true
    });

    // OpenStreetMap Free Tile Layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    // Layer group for charger pins
    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Update User Location Marker & Search Radius Circle
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userLocation?.latitude && userLocation?.longitude) {
      const userCoords = [userLocation.latitude, userLocation.longitude];

      // Update or create user marker
      if (!userMarkerRef.current) {
        userMarkerRef.current = L.marker(userCoords, {
          icon: createUserLocationIcon(),
          zIndexOffset: 1000
        })
          .addTo(map)
          .bindPopup('<strong>Your Search Location</strong>');
      } else {
        userMarkerRef.current.setLatLng(userCoords);
      }

      // Update or create radius circle
      const radiusMeters = (Number(radius) || 10) * 1000;
      if (!userRadiusCircleRef.current) {
        userRadiusCircleRef.current = L.circle(userCoords, {
          radius: radiusMeters,
          color: '#2563eb',
          fillColor: '#3b82f6',
          fillOpacity: 0.08,
          weight: 1.5,
          dashArray: '4, 6'
        }).addTo(map);
      } else {
        userRadiusCircleRef.current.setLatLng(userCoords);
        userRadiusCircleRef.current.setRadius(radiusMeters);
      }
    } else {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (userRadiusCircleRef.current) {
        userRadiusCircleRef.current.remove();
        userRadiusCircleRef.current = null;
      }
    }
  }, [userLocation, radius]);

  // 3. Render Charger Markers & Popups
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();

    chargers.forEach((charger) => {
      if (!charger.location?.coordinates || charger.location.coordinates.length !== 2) return;

      const [lng, lat] = charger.location.coordinates;
      const isSelected = selectedCharger?._id === charger._id;

      const marker = L.marker([lat, lng], {
        icon: createChargerIcon(isSelected),
        title: charger.title
      });

      // Marker popup content with public information only (no host email or phone)
      const popupContent = document.createElement('div');
      popupContent.className = 'map-popup-card';
      const connFormatted = charger.connectorType === 'TYPE_2' ? 'Type 2 AC' : charger.connectorType === 'CCS2' ? 'CCS2 DC' : charger.connectorType || 'Standard';
      const priceUnit = charger.pricing?.type === 'PER_KWH' ? 'kWh' : 'hr';
      popupContent.innerHTML = `
        <div class="popup-title">${charger.title}</div>
        <div class="popup-meta">
          <span>${charger.city}</span>
          ${charger.distanceKm !== undefined ? `<span>• <strong>${charger.distanceKm} km</strong></span>` : ''}
        </div>
        <div class="popup-specs">
          <span class="popup-badge">${charger.chargerType === 'HOME_AC' ? 'Home AC' : charger.chargerType || 'Station'}</span>
          <span class="popup-badge popup-badge-conn">${connFormatted}</span>
          <span class="popup-badge popup-badge-power">${charger.powerOutput} kW</span>
        </div>
        <div class="popup-price">₹${charger.pricing?.amount} / ${priceUnit}</div>
        <button type="button" class="popup-btn popup-nav-btn">View Details &rarr;</button>
      `;

      const navBtn = popupContent.querySelector('.popup-nav-btn');
      if (navBtn) {
        navBtn.addEventListener('click', (e) => {
          e.preventDefault();
          navigate(`/driver/chargers/${charger._id}`);
        });
      }

      marker.bindPopup(popupContent);

      marker.on('click', () => {
        onSelectCharger(charger);
      });

      markersGroup.addLayer(marker);
    });
  }, [chargers, selectedCharger, onSelectCharger]);

  // 4. Viewport positioning: center on selected charger, user location, or fit markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (selectedCharger?.location?.coordinates) {
      const [lng, lat] = selectedCharger.location.coordinates;
      map.flyTo([lat, lng], 14, { duration: 0.8 });
    } else if (userLocation?.latitude && userLocation?.longitude) {
      const validChargers = chargers.filter(
        (c) => c.location?.coordinates && c.location.coordinates.length === 2
      );

      if (validChargers.length > 0) {
        // Fit bounds including user location and nearby chargers
        const latLngs = [
          [userLocation.latitude, userLocation.longitude],
          ...validChargers.map((c) => [c.location.coordinates[1], c.location.coordinates[0]])
        ];
        const bounds = L.latLngBounds(latLngs);
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
      } else {
        // No chargers: smoothly fly to the searched location
        const zoomLevel = radius <= 5 ? 13 : radius <= 15 ? 12 : radius <= 30 ? 11 : 10;
        map.flyTo([userLocation.latitude, userLocation.longitude], zoomLevel, { duration: 0.8 });
      }
    } else if (chargers.length > 0) {
      const validChargers = chargers.filter(
        (c) => c.location?.coordinates && c.location.coordinates.length === 2
      );
      if (validChargers.length > 0) {
        const bounds = L.latLngBounds(
          validChargers.map((c) => [c.location.coordinates[1], c.location.coordinates[0]])
        );
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
      }
    }
  }, [selectedCharger, userLocation, chargers, radius]);

  return (
    <div className="map-wrapper">
      <div ref={mapContainerRef} className="leaflet-map-canvas" />
    </div>
  );
};

export default ChargerMap;
