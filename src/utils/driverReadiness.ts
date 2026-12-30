import {
  DeviceLocationInfo,
  DriverChecklistItem,
  DriverReadinessKey,
  DriverReadinessReport,
  DriverRegistrationData,
  LocationStatus,
} from '../types/ride';
import {
  isInPakistanBounds,
  resolveNearestPakistanLocation,
  sanitizeLocationLabel,
} from './deviceLocation';
import { formatINR } from './fare';

export const DRIVER_GPS_STALE_MS = 10 * 60 * 1000;

export function countDriverDocGroups(profile: DriverRegistrationData): {
  docsCount: number;
  hasCnicGroup: boolean;
  hasLicenseGroup: boolean;
  hasVehiclePhotoGroup: boolean;
  hasVehicleDocGroup: boolean;
  hasLiveSelfieGroup: boolean;
  missingDocGroups: string[];
} {
  const d = profile.documents || {};
  const hasCnicFront = Boolean(d.cnicFront || profile.hasCnicFront || profile.cnicFrontDocId);
  const hasCnicBack = Boolean(d.cnicBack || profile.hasCnicBack || profile.cnicBackDocId);
  const hasLicenseFront = Boolean(d.licenseFront || profile.hasLicenseFront);
  const hasLicenseBack = Boolean(d.licenseBack || profile.hasLicenseBack);
  const hasVehicleFront = Boolean(d.vehiclePhotoFront || profile.hasVehiclePhotoFront);
  const hasVehicleSide = Boolean(d.vehiclePhotoSide || profile.hasVehiclePhotoSide);
  const hasVehicleDoc = Boolean(d.vehicleDocument || profile.hasVehicleDocument);
  const hasLiveSelfie = Boolean(d.liveSelfie || profile.hasPhoto || profile.livePhotoDocId);

  const hasCnicGroup = hasCnicFront && hasCnicBack;
  const hasLicenseGroup = hasLicenseFront && hasLicenseBack;
  const hasVehiclePhotoGroup = hasVehicleFront && hasVehicleSide;
  const hasVehicleDocGroup = hasVehicleDoc;
  const hasLiveSelfieGroup = hasLiveSelfie;

  const missingDocGroups: string[] = [];
  if (!hasCnicGroup) missingDocGroups.push('CNIC Front & Back');
  if (!hasLicenseGroup) missingDocGroups.push('Driving License Front & Back');
  if (!hasVehiclePhotoGroup) missingDocGroups.push('Vehicle Photos (Front & Side)');
  if (!hasVehicleDocGroup) missingDocGroups.push('Vehicle Registration Document');
  if (!hasLiveSelfieGroup) missingDocGroups.push('Live Selfie');

  const computedCount = [
    hasCnicGroup,
    hasLicenseGroup,
    hasVehiclePhotoGroup,
    hasVehicleDocGroup,
    hasLiveSelfieGroup,
  ].filter(Boolean).length;

  const docsCount = Math.max(
    computedCount,
    typeof profile.docsCount === 'number' && Number.isFinite(profile.docsCount)
      ? Math.min(5, Math.max(0, profile.docsCount))
      : 0
  );

  return {
    docsCount,
    hasCnicGroup,
    hasLicenseGroup,
    hasVehiclePhotoGroup,
    hasVehicleDocGroup,
    hasLiveSelfieGroup,
    missingDocGroups,
  };
}

