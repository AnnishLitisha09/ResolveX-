import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Crosshair, ImagePlus, MapPin, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { LocationPickerMap } from '../components/map/IncidentMap.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { createIncident } from '../services/incidentService.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  IMPACT_LEVEL_LIST,
  INCIDENT_CATEGORIES,
  MAX_IMAGES_PER_INCIDENT,
  MAX_IMAGE_SIZE_BYTES,
  RISK_LEVEL_LIST,
} from '../utils/constants.js';
import { formatFileSize } from '../utils/formatters.js';

export function ReportIncidentPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    title: '',
    category: INCIDENT_CATEGORIES[0],
    description: '',
    address: '',
    latitude: null,
    longitude: null,
    impactLevel: 'MODERATE',
    affectedPopulation: 10,
    reportedRisk: 'MODERATE',
  });
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [validationError, setValidationError] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const objectUrls = selectedFiles.map((file) => ({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
    }));
    setPreviews(objectUrls);

    return () => {
      objectUrls.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [selectedFiles]);

  const reverseGeocodeBestEffort = async (latitude, longitude) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
      );
      if (!response.ok) return;
      const data = await response.json();
      if (data?.display_name) {
        setFormData((prev) =>
          prev.address.trim() ? prev : { ...prev, address: data.display_name.slice(0, 280) }
        );
      }
    } catch {
      // Non-blocking: user can always type or edit address manually
    }
  };

  const handleSelectMapLocation = ({ latitude, longitude }) => {
    setFormData((prev) => ({ ...prev, latitude, longitude }));
    reverseGeocodeBestEffort(latitude, longitude);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      showToast({
        type: 'error',
        title: 'Geolocation unavailable',
        message: 'Your browser does not support GPS location lookup. Click on the map instead.',
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Number(position.coords.latitude.toFixed(6));
        const longitude = Number(position.coords.longitude.toFixed(6));
        handleSelectMapLocation({ latitude, longitude });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        showToast({
          type: 'error',
          title: 'Location permission denied',
          message: 'Click directly on the map to pin the incident location.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleFileChange = (event) => {
    const incoming = Array.from(event.target.files || []);
    if (incoming.length === 0) return;

    const combined = [...selectedFiles, ...incoming];
    if (combined.length > MAX_IMAGES_PER_INCIDENT) {
      showToast({
        type: 'error',
        title: 'Too many images',
        message: `You can attach up to ${MAX_IMAGES_PER_INCIDENT} images per report.`,
      });
      event.target.value = '';
      return;
    }

    for (const file of incoming) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has?.(file.type) && !ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
        showToast({
          type: 'error',
          title: 'Unsupported file type',
          message: `"${file.name}" must be a JPEG, PNG, or WebP image.`,
        });
        event.target.value = '';
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        showToast({
          type: 'error',
          title: 'File too large',
          message: `"${file.name}" exceeds the 5 MB image limit.`,
        });
        event.target.value = '';
        return;
      }
    }

    setSelectedFiles(combined);
    event.target.value = '';
  };

  const removeFile = (index) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validateForm = () => {
    if (formData.title.trim().length < 5) {
      return 'Incident title must be at least 5 characters.';
    }
    if (formData.description.trim().length < 10) {
      return 'Detailed description must be at least 10 characters.';
    }
    if (formData.address.trim().length < 3) {
      return 'Please enter a street address or landmark description.';
    }
    if (typeof formData.latitude !== 'number' || typeof formData.longitude !== 'number') {
      return 'Please select the incident location on the interactive map.';
    }
    return '';
  };

  const handleRequestSubmit = (event) => {
    event.preventDefault();
    const error = validateForm();
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError('');
    setIsConfirmOpen(true);
  };

  const handleConfirmedSubmit = async () => {
    setIsSubmitting(true);
    try {
      const payload = new FormData();
      payload.append('title', formData.title.trim());
      payload.append('category', formData.category);
      payload.append('description', formData.description.trim());
      payload.append('address', formData.address.trim());
      payload.append('latitude', String(formData.latitude));
      payload.append('longitude', String(formData.longitude));
      payload.append('impactLevel', formData.impactLevel);
      payload.append('affectedPopulation', String(formData.affectedPopulation || 0));
      payload.append('reportedRisk', formData.reportedRisk);

      for (const file of selectedFiles) {
        payload.append('images', file);
      }

      const response = await createIncident(payload);
      const createdId = response.data?.incident?._id;
      const suggestionCount = response.data?.duplicateSuggestions?.length || 0;
      setIsConfirmOpen(false);
      showToast({
        type: suggestionCount > 0 ? 'info' : 'success',
        title:
          suggestionCount > 0
            ? 'Incident submitted — similar report(s) found'
            : 'Incident reported',
        message:
          suggestionCount > 0
            ? `Found ${suggestionCount} similar incident(s). Review and confirm if you wish to link your report.`
            : 'Your report has been logged and assigned an SLA timeline.',
      });
      navigate(createdId ? `/citizen/incidents/${createdId}` : '/citizen', { replace: true });
    } catch (err) {
      setIsConfirmOpen(false);
      const detailMessage = err.errors?.length
        ? err.errors.map((e) => e.message).join(' ')
        : err.message;
      setValidationError(detailMessage || 'Failed to submit incident.');
      showToast({ type: 'error', title: 'Submission failed', message: detailMessage });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            to="/citizen"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Reports
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Report a Community Incident
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Provide clear details, pin the location on the map, and attach optional photo evidence.
          </p>
        </div>
      </div>

      {validationError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {validationError}
        </div>
      ) : null}

      <form
        onSubmit={handleRequestSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="incident-title" className="block text-sm font-medium text-slate-700">
              Incident Title
            </label>
            <input
              id="incident-title"
              name="title"
              type="text"
              required
              value={formData.title}
              onChange={(event) => setFormData((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="e.g., Large pothole blocking eastbound lane"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="incident-category" className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="incident-category"
              name="category"
              value={formData.category}
              onChange={(event) =>
                setFormData((prev) => ({ ...prev, category: event.target.value }))
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              {INCIDENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="incident-address" className="block text-sm font-medium text-slate-700">
              Location Address / Landmark
            </label>
            <input
              id="incident-address"
              name="address"
              type="text"
              required
              value={formData.address}
              onChange={(event) =>
                setFormData((prev) => ({ ...prev, address: event.target.value }))
              }
              placeholder="e.g., 42 Oak Avenue near Central Park"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="incident-description"
              className="block text-sm font-medium text-slate-700"
            >
              Detailed Description
            </label>
            <textarea
              id="incident-description"
              name="description"
              rows={4}
              required
              value={formData.description}
              onChange={(event) =>
                setFormData((prev) => ({ ...prev, description: event.target.value }))
              }
              placeholder="Describe severity, safety risks, and helpful landmarks..."
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
            <div>
              <label htmlFor="incident-impact" className="block text-sm font-medium text-slate-700">
                Estimated Impact
              </label>
              <select
                id="incident-impact"
                value={formData.impactLevel}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, impactLevel: event.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {IMPACT_LEVEL_LIST.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="incident-population" className="block text-sm font-medium text-slate-700">
                Est. Affected People
              </label>
              <input
                id="incident-population"
                type="number"
                min={0}
                value={formData.affectedPopulation}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, affectedPopulation: event.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="incident-risk" className="block text-sm font-medium text-slate-700">
                Reported Risk
              </label>
              <select
                id="incident-risk"
                value={formData.reportedRisk}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, reportedRisk: event.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {RISK_LEVEL_LIST.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Pin Location on Map</h2>
              <p className="text-xs text-slate-500">
                Click anywhere on the map to set exact coordinates.
              </p>
            </div>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {isLocating ? 'Locating...' : 'Use Current Location'}
            </button>
          </div>

          <LocationPickerMap
            latitude={formData.latitude}
            longitude={formData.longitude}
            onSelectLocation={handleSelectMapLocation}
          />

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-mono">
              <MapPin className="h-3.5 w-3.5 text-indigo-600" />
              {typeof formData.latitude === 'number' && typeof formData.longitude === 'number'
                ? `Lat: ${formData.latitude.toFixed(6)}, Lng: ${formData.longitude.toFixed(6)}`
                : 'No map coordinates selected yet'}
            </span>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Photo Evidence (Optional)</h2>
            <p className="text-xs text-slate-500">
              Up to {MAX_IMAGES_PER_INCIDENT} images (JPEG, PNG, or WebP, max 5 MB each).
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
            <ImagePlus className="h-6 w-6 text-indigo-600" />
            <span className="mt-2 text-sm font-medium text-slate-700">
              Click to select incident photos
            </span>
            <span className="mt-0.5 text-xs text-slate-500">
              {selectedFiles.length} / {MAX_IMAGES_PER_INCIDENT} selected
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {previews.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-5">
              {previews.map((item, index) => (
                <div
                  key={`${item.name}-${index}`}
                  className="relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <img src={item.url} alt={item.name} className="h-24 w-full object-cover" />
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px] text-slate-600">
                    <span className="truncate">{formatFileSize(item.size)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => removeFile(index)}
                      className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
          <Link
            to="/citizen"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            Submit Incident Report
          </button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title="Submit Incident Report?"
        description={`Confirm submitting "${formData.title.trim()}" under ${formData.category} at ${formData.address.trim()}.`}
        confirmLabel="Confirm & Submit"
        isLoading={isSubmitting}
        onConfirm={handleConfirmedSubmit}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
}
