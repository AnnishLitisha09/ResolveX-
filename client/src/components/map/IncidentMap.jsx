import { useEffect } from 'react';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default marker icon asset resolution when bundled with Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const DEFAULT_CENTER = [28.6139, 77.209];

function MapRecenter({ latitude, longitude }) {
  const map = useMap();

  useEffect(() => {
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      map.setView([latitude, longitude], map.getZoom(), { animate: true });
    }
  }, [latitude, longitude, map]);

  return null;
}

function MapClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(event) {
      onSelectLocation({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

export function LocationPickerMap({
  latitude,
  longitude,
  onSelectLocation,
  heightClass = 'h-72',
}) {
  const hasCoordinates = typeof latitude === 'number' && typeof longitude === 'number';
  const center = hasCoordinates ? [latitude, longitude] : DEFAULT_CENTER;

  return (
    <div className={`overflow-hidden rounded-xl border border-slate-300 ${heightClass}`}>
      <MapContainer center={center} zoom={13} className="h-full w-full z-0">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onSelectLocation={onSelectLocation} />
        {hasCoordinates ? <MapRecenter latitude={latitude} longitude={longitude} /> : null}
        {hasCoordinates ? (
          <Marker position={[latitude, longitude]}>
            <Popup>
              Selected Incident Location
              <br />
              {latitude.toFixed(5)}, {longitude.toFixed(5)}
            </Popup>
          </Marker>
        ) : null}
      </MapContainer>
    </div>
  );
}

export function ReadOnlyIncidentMap({
  latitude,
  longitude,
  address = '',
  heightClass = 'h-64',
}) {
  const validLat = typeof latitude === 'number' ? latitude : DEFAULT_CENTER[0];
  const validLng = typeof longitude === 'number' ? longitude : DEFAULT_CENTER[1];

  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
      <MapContainer center={[validLat, validLng]} zoom={15} className="h-full w-full z-0">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecenter latitude={validLat} longitude={validLng} />
        <Marker position={[validLat, validLng]}>
          <Popup>{address || `${validLat.toFixed(5)}, ${validLng.toFixed(5)}`}</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
