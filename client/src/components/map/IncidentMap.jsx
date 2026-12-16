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

const PRIORITY_MARKER_COLORS = {
  CRITICAL: { bg: '#e11d48', border: '#9f1239' },
  HIGH: { bg: '#ea580c', border: '#9a3412' },
  MEDIUM: { bg: '#d97706', border: '#92400e' },
  LOW: { bg: '#475569', border: '#1e293b' },
};

function createPriorityMarkerIcon(priorityLevel, isOverdue = false) {
  const palette = PRIORITY_MARKER_COLORS[priorityLevel] || PRIORITY_MARKER_COLORS.MEDIUM;
  const ring = isOverdue ? 'box-shadow: 0 0 0 4px rgba(225,29,72,0.35);' : 'box-shadow: 0 2px 6px rgba(15,23,42,0.35);';
  return L.divIcon({
    className: 'resolvex-priority-marker',
    html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:${palette.bg};border:2.5px solid ${isOverdue ? '#ffffff' : palette.border};${ring}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
  });
}

function FitBoundsController({ incidents }) {
  const map = useMap();

  useEffect(() => {
    const coords = incidents
      .map((item) => item?.location)
      .filter(
        (loc) =>
          loc &&
          typeof loc.latitude === 'number' &&
          typeof loc.longitude === 'number' &&
          Number.isFinite(loc.latitude) &&
          Number.isFinite(loc.longitude)
      )
      .map((loc) => [loc.latitude, loc.longitude]);

    if (coords.length === 1) {
      map.setView(coords[0], 14, { animate: true });
    } else if (coords.length > 1) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [incidents, map]);

  return null;
}

export function IncidentMarkersMap({
  incidents = [],
  onSelectIncident,
  heightClass = 'h-[520px]',
}) {
  const firstLoc = incidents[0]?.location;
  const initialCenter =
    firstLoc && typeof firstLoc.latitude === 'number' && typeof firstLoc.longitude === 'number'
      ? [firstLoc.latitude, firstLoc.longitude]
      : DEFAULT_CENTER;

  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-200 ${heightClass}`}>
      <MapContainer center={initialCenter} zoom={12} className="z-0 h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsController incidents={incidents} />
        {incidents.map((incident) => {
          const lat = incident.location?.latitude;
          const lng = incident.location?.longitude;
          if (typeof lat !== 'number' || typeof lng !== 'number') return null;

          return (
            <Marker
              key={incident._id}
              position={[lat, lng]}
              icon={createPriorityMarkerIcon(incident.priorityLevel, incident.isOverdue)}
            >
              <Popup minWidth={230}>
                <div className="space-y-1.5 text-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                      {incident.priorityLevel}
                    </span>
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      {incident.status}
                    </span>
                    {incident.isOverdue ? (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        OVERDUE
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{incident.title}</p>
                  <p className="text-xs text-slate-500">{incident.category}</p>
                  {incident.location?.address ? (
                    <p className="text-xs text-slate-600">{incident.location.address}</p>
                  ) : null}
                  {onSelectIncident ? (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(incident)}
                      className="mt-1 inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Open Incident Details
                    </button>
                  ) : null}
                </div>
              </Popup>
            </Marker>
          );
        })}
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