export function evaluateDriverReadiness(params: {
  driverProfile: DriverRegistrationData;
  walletBalance: number;
  walletLoaded: boolean;
  locationStatus: LocationStatus;
  locationStatusMessage?: string;
  userLocationInfo: DeviceLocationInfo | null;
  manualDriverCity?: string | null;
  nowMs?: number;
}): DriverReadinessReport {
  const {
    driverProfile,
    walletBalance,
    walletLoaded,
    locationStatus,
    locationStatusMessage,
    userLocationInfo,
    manualDriverCity,
    nowMs = Date.now(),
  } = params;

  const { docsCount, missingDocGroups } = countDriverDocGroups(driverProfile);

  // 1. Registration / KYC
  const regStatus = driverProfile.registrationStatus;
  const registrationReady = regStatus === 'verified';
  const registrationItem: DriverChecklistItem = {
    key: 'registration',
    title: 'Registration & Admin Approval',
    ready: registrationReady,
    blocksOnline: true,
    blocksAccept: true,
    statusLabel:
      regStatus === 'verified'
        ? 'Verified'
        : regStatus === 'submitted'
        ? 'Pending Review'
        : regStatus === 'rejected'
        ? 'Rejected'
        : 'Incomplete',
    detail:
      regStatus === 'verified'
        ? 'Admin approved & verified.'
        : regStatus === 'submitted'
        ? 'Submitted for Admin approval. Going online unlocks after approval.'
        : regStatus === 'rejected'
        ? driverProfile.rejectionReason
          ? `Rejected: ${driverProfile.rejectionReason}`
          : 'Rejected by Admin — update and resubmit your KYC details.'
        : 'Upload CNIC front/back & live camera selfie and submit for Admin verification.',
  };

  // 2. Vehicle & Required Documents
  const missingVehicleFields: string[] = [];
  if (!driverProfile.vehicleModel?.trim()) missingVehicleFields.push('Vehicle Model');
  if (!driverProfile.plateNumber?.trim()) missingVehicleFields.push('Plate Number');
  if (!driverProfile.licenseNumber?.trim()) missingVehicleFields.push('License Number');

  const vehicleDocsReady = missingVehicleFields.length === 0 && docsCount >= 5;
  const missingSummaryParts = [
    ...(missingVehicleFields.length > 0 ? [missingVehicleFields.join(', ')] : []),
    ...(missingDocGroups.length > 0 ? [`Docs (${docsCount}/5): ${missingDocGroups.join(', ')}`] : []),
  ];
  const vehicleItem: DriverChecklistItem = {
    key: 'vehicle',
    title: 'Vehicle & Documents (5/5)',
    ready: vehicleDocsReady,
    blocksOnline: true,
    blocksAccept: true,
    statusLabel: vehicleDocsReady ? `Complete (${docsCount}/5)` : `${docsCount}/5 Docs`,
    detail: vehicleDocsReady
      ? `${driverProfile.vehicleModel} · ${driverProfile.plateNumber} · Lic ${driverProfile.licenseNumber}`
      : `Add ${missingSummaryParts.join(' · ')}.`,
  };

  // 3. Location (Fresh GPS inside Pakistan OR valid Pakistan coords / explicit manual Punjab city)
  const gpsCoordsValid = Boolean(
    userLocationInfo && isInPakistanBounds(userLocationInfo.lat, userLocationInfo.lng)
  );
  const gpsAgeMs = userLocationInfo ? nowMs - userLocationInfo.timestamp : Infinity;
  const gpsFresh = gpsCoordsValid && gpsAgeMs <= DRIVER_GPS_STALE_MS;

  const profileCoordsValid = Boolean(
    isInPakistanBounds(driverProfile.lat, driverProfile.lng)
  );
  const sanitizedProfileCity = sanitizeLocationLabel(driverProfile.city, {
    lat: driverProfile.lat,
    lng: driverProfile.lng,
  });
  const sanitizedManualCity = sanitizeLocationLabel(manualDriverCity);

  let resolvedCityLabel = 'Arifwala, Punjab';
  if (gpsCoordsValid && userLocationInfo) {
    resolvedCityLabel = `${
      sanitizeLocationLabel(userLocationInfo.city, userLocationInfo) ||
      resolveNearestPakistanLocation(userLocationInfo.lat, userLocationInfo.lng).entry.name
    }, Punjab`;
  } else if (sanitizedManualCity && !/new\s*york/i.test(sanitizedManualCity)) {
    resolvedCityLabel = `${sanitizedManualCity}, Punjab`;
  } else if (profileCoordsValid && driverProfile.lat != null && driverProfile.lng != null) {
    resolvedCityLabel = `${resolveNearestPakistanLocation(driverProfile.lat, driverProfile.lng).entry.name}, Punjab`;
  } else if (sanitizedProfileCity && !/new\s*york/i.test(sanitizedProfileCity)) {
    resolvedCityLabel = `${sanitizedProfileCity}, Punjab`;
  }

  const hasValidLiveGps = locationStatus === 'gps_live' && gpsFresh;
  const hasManualPunjabFallback = Boolean(
    sanitizedManualCity && !/new\s*york/i.test(sanitizedManualCity)
  );
  const hasValidIpPakistan = locationStatus === 'ip_online' && gpsCoordsValid;
  const locationReady =
    hasValidLiveGps || hasManualPunjabFallback || hasValidIpPakistan;

  const locationStatusLabel = hasValidLiveGps
    ? 'Live GPS'
    : hasManualPunjabFallback
    ? 'City Selected'
    : hasValidIpPakistan
    ? 'Online Area'
    : locationStatus === 'checking'
    ? 'Checking GPS'
    : locationStatus === 'blocked'
    ? 'GPS Blocked'
    : 'Location Needed';

  const locationDetail = hasValidLiveGps
    ? `Live GPS locked · ${resolvedCityLabel}`
    : hasManualPunjabFallback
    ? `Active Punjab city fallback · ${resolvedCityLabel}`
    : hasValidIpPakistan
    ? `Pakistan area detected · ${resolvedCityLabel}`
    : locationStatus === 'checking'
    ? 'Requesting browser GPS location…'
    : locationStatus === 'blocked'
    ? locationStatusMessage ||
      'GPS permission is blocked in browser settings. Use Live Locator to select your Punjab city.'
    : profileCoordsValid
    ? `Last area near ${resolvedCityLabel} — tap Live Locator to lock GPS or confirm city.`
    : 'Tap Live Locator to allow GPS or select your Punjab city to go online.';

  const locationItem: DriverChecklistItem = {
    key: 'location',
    title: 'Live Driver Location',
    ready: locationReady,
    blocksOnline: true,
    blocksAccept: true,
    statusLabel: locationStatusLabel,
    detail: locationDetail,
    ctaLabel: 'Live Locator',
  };

  // 4. Wallet (FINAL RULE: Online allowed at Rs. 0 or negative; accepting rides requires walletBalance > 0)
  const walletDueAmount = walletLoaded && walletBalance < 0 ? Math.abs(walletBalance) : 0;
  const canAcceptWallet = walletLoaded && walletBalance > 0;
  const walletItem: DriverChecklistItem = {
    key: 'wallet',
    title: 'Driver Wallet & Acceptance',
    ready: canAcceptWallet,
    blocksOnline: false,
    blocksAccept: true,
    statusLabel: !walletLoaded
      ? 'Checking…'
      : walletBalance < 0
      ? `Due ${formatINR(walletDueAmount)}`
      : formatINR(walletBalance),
    detail: !walletLoaded
      ? 'Checking live wallet balance… Online allowed at Rs. 0.'
      : walletBalance < 0
      ? `Online allowed at Rs. 0; ride acceptance locked until top-up. Pending commission due ${formatINR(walletDueAmount)} will settle first on top-up.`
      : walletBalance === 0
      ? 'Online allowed at Rs. 0; ride acceptance locked until top-up. Commission & tax deduct on ride completion.'
      : `Balance ${formatINR(walletBalance)} · Ready to accept rides (commission & tax deduct on ride completion).`,
  };

  const items: DriverChecklistItem[] = [
    registrationItem,
    vehicleItem,
    locationItem,
    walletItem,
  ];

  const onlineBlockers: DriverReadinessKey[] = items
    .filter((it) => it.blocksOnline && !it.ready)
    .map((it) => it.key);

  const canGoOnline = onlineBlockers.length === 0;
  const canAcceptRides = canGoOnline && canAcceptWallet;

  return {
    canGoOnline,
    canAcceptRides,
    onlineBlockers,
    items,
    docsCount,
    missingVehicleFields,
    missingDocGroups,
    walletDueAmount,
    resolvedCityLabel,
  };
}
