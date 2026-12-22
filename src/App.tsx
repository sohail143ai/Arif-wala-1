import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Banknote,
  Bike,
  Building2,
  Car,
  Check,
  Loader2,
  Minus,
  Navigation,
  Plus,
  ShieldCheck,
  Smartphone,
  Truck,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CARGO_TYPES,
  CITIES,
  FREIGHT_BANNER_URL,
  INITIAL_DRIVER_REQUESTS,
  INITIAL_RIDE_HISTORY,
  INITIAL_SAVED_PLACES,
  INITIAL_WALLET_TXNS,
  VEHICLE_OPTIONS,
  WORLD_PRESETS,
} from './data/mockData';
import {
  ActiveRide,
  ActiveTripStep,
  AdminSettings,
  AppSection,
  BookingStage,
  CityId,
  CityLocation,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DeviceLocationInfo,
  DriverOffer,
  DriverRegistrationData,
  DriverRequestItem,
  GpsTrailPoint,
  LocationStatus,
  PaymentMethod,
  SavedPlace,
  VehicleId,
  WalletTransaction,
  WorldRegionPreset,
} from './types/ride';
import {
  calculateDurationMin,
  calculateRecommendedFare,
  calculateRouteDistanceKm,
  formatINR,
  generateIncomingDriverOffers,
  generateOtp,
  getAcceptanceLikelihood,
  getSmartDriverReply,
  getVehicleOption,
  haversineDistanceKm,
} from './utils/fare';
import {
  fetchOnlineIpLocation,
  findNearestCity,
  formatDevicePlaceLabel,
  getBrowserGpsPosition,
} from './utils/deviceLocation';
import { TopBar } from './components/TopBar';
import { WorldGoogleMap } from './components/WorldGoogleMap';
import { PlaceSearchInput } from './components/PlaceSearchInput';
import { DriverOfferCard } from './components/DriverOfferCard';
import { ActiveRidePanel } from './components/ActiveRidePanel';
import { DriverModePanel } from './components/DriverModePanel';
import { RidesAndWalletPanel } from './components/RidesAndWalletPanel';
import { CustomerSignUpPanel } from './components/CustomerSignUpPanel';
import { AdminLedgerPanel, DEFAULT_ADMIN_SETTINGS } from './components/AdminLedgerPanel';
import { auth, testConnection } from './lib/firebase';
import {
  fetchCloudAdminSettings,
  recordCloudCommissionEntry,
  recordCloudRide,
  syncCustomerProfileToCloud,
  syncDriverProfileToCloud,
} from './lib/firestoreService';

const STORAGE_KEY = 'biddrive_arifwala_v3';
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

interface PersistedState {
  rideHistory: CompletedRide[];
  savedPlaces: SavedPlace[];
  walletBalance: number;
  transactions: WalletTransaction[];
  driverEarnings: number;
  driverTrips: number;
  driverProfile: DriverRegistrationData;
  customerProfile: CustomerProfile;
  adminSettings?: AdminSettings;
  companyBalance?: number;
  companyLedger?: CompanyLedgerEntry[];
}

const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  fullName: '',
  phone: '',
  email: '',
  cnicNumber: '',
  status: 'unregistered',
};

const DEFAULT_DRIVER_PROFILE: DriverRegistrationData = {
  fullName: 'Bilal Ahmed',
  phone: '+92 300 1234567',
  city: 'Arifwala',
  vehicleType: 'mini',
  vehicleModel: 'Suzuki WagonR AC · White',
  plateNumber: 'ARF 24 8812',
  cnicNumber: '',
  licenseNumber: '',
  documents: {},
  registrationStatus: 'draft',
  paymentAccounts: {
    preferredMethod: 'cash',
    easypaisaNumber: '',
    easypaisaTitle: '',
    jazzcashNumber: '',
    jazzcashTitle: '',
    cashEnabled: true,
    bankName: 'Meezan Bank',
    bankAccountTitle: '',
    bankAccountOrIban: '',
  },
  intercityCities: ['Arifwala', 'Pakpattan', 'Sahiwal'],
};

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function getVehicleIcon(id: VehicleId, className = 'h-4 w-4') {
  switch (id) {
    case 'moto':
      return <Bike className={className} />;
    case 'freight':
      return <Truck className={className} />;
    case 'auto':
      return <Navigation className={className} />;
    default:
      return <Car className={className} />;
  }
}

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  hint: string;
  Icon: typeof Banknote;
}> = [
  {
    id: 'easypaisa',
    label: 'EasyPaisa',
    hint: 'Pay via EasyPaisa mobile wallet directly to the driver.',
    Icon: Smartphone,
  },
  {
    id: 'jazzcash',
    label: 'JazzCash',
    hint: 'Pay via JazzCash mobile wallet directly to the driver.',
    Icon: Wallet,
  },
  {
    id: 'cash',
    label: 'Cash',
    hint: 'Pay cash directly to the driver when the ride completes.',
    Icon: Banknote,
  },
  {
    id: 'bank',
    label: 'Bank',
    hint: 'Transfer via Bank Account / IBAN directly to the driver.',
    Icon: Building2,
  },
];

export default function App() {
  const initialPersisted = useMemo(() => loadPersisted(), []);

  // Google Maps quota warning state (Case A Demo Key)
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Firebase Auth readiness state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    fetchCloudAdminSettings()
      .then((cfg) => {
        if (cfg && cfg.fareRates.length > 0) {
          setAdminSettings(cfg);
        }
      })
      .catch(() => {
        // Admin settings doc may not exist yet before first Admin save
      });
  }, [authReady, firebaseUser]);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Navigation & city state (defaults to Arifwala, Punjab, Pakistan)
  const [activeSection, setActiveSection] = useState<AppSection>('ride');
  const [previousSection, setPreviousSection] = useState<AppSection>('ride');
  const [cityId, setCityId] = useState<CityId>('arifwala');
  const [activePresetId, setActivePresetId] = useState<string>('arifwala');
  const city = CITIES[cityId];

  // Pickup & drop locations (real-world lat/lng anywhere on Earth)
  const [pickup, setPickup] = useState<CityLocation>(CITIES.arifwala.locations[0]);
  const [drop, setDrop] = useState<CityLocation>(CITIES.arifwala.locations[1]);
  const [selectionTarget, setSelectionTarget] = useState<'pickup' | 'drop'>('drop');

  // Live online device GPS / IP location state
  const [userLocationInfo, setUserLocationInfo] = useState<DeviceLocationInfo | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('checking');
  const [locationStatusMessage, setLocationStatusMessage] = useState<string>(
    'Checking live GPS · Arifwala, Dist. Pakpattan…'
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [liveTracking, setLiveTracking] = useState<boolean>(false);
  const [followDevice, setFollowDevice] = useState<boolean>(false);
  const [gpsTrail, setGpsTrail] = useState<GpsTrailPoint[]>([]);
  const [gpsFixCount, setGpsFixCount] = useState<number>(0);
  const [locatingDevice, setLocatingDevice] = useState(false);
  const [focusCamera, setFocusCamera] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
    key: string;
  } | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const hasLockedFirstFixRef = useRef<boolean>(false);
  const userLocation = useMemo(
    () =>
      userLocationInfo ? { lat: userLocationInfo.lat, lng: userLocationInfo.lng } : null,
    [userLocationInfo]
  );

  const gpsDistanceKm = useMemo(() => {
    if (gpsTrail.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < gpsTrail.length; i++) {
      total += haversineDistanceKm(gpsTrail[i - 1], gpsTrail[i]);
    }
    return total;
  }, [gpsTrail]);

  const appendTrailPoint = useCallback((lat: number, lng: number, timestamp: number) => {
    setGpsTrail((prev) => {
      if (prev.length === 0) {
        return [{ lat, lng, timestamp }];
      }
      const last = prev[prev.length - 1];
      const movedKm = haversineDistanceKm(last, { lat, lng });
      if (movedKm < 0.005) return prev; // Ignore < 5m GPS jitter
      const next = [...prev, { lat, lng, timestamp }];
      return next.length > 500 ? next.slice(next.length - 500) : next;
    });
  }, []);

  // Route metrics updated by live Google Routes API (with Haversine fallback)
  const [liveRouteMetrics, setLiveRouteMetrics] = useState<{
    key: string;
    distanceKm: number;
    durationMin: number;
  } | null>(null);

  // Booking options
  const [vehicleId, setVehicleId] = useState<VehicleId>('mini');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [autoAccept, setAutoAccept] = useState(false);
  const [rideNote, setRideNote] = useState('');
  const [passengers, setPassengers] = useState(1);

  // Intercity options
  const [intercityDestId, setIntercityDestId] = useState<string>(
    CITIES.arifwala.intercityDestinations[0].id
  );
  const [isRoundTrip, setIsRoundTrip] = useState(false);
  const [travelDate, setTravelDate] = useState('2026-12-23');

  // Freight options
  const [cargoType, setCargoType] = useState(CARGO_TYPES[0]);
  const [cargoWeightKg, setCargoWeightKg] = useState(350);
  const [helpersCount, setHelpersCount] = useState(1);
  const [freightImgError, setFreightImgError] = useState(false);

  // Booking flow state
  const [bookingStage, setBookingStage] = useState<BookingStage>('draft');
  const [driverOffers, setDriverOffers] = useState<DriverOffer[]>([]);
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const offerTimersRef = useRef<number[]>([]);

  // Persisted user data
  const [rideHistory, setRideHistory] = useState<CompletedRide[]>(
    initialPersisted.rideHistory ?? INITIAL_RIDE_HISTORY
  );
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(
    initialPersisted.savedPlaces ?? INITIAL_SAVED_PLACES
  );
  const [walletBalance, setWalletBalance] = useState<number>(
    initialPersisted.walletBalance ?? 3500
  );
  const [transactions, setTransactions] = useState<WalletTransaction[]>(
    initialPersisted.transactions ?? INITIAL_WALLET_TXNS
  );

  // Navigation & history sub-tab state
  const [historyTab, setHistoryTab] = useState<'rides' | 'places' | 'wallet'>('rides');
  const [showCustomerSignUp, setShowCustomerSignUp] = useState(false);

  // Customer sign up & OTP state
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile>(
    initialPersisted.customerProfile ?? DEFAULT_CUSTOMER_PROFILE
  );

  // Driver mode state
  const [isDriverOnline, setIsDriverOnline] = useState(true);
  const [driverRequests, setDriverRequests] = useState<DriverRequestItem[]>(
    INITIAL_DRIVER_REQUESTS
  );
  const [driverEarnings, setDriverEarnings] = useState<number>(
    initialPersisted.driverEarnings ?? 4280
  );
  const [driverTrips, setDriverTrips] = useState<number>(
    initialPersisted.driverTrips ?? 6
  );
  const [driverProfile, setDriverProfile] = useState<DriverRegistrationData>(
    initialPersisted.driverProfile ?? DEFAULT_DRIVER_PROFILE
  );
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(
    initialPersisted.adminSettings ?? DEFAULT_ADMIN_SETTINGS
  );
  const [companyBalance, setCompanyBalance] = useState<number>(
    initialPersisted.companyBalance ?? 0
  );
  const [companyLedger, setCompanyLedger] = useState<CompanyLedgerEntry[]>(
    initialPersisted.companyLedger ?? []
  );

  useEffect(() => {
    try {
      const payload: PersistedState = {
        rideHistory,
        savedPlaces,
        walletBalance,
        transactions,
        driverEarnings,
        driverTrips,
        driverProfile,
        customerProfile,
        adminSettings,
        companyBalance,
        companyLedger,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    rideHistory,
    savedPlaces,
    walletBalance,
    transactions,
    driverEarnings,
    driverTrips,
    driverProfile,
    customerProfile,
    adminSettings,
    companyBalance,
    companyLedger,
  ]);

  const showNotice = useCallback((text: string) => {
    setBannerNotice(text);
    window.setTimeout(() => {
      setBannerNotice((curr) => (curr === text ? null : curr));
    }, 3600);
  }, []);

  // Helper to apply a detected device location (GPS or IP) onto the map & route
  const applyDetectedLocation = useCallback(
    (info: DeviceLocationInfo, moveCamera: boolean, updateRoute: boolean) => {
      setUserLocationInfo(info);
      const coords = { lat: info.lat, lng: info.lng };
      const { cityId: nearestCityId, distanceKm: nearestDist } = findNearestCity(coords, CITIES);
      const accuracyMeters =
        info.accuracyMeters != null ? Math.round(info.accuracyMeters) : undefined;

      if (info.source === 'gps') {
        setLocationStatus('gps_live');
        const cityLabel =
          nearestCityId === 'arifwala'
            ? 'Arifwala, Dist. Pakpattan'
            : `${CITIES[nearestCityId].name}, Pakistan`;
        const placeText = info.city
          ? formatDevicePlaceLabel(info)
          : nearestDist < 45
          ? cityLabel
          : `${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E`;
        setLocationStatusMessage(
          `Live GPS · ${placeText}${accuracyMeters != null ? ` (±${accuracyMeters}m)` : ''}`
        );
      } else {
        setLocationStatus('ip_online');
        const placeText = formatDevicePlaceLabel(info);
        setLocationStatusMessage(`Online Location · ${placeText}`);
      }

      if (moveCamera) {
        const zoom =
          info.source === 'gps' ? (accuracyMeters && accuracyMeters < 250 ? 15 : 13) : 12;
        setFocusCamera({
          center: coords,
          zoom,
          key: `${info.source}_${Date.now()}`,
        });
      }

      if (updateRoute) {
        setCityId(nearestCityId);
        setActivePresetId('device');

        const pickupTitle =
          info.source === 'gps'
            ? info.city
              ? `My Location (${info.city})`
              : 'My Current Location'
            : info.city
            ? `${info.city}${info.country ? `, ${info.country}` : ''}`
            : 'Online Device Location';

        const pickupArea =
          info.source === 'gps'
            ? `${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E`
            : [info.region, info.country].filter(Boolean).join(', ') ||
              `${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E`;

        setPickup({
          id: `${info.source}_${Date.now()}`,
          name: pickupTitle,
          area: pickupArea,
          lat: coords.lat,
          lng: coords.lng,
        });

        if (nearestDist < 45) {
          const hub = CITIES[nearestCityId].locations[1] ?? CITIES[nearestCityId].locations[0];
          setDrop(hub);
          setIntercityDestId(CITIES[nearestCityId].intercityDestinations[0].id);
        } else {
          setDrop({
            id: `nearby_${Date.now()}`,
            name: info.city ? `${info.city} Center` : 'City Center',
            area: 'Tap map or search destination',
            lat: coords.lat + 0.032,
            lng: coords.lng + 0.028,
          });
        }
      }
    },
    []
  );

  // Direct synchronous GPS watcher — MUST be called straight inside user tap so
  // mobile Chrome & iOS Safari reliably show the hardware GPS permission prompt!
  const locateReqIdRef = useRef<number>(0);

  const stopWatcher = useCallback(() => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopWatcher();
    };
  }, [stopWatcher]);

  const startDirectGpsWatch = useCallback(
    (highAccuracy: boolean) => {
      if (!navigator.geolocation) {
        setLocationStatus('error');
        setLocationStatusMessage('GPS is not supported in this browser');
        showNotice('GPS is not supported in this browser');
        return;
      }

      stopWatcher();
      let receivedAnyFix = false;

      const id = navigator.geolocation.watchPosition(
        (pos) => {
          receivedAnyFix = true;
          const nowTs = Date.now();
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const nextAcc = pos.coords.accuracy;
          const speedKmh =
            pos.coords.speed != null && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
              ? pos.coords.speed * 3.6
              : null;
          const heading =
            pos.coords.heading != null && Number.isFinite(pos.coords.heading)
              ? pos.coords.heading
              : null;
          const { cityId: nearId, distanceKm: nearDist } = findNearestCity(coords, CITIES);
          const nearLabel =
            nearId === 'arifwala'
              ? 'Arifwala, Dist. Pakpattan'
              : `${CITIES[nearId].name}, Pakistan`;
          const updatedPlaceText =
            nearDist < 45
              ? nearLabel
              : `${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`;

          const isFirstFix = !hasLockedFirstFixRef.current;
          if (isFirstFix) {
            hasLockedFirstFixRef.current = true;
            const lockZoom = nextAcc && nextAcc < 200 ? 16 : 14;
            setFocusCamera({
              center: coords,
              zoom: lockZoom,
              key: `first_gps_${nowTs}`,
            });
            setCityId(nearId);
            setActivePresetId('device');
            setGpsTrail([{ lat: coords.lat, lng: coords.lng, timestamp: nowTs }]);
            showNotice(
              nearDist < 45
                ? `Live GPS locked in ${nearLabel}`
                : 'Live GPS locked onto your device'
            );
          } else {
            appendTrailPoint(coords.lat, coords.lng, nowTs);
          }

          setUserLocationInfo((curr) => ({
            lat: coords.lat,
            lng: coords.lng,
            source: 'gps',
            accuracyMeters: nextAcc,
            speedKmh,
            heading,
            altitudeMeters: pos.coords.altitude,
            city: curr?.source === 'gps' ? curr.city : undefined,
            region: curr?.source === 'gps' ? curr.region : undefined,
            country: curr?.source === 'gps' ? curr.country : undefined,
            countryCode: curr?.source === 'gps' ? curr.countryCode : undefined,
            timestamp: nowTs,
          }));

          setGpsFixCount((c) => c + 1);
          setLocatingDevice(false);
          setLiveTracking(true);
          setLocationStatus('gps_live');
          setLocationStatusMessage(
            `Live GPS · ${updatedPlaceText}${nextAcc != null ? ` (±${Math.round(nextAcc)}m)` : ''}${
              highAccuracy ? '' : ' · Wi-Fi'
            }`
          );
        },
        (geoErr) => {
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            stopWatcher();
            setLiveTracking(false);
            setFollowDevice(false);
            setLocatingDevice(false);
            setLocationStatus('blocked');
            const inFrame = (() => {
              try {
                return window.self !== window.top;
              } catch {
                return true;
              }
            })();
            setLocationStatusMessage(
              inFrame
                ? 'GPS blocked in preview frame · Tap Open in Browser'
                : 'GPS blocked · Allow Location in browser address bar'
            );
            showNotice(
              inFrame
                ? 'Preview frame blocked GPS — tap Open in Browser for live tracking'
                : 'Location permission blocked — allow GPS in browser settings'
            );
            if (navigator.onLine) {
              fetchOnlineIpLocation().then((ipLoc) => {
                if (!ipLoc) return;
                applyDetectedLocation(
                  {
                    lat: ipLoc.lat,
                    lng: ipLoc.lng,
                    source: 'ip',
                    city: ipLoc.city,
                    region: ipLoc.region,
                    country: ipLoc.country,
                    countryCode: ipLoc.countryCode,
                    timestamp: Date.now(),
                  },
                  true,
                  false
                );
              });
            }
            return;
          }

          // High-accuracy timed out / unavailable -> retry immediately with Wi-Fi / cell towers
          if (highAccuracy && !receivedAnyFix) {
            setLocationStatusMessage('Switching to fast Wi-Fi / network location…');
            startDirectGpsWatch(false);
            return;
          }

          if (!receivedAnyFix) {
            stopWatcher();
            setLocatingDevice(false);
            setLiveTracking(false);
            setFollowDevice(false);
            setLocationStatus('error');
            setLocationStatusMessage('GPS signal unavailable · Using Online IP fallback');
            if (navigator.onLine) {
              fetchOnlineIpLocation().then((ipLoc) => {
                if (!ipLoc) return;
                applyDetectedLocation(
                  {
                    lat: ipLoc.lat,
                    lng: ipLoc.lng,
                    source: 'ip',
                    city: ipLoc.city,
                    region: ipLoc.region,
                    country: ipLoc.country,
                    countryCode: ipLoc.countryCode,
                    timestamp: Date.now(),
                  },
                  true,
                  false
                );
              });
            }
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 2000 : 30000,
          timeout: highAccuracy ? 8000 : 12000,
        }
      );

      watchIdRef.current = id;
    },
    [stopWatcher, appendTrailPoint, applyDetectedLocation, showNotice]
  );

  // Detect live device location: tries browser GPS first, starts continuous watcher on success,
  // or falls back to online IP lookup if GPS is unavailable/blocked.
  const locateDevice = useCallback(
    async (isInitialAuto = false) => {
      const reqId = ++locateReqIdRef.current;
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setIsOnline(onlineNow);
      setLocatingDevice(true);
      setLocationStatus('checking');
      setLocationStatusMessage(
        onlineNow ? 'Checking live GPS & online location…' : 'Offline — checking device GPS…'
      );

      // Step 1: Try real device GPS (high accuracy -> Wi-Fi/network fallback)
      let gpsDenied = false;
      try {
        const pos = await getBrowserGpsPosition();
        if (reqId !== locateReqIdRef.current) return;
        const speedKmh =
          pos.coords.speed != null && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
            ? pos.coords.speed * 3.6
            : null;
        const heading =
          pos.coords.heading != null && Number.isFinite(pos.coords.heading)
            ? pos.coords.heading
            : null;
        const gpsInfo: DeviceLocationInfo = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
          accuracyMeters: pos.coords.accuracy,
          speedKmh,
          heading,
          altitudeMeters: pos.coords.altitude,
          timestamp: Date.now(),
        };

        applyDetectedLocation(gpsInfo, true, true);
        appendTrailPoint(gpsInfo.lat, gpsInfo.lng, gpsInfo.timestamp);
        hasLockedFirstFixRef.current = true;
        setGpsFixCount((c) => Math.max(1, c + 1));
        setLiveTracking(true);
        setFollowDevice(true);
        setLocatingDevice(false);

        // Start continuous hardware GPS watch so marker & trail keep updating live
        startDirectGpsWatch(true);

        const { cityId: nearId, distanceKm: nearDist } = findNearestCity(
          { lat: gpsInfo.lat, lng: gpsInfo.lng },
          CITIES
        );

        // Enrich city/country label from online lookup if user is outside our preset cities
        if (onlineNow && nearDist >= 30) {
          fetchOnlineIpLocation().then((ipMeta) => {
            if (!ipMeta?.city || reqId !== locateReqIdRef.current) return;
            const enrichedAcc =
              gpsInfo.accuracyMeters != null
                ? ` (±${Math.round(gpsInfo.accuracyMeters)}m)`
                : '';
            const enrichedLabel = [ipMeta.city, ipMeta.country].filter(Boolean).join(', ');
            setUserLocationInfo((curr) => {
              if (!curr || curr.source !== 'gps') return curr;
              return {
                ...curr,
                city: ipMeta.city,
                region: ipMeta.region,
                country: ipMeta.country,
                countryCode: ipMeta.countryCode,
              };
            });
            setLocationStatusMessage(`Live GPS · ${enrichedLabel}${enrichedAcc}`);
          });
        }

        if (!isInitialAuto) {
          showNotice(
            nearDist < 45
              ? `Live GPS tracking active near ${CITIES[nearId].name}`
              : 'Live GPS tracking active on map'
          );
        }
        return;
      } catch (err) {
        if (reqId !== locateReqIdRef.current) return;
        const geoErr = err as { code?: number } | undefined;
        gpsDenied = geoErr?.code === 1;
      }

      // Step 2: If device is offline and GPS failed, surface offline status clearly
      if (!onlineNow) {
        setLocatingDevice(false);
        setLiveTracking(false);
        setLocationStatus('offline');
        setLocationStatusMessage('Offline · Showing Arifwala, Dist. Pakpattan default');
        if (!isInitialAuto) {
          showNotice('Device is offline — reconnect internet or allow GPS');
        }
        return;
      }

      // Step 3: Automatic online IP location fallback (works even if GPS is blocked in iframe!)
      const ipLoc = await fetchOnlineIpLocation();
      if (reqId !== locateReqIdRef.current) return;
      setLocatingDevice(false);

      if (ipLoc) {
        const ipInfo: DeviceLocationInfo = {
          lat: ipLoc.lat,
          lng: ipLoc.lng,
          source: 'ip',
          city: ipLoc.city,
          region: ipLoc.region,
          country: ipLoc.country,
          countryCode: ipLoc.countryCode,
          timestamp: Date.now(),
        };
        applyDetectedLocation(ipInfo, true, true);
        setLiveTracking(false);
        const placeLabel = formatDevicePlaceLabel(ipInfo);
        showNotice(`Online device check: ${placeLabel}`);
        return;
      }

      // Step 4: Both GPS and online IP check failed
      setLiveTracking(false);
      setLocationStatus(gpsDenied ? 'blocked' : 'error');
      setLocationStatusMessage(
        gpsDenied
          ? 'GPS blocked · Default: Arifwala, Dist. Pakpattan'
          : 'Could not detect device · Default: Arifwala, Dist. Pakpattan'
      );
      if (!isInitialAuto) {
        showNotice(
          gpsDenied
            ? 'Please allow Location permission in browser settings'
            : 'Online location check failed — tap Retry or pick a city'
        );
      }
    },
    [applyDetectedLocation, appendTrailPoint, startDirectGpsWatch, showNotice]
  );

  const handleStartLiveGps = useCallback(() => {
    // Invalidate any pending auto-locate promise so it cannot overwrite manual tracking
    locateReqIdRef.current += 1;
    hasLockedFirstFixRef.current = false;
    setGpsFixCount(0);
    setLocatingDevice(true);
    setLiveTracking(true);
    setFollowDevice(true);
    setLocationStatus('checking');
    setLocationStatusMessage('Requesting device GPS · Arifwala, Dist. Pakpattan…');
    // Call synchronously in the click event stack (no await, no setTimeout!)
    startDirectGpsWatch(true);
  }, [startDirectGpsWatch]);

  const handleSyncPickupToDevice = useCallback(() => {
    if (!userLocationInfo) return;
    const coords = { lat: userLocationInfo.lat, lng: userLocationInfo.lng };
    setPickup({
      id: `sync_${Date.now()}`,
      name: userLocationInfo.city
        ? `My Location (${userLocationInfo.city})`
        : 'My Live GPS Location',
      area: `${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`,
      lat: coords.lat,
      lng: coords.lng,
    });
    showNotice('Pickup updated to your live device GPS location');
  }, [userLocationInfo, showNotice]);

  const handleStopLiveGps = useCallback(() => {
    locateReqIdRef.current += 1;
    stopWatcher();
    setLiveTracking(false);
    setFollowDevice(false);
    setLocatingDevice(false);
    showNotice('Live GPS tracking paused');
  }, [stopWatcher, showNotice]);

  const handleToggleFollowDevice = useCallback(() => {
    setFollowDevice((prev) => {
      const next = !prev;
      if (next && userLocation) {
        setFocusCamera({
          center: userLocation,
          zoom: 16,
          key: `follow_${Date.now()}`,
        });
      }
      return next;
    });
  }, [userLocation]);

  const handleClearGpsTrail = useCallback(() => {
    setGpsTrail((prev) => (prev.length > 0 ? [prev[prev.length - 1]] : []));
    showNotice('GPS path trail cleared');
  }, [showNotice]);

  const handleUserPanMap = useCallback(() => {
    setFollowDevice(false);
  }, []);

  // Online / Offline connectivity awareness (auto-rechecks online location on reconnect)
  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
      setLocationStatus((prev) => (prev === 'gps_live' ? prev : 'offline'));
      setLocationStatusMessage((prev) =>
        prev.startsWith('Live GPS') ? prev : 'Offline · Showing cached Pakistan map'
      );
      showNotice('Device appears offline — showing cached Pakistan map');
    };
    const onOnline = () => {
      setIsOnline(true);
      showNotice('Device is back online — checking location');
      locateDevice(true);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [locateDevice, showNotice]);

  // Automatically check where this device is running once on app load
  useEffect(() => {
    locateDevice(true);
  }, [locateDevice]);

  const selectedIntercity = useMemo(() => {
    return (
      city.intercityDestinations.find((d) => d.id === intercityDestId) ??
      city.intercityDestinations[0]
    );
  }, [city, intercityDestId]);

  const effectiveDrop = useMemo<CityLocation>(() => {
    if (activeSection === 'intercity') {
      return {
        id: `ic_${selectedIntercity.id}`,
        name: selectedIntercity.name,
        area: selectedIntercity.state,
        lat: selectedIntercity.lat,
        lng: selectedIntercity.lng,
      };
    }
    return drop;
  }, [activeSection, selectedIntercity, drop]);

  const routePairKey = `${pickup.lat.toFixed(4)},${pickup.lng.toFixed(4)}->${effectiveDrop.lat.toFixed(4)},${effectiveDrop.lng.toFixed(4)}`;

  const handleRouteComputed = useCallback(
    (distKm: number, durMin: number) => {
      setLiveRouteMetrics({ key: routePairKey, distanceKm: distKm, durationMin: durMin });
    },
    [routePairKey]
  );

  const effectiveVehicleId: VehicleId =
    activeSection === 'freight'
      ? 'freight'
      : activeSection === 'intercity'
      ? 'intercity'
      : vehicleId === 'freight' || vehicleId === 'intercity'
      ? 'mini'
      : vehicleId;

  const distanceKm = useMemo(() => {
    if (activeSection === 'intercity') return selectedIntercity.distanceKm;
    if (liveRouteMetrics && liveRouteMetrics.key === routePairKey) {
      return liveRouteMetrics.distanceKm;
    }
    return calculateRouteDistanceKm(pickup, effectiveDrop);
  }, [activeSection, selectedIntercity, liveRouteMetrics, routePairKey, pickup, effectiveDrop]);

  const durationMin = useMemo(() => {
    if (activeSection === 'intercity') {
      const parts = selectedIntercity.durationHrs.match(/(\d+)h\s*(\d+)?m?/);
      const hrs = parts ? Number(parts[1]) : 3;
      const mins = parts && parts[2] ? Number(parts[2]) : 0;
      return hrs * 60 + mins;
    }
    if (liveRouteMetrics && liveRouteMetrics.key === routePairKey) {
      return liveRouteMetrics.durationMin;
    }
    return calculateDurationMin(distanceKm, effectiveVehicleId);
  }, [activeSection, selectedIntercity, liveRouteMetrics, routePairKey, distanceKm, effectiveVehicleId]);

  const recommendedFare = useMemo(() => {
    if (activeSection === 'intercity') {
      return isRoundTrip
        ? Math.round((selectedIntercity.baseFare * 1.78) / 10) * 10
        : selectedIntercity.baseFare;
    }
    return calculateRecommendedFare({
      vehicleId: effectiveVehicleId,
      distanceKm,
      cargoWeightKg: effectiveVehicleId === 'freight' ? cargoWeightKg : 0,
      helpersCount: effectiveVehicleId === 'freight' ? helpersCount : 0,
      isRoundTrip,
    });
  }, [
    activeSection,
    selectedIntercity,
    isRoundTrip,
    effectiveVehicleId,
    distanceKm,
    cargoWeightKg,
    helpersCount,
  ]);

  const [offeredFare, setOfferedFare] = useState<number>(recommendedFare);
  useEffect(() => {
    setOfferedFare(recommendedFare);
  }, [recommendedFare]);

  const fareStep =
    effectiveVehicleId === 'intercity'
      ? 250
      : effectiveVehicleId === 'freight'
      ? 100
      : 30;

  const minAllowedFare = Math.max(50, Math.round((recommendedFare * 0.6) / 10) * 10);
  const maxAllowedFare = Math.round((recommendedFare * 1.65) / 10) * 10;

  const likelihood = useMemo(
    () => getAcceptanceLikelihood(offeredFare, recommendedFare),
    [offeredFare, recommendedFare]
  );

  const clearOfferTimers = () => {
    offerTimersRef.current.forEach((id) => window.clearTimeout(id));
    offerTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearOfferTimers();
  }, []);

  useEffect(() => {
    if (!activeRide || (activeRide.step !== 'en_route' && activeRide.step !== 'in_progress')) {
      return;
    }
    const intervalId = window.setInterval(() => {
      setActiveRide((prev) => {
        if (!prev) return prev;
        if (prev.step !== 'en_route' && prev.step !== 'in_progress') return prev;
        const nextProgress = prev.driverProgress + 0.032;
        if (nextProgress >= 1) {
          return {
            ...prev,
            driverProgress: 1,
            step: prev.step === 'en_route' ? 'arrived' : 'done',
          };
        }
        return { ...prev, driverProgress: nextProgress };
      });
    }, 350);
    return () => window.clearInterval(intervalId);
  }, [activeRide?.id, activeRide?.step]);

  const handleSelectWorldPreset = (preset: WorldRegionPreset) => {
    setActivePresetId(preset.id);
    setFollowDevice(false);
    if (preset.id === 'world') {
      showNotice('Zoomed out to full world map — search or click any place');
      return;
    }
    if (preset.cityId) {
      const nextCity = CITIES[preset.cityId];
      setCityId(preset.cityId);
      setPickup(nextCity.locations[0]);
      setDrop(nextCity.locations[Math.min(1, nextCity.locations.length - 1)]);
      setIntercityDestId(nextCity.intercityDestinations[0].id);
    } else if (preset.pickup && preset.drop) {
      setPickup(preset.pickup);
      setDrop(preset.drop);
      showNotice(`Switched map to ${preset.label}`);
    }
    if (bookingStage === 'bidding') {
      clearOfferTimers();
      setDriverOffers([]);
      setBookingStage('draft');
    }
  };

  const handleSelectSection = (section: AppSection) => {
    setShowCustomerSignUp(false);
    if (section !== activeSection) {
      setPreviousSection(activeSection);
    }
    setActiveSection(section);
    if (section === 'ride' && (vehicleId === 'freight' || vehicleId === 'intercity')) {
      setVehicleId('mini');
    }
    if (section === 'freight') setVehicleId('freight');
    if (section === 'intercity') setVehicleId('intercity');
  };

  const handleBackFromDriver = () => {
    const target: AppSection = previousSection === 'driver' ? 'ride' : previousSection;
    handleSelectSection(target);
  };

  const handleSwapLocations = () => {
    const prevPickup = pickup;
    setPickup(drop);
    setDrop(prevPickup);
  };

  const handleMapClickLocation = (lat: number, lng: number, target: 'pickup' | 'drop') => {
    const label = `Pinned (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
    const loc: CityLocation = {
      id: `pin_${target}_${Date.now()}`,
      name: target === 'pickup' ? 'Map Pickup Pin' : 'Map Drop-off Pin',
      area: `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`,
      lat,
      lng,
    };
    if (target === 'pickup') {
      setPickup(loc);
      setSelectionTarget('drop');
      showNotice(`Pickup set to ${label}`);
    } else {
      setDrop(loc);
      showNotice(`Drop-off set to ${label}`);
    }
  };

  const acceptOffer = useCallback(
    (offer: DriverOffer, finalFare?: number) => {
      clearOfferTimers();
      const agreedFare = finalFare ?? offer.claimedFare;

      if (paymentMethod === 'wallet' && walletBalance < agreedFare) {
        showNotice('Low wallet balance — switched payment to Cash');
        setPaymentMethod('cash');
      }

      const ride: ActiveRide = {
        id: `ride_${Date.now()}`,
        vehicleId: effectiveVehicleId,
        pickup,
        drop: effectiveDrop,
        intercityTarget:
          activeSection === 'intercity'
            ? `${selectedIntercity.name} (${isRoundTrip ? 'Round trip' : 'One way'})`
            : undefined,
        isRoundTrip,
        travelDate: activeSection === 'intercity' ? travelDate : undefined,
        cargoType: effectiveVehicleId === 'freight' ? cargoType : undefined,
        cargoWeightKg: effectiveVehicleId === 'freight' ? cargoWeightKg : undefined,
        helpersCount: effectiveVehicleId === 'freight' ? helpersCount : undefined,
        passengers,
        distanceKm,
        durationMin,
        offeredFare,
        agreedFare,
        paymentMethod: paymentMethod === 'wallet' && walletBalance < agreedFare ? 'cash' : paymentMethod,
        note: rideNote,
        driver: offer.driver,
        otp: generateOtp(),
        step: 'en_route',
        driverProgress: 0.08,
        startedAt: Date.now(),
        messages: [
          {
            id: `msg_${Date.now()}`,
            sender: 'driver',
            text: `Assalam-o-Alaikum! I accepted your ${formatINR(agreedFare)} fare. Reaching ${pickup.name} in ${offer.etaMin} mins.`,
            time: new Date().toLocaleTimeString('en-PK', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ],
      };

      setActiveRide(ride);
      setDriverOffers([]);
      setBookingStage('active');
      setActiveSection('ride');
      showNotice(`${offer.driver.name} confirmed for ${formatINR(agreedFare)}`);
    },
    [
      activeSection,
      cargoType,
      cargoWeightKg,
      distanceKm,
      effectiveDrop,
      durationMin,
      effectiveVehicleId,
      helpersCount,
      isRoundTrip,
      offeredFare,
      passengers,
      paymentMethod,
      pickup,
      rideNote,
      selectedIntercity.name,
      showNotice,
      travelDate,
      walletBalance,
    ]
  );

  const handleStartBidding = () => {
    if (
      activeSection !== 'intercity' &&
      Math.abs(pickup.lat - drop.lat) < 0.0002 &&
      Math.abs(pickup.lng - drop.lng) < 0.0002
    ) {
      showNotice('Please choose two different locations for pickup and drop-off.');
      return;
    }

    clearOfferTimers();
    setDriverOffers([]);
    setBookingStage('bidding');

    const incoming = generateIncomingDriverOffers({
      vehicleId: effectiveVehicleId,
      offeredFare,
      recommendedFare,
    });

    incoming.forEach((offer, idx) => {
      const delayMs = 650 + idx * 1250;
      const timerId = window.setTimeout(() => {
        if (autoAccept && idx === 0 && offer.claimedFare <= offeredFare) {
          acceptOffer(offer, offeredFare);
          return;
        }
        setDriverOffers((prev) => {
          if (prev.some((o) => o.id === offer.id)) return prev;
          return [...prev, offer];
        });
      }, delayMs);
      offerTimersRef.current.push(timerId);
    });
  };

  const handleBoostOffer = (delta: number) => {
    const nextFare = offeredFare + delta;
    setOfferedFare(nextFare);
    setDriverOffers((prev) =>
      prev.map((o) =>
        o.claimedFare <= nextFare
          ? { ...o, claimedFare: nextFare, message: 'Accepted your updated offer' }
          : o
      )
    );
    showNotice(`Offer raised to ${formatINR(nextFare)}`);
  };

  const handleCounterDriverOffer = (offerId: string, counterFare: number) => {
    setDriverOffers((prev) =>
      prev.map((o) =>
        o.id === offerId ? { ...o, status: 'countered', userCounterFare: counterFare } : o
      )
    );

    const timerId = window.setTimeout(() => {
      setDriverOffers((prev) =>
        prev.map((o) => {
          if (o.id !== offerId) return o;
          if (counterFare >= offeredFare * 0.96) {
            return {
              ...o,
              claimedFare: counterFare,
              status: 'pending',
              message: `Agreed to your ${formatINR(counterFare)} counter-offer`,
            };
          }
          const middle = Math.round((counterFare + o.claimedFare) / 2 / 10) * 10;
          return {
            ...o,
            claimedFare: middle,
            status: 'pending',
            message: `Final best offer: ${formatINR(middle)}`,
          };
        })
      );
    }, 1350);
    offerTimersRef.current.push(timerId);
  };

  const handleDeclineOffer = (offerId: string) => {
    setDriverOffers((prev) => prev.filter((o) => o.id !== offerId));
  };

  const handleCancelBidding = () => {
    clearOfferTimers();
    setDriverOffers([]);
    setBookingStage('draft');
  };

  const handleAdvanceStep = (nextStep: ActiveTripStep) => {
    setActiveRide((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        step: nextStep,
        driverProgress:
          nextStep === 'in_progress'
            ? 0.15
            : nextStep === 'done' || nextStep === 'arrived'
            ? 1
            : prev.driverProgress,
      };
    });
  };

  const handleSendMessage = (text: string) => {
    const nowTime = new Date().toLocaleTimeString('en-PK', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setActiveRide((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        messages: [
          ...prev.messages,
          { id: `msg_${Date.now()}`, sender: 'rider', text, time: nowTime },
        ],
      };
    });

    window.setTimeout(() => {
      const reply = getSmartDriverReply(text);
      setActiveRide((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: `msg_drv_${Date.now()}`,
              sender: 'driver',
              text: reply,
              time: new Date().toLocaleTimeString('en-PK', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            },
          ],
        };
      });
    }, 900);
  };

  const handleCancelActiveRide = () => {
    if (!activeRide) return;
    const cancelledRecord: CompletedRide = {
      id: activeRide.id,
      vehicleId: activeRide.vehicleId,
      cityId,
      pickupName: activeRide.pickup.name,
      dropName: activeRide.intercityTarget ?? activeRide.drop.name,
      pickupId: activeRide.pickup.id,
      dropId: activeRide.drop.id,
      pickupLat: activeRide.pickup.lat,
      pickupLng: activeRide.pickup.lng,
      dropLat: activeRide.drop.lat,
      dropLng: activeRide.drop.lng,
      distanceKm: activeRide.distanceKm,
      offeredFare: activeRide.offeredFare,
      agreedFare: activeRide.agreedFare,
      paymentMethod: activeRide.paymentMethod,
      driverName: activeRide.driver.name,
      driverAvatar: activeRide.driver.avatarUrl,
      vehicleModel: activeRide.driver.vehicleModel,
      completedAt: Date.now(),
      status: 'cancelled',
      note: activeRide.note,
    };
    setRideHistory((prev) => [cancelledRecord, ...prev]);
    setActiveRide(null);
    setBookingStage('draft');
    showNotice('Ride cancelled');
  };

  const handleCompleteWithRating = (rating: number) => {
    if (!activeRide) return;
    const doneRecord: CompletedRide = {
      id: activeRide.id,
      vehicleId: activeRide.vehicleId,
      cityId,
      pickupName: activeRide.pickup.name,
      dropName: activeRide.intercityTarget ?? activeRide.drop.name,
      pickupId: activeRide.pickup.id,
      dropId: activeRide.drop.id,
      pickupLat: activeRide.pickup.lat,
      pickupLng: activeRide.pickup.lng,
      dropLat: activeRide.drop.lat,
      dropLng: activeRide.drop.lng,
      distanceKm: activeRide.distanceKm,
      offeredFare: activeRide.offeredFare,
      agreedFare: activeRide.agreedFare,
      paymentMethod: activeRide.paymentMethod,
      driverName: activeRide.driver.name,
      driverAvatar: activeRide.driver.avatarUrl,
      vehicleModel: activeRide.driver.vehicleModel,
      completedAt: Date.now(),
      rating,
      status: 'completed',
      note: activeRide.note,
    };
    setRideHistory((prev) => [doneRecord, ...prev]);

    if (activeRide.paymentMethod === 'wallet') {
      setWalletBalance((bal) => Math.max(0, bal - activeRide.agreedFare));
      setTransactions((txs) => [
        {
          id: `tx_${Date.now()}`,
          title: `Ride · ${activeRide.pickup.name} to ${activeRide.drop.name}`,
          date: 'Today',
          amount: -activeRide.agreedFare,
          type: 'ride',
        },
        ...txs,
      ]);
    }

    setActiveRide(null);
    setBookingStage('draft');
    setRideNote('');
    showNotice('Trip saved to My Rides');
  };

  const deductCommissionToCompany = (
    title: string,
    grossFare: number,
    source: CompanyLedgerEntry['source']
  ): { ok: boolean; fee: number } => {
    const autoOn = adminSettings.autoDeductCommission !== false;
    const pct = Math.max(0, Math.min(50, adminSettings.commissionPct));
    if (!autoOn || pct <= 0) return { ok: true, fee: 0 };

    const fee = Math.round((grossFare * pct) / 100);
    if (fee <= 0) return { ok: true, fee: 0 };

    if (walletBalance < fee) {
      showNotice(
        `Low wallet balance! Need ${formatINR(fee)} for ${pct}% commission — top up Driver Wallet first.`
      );
      return { ok: false, fee };
    }

    const nowTs = Date.now();
    setWalletBalance((w) => Math.max(0, w - fee));
    setCompanyBalance((c) => c + fee);
    setTransactions((txs) => [
      {
        id: `tx_fee_${nowTs}`,
        title: `Company Commission (${pct}%) · ${title}`,
        date: 'Today',
        amount: -fee,
        type: 'ride',
      },
      ...txs,
    ]);
    setCompanyLedger((prev) => [
      {
        id: `cl_${nowTs}`,
        title,
        driverName: driverProfile.fullName || 'Driver',
        grossFare,
        commissionPct: pct,
        commissionAmount: fee,
        source,
        date: 'Today',
        timestamp: nowTs,
      },
      ...prev,
    ]);
    if (auth.currentUser) {
      recordCloudCommissionEntry({
        driverName: driverProfile.fullName || 'Driver',
        title,
        grossFare,
        commissionPct: pct,
        commissionAmount: fee,
        source,
      }).catch(() => {});
    }
    return { ok: true, fee };
  };

  const handleAcceptIntercityLead = (title: string, fare: number): boolean => {
    const res = deductCommissionToCompany(title, fare, 'intercity');
    return res.ok;
  };

  const handleToggleAutoCommission = () => {
    setAdminSettings((prev) => {
      const nextVal = prev.autoDeductCommission === false ? true : false;
      showNotice(
        nextVal
          ? `Auto Commission ON (${prev.commissionPct}% fee auto-deposited to Company Khata)`
          : 'Auto Commission turned OFF'
      );
      return { ...prev, autoDeductCommission: nextVal };
    });
  };

  const handleDriverClaimFare = (reqId: string, fare: number) => {
    const req = driverRequests.find((r) => r.id === reqId);
    const title = req ? `${req.pickupName} → ${req.dropName}` : 'City Ride';
    const result = deductCommissionToCompany(title, fare, 'city_ride');
    if (!result.ok) return;

    setDriverRequests((prev) =>
      prev.map((r) =>
        r.id === reqId
          ? { ...r, status: 'bid_sent', myBidFare: fare, commissionDeducted: result.fee }
          : r
      )
    );
    showNotice(
      result.fee > 0
        ? `Bid sent · ${formatINR(result.fee)} (${adminSettings.commissionPct}%) auto-cut to Company Khata`
        : `Bid of ${formatINR(fare)} sent to passenger`
    );

    window.setTimeout(() => {
      setDriverRequests((prev) =>
        prev.map((r) =>
          r.id === reqId
            ? { ...r, status: 'accepted', myBidFare: fare, commissionDeducted: result.fee }
            : r
        )
      );
      showNotice(`Passenger accepted your ${formatINR(fare)} offer!`);
    }, 1500);
  };

  const handleDriverDecline = (reqId: string) => {
    setDriverRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, status: 'declined' } : r))
    );
  };

  const handleCompleteDriverTrip = (reqId: string) => {
    const trip = driverRequests.find((r) => r.id === reqId);
    if (!trip) return;
    const earning = trip.myBidFare ?? trip.offeredFare;
    setDriverEarnings((e) => e + earning);
    setDriverTrips((t) => t + 1);
    setWalletBalance((w) => w + earning);
    setTransactions((txs) => [
      {
        id: `tx_drv_${Date.now()}`,
        title: `Driver Trip · ${trip.pickupName} to ${trip.dropName}`,
        date: 'Today',
        amount: earning,
        type: 'driver_earning',
      },
      ...txs,
    ]);
    setDriverRequests((prev) => prev.filter((r) => r.id !== reqId));
    if (auth.currentUser) {
      recordCloudRide({
        id: `drv_${Date.now()}`,
        vehicleId: trip.vehicleId,
        cityId,
        pickupName: trip.pickupName,
        dropName: trip.dropName,
        pickupId: 'drv',
        dropId: 'drv',
        distanceKm: trip.distanceKm,
        agreedFare: earning,
        offeredFare: trip.offeredFare,
        paymentMethod: trip.paymentMethod,
        driverName: driverProfile.fullName || 'Driver',
        driverAvatar: '',
        vehicleModel: driverProfile.vehicleModel,
        completedAt: Date.now(),
        status: 'completed',
      }).catch(() => {});
    }
    showNotice(
      trip.commissionDeducted && trip.commissionDeducted > 0
        ? `Trip completed · ${formatINR(earning)} credited (Company fee ${formatINR(trip.commissionDeducted)} already paid)`
        : `Trip completed · ${formatINR(earning)} added to wallet`
    );
  };

  const handleRefreshDriverRequests = () => {
    const extra: DriverRequestItem = {
      id: `req_${Date.now()}`,
      riderName: 'Zainab Ali',
      riderRating: 4.91,
      riderTrips: 34,
      vehicleId: 'mini',
      pickupName: city.locations[0]?.name ?? 'City Center',
      dropName: city.locations[2]?.name ?? 'Main Market',
      distanceKm: 9.2,
      pickupAwayKm: 1.1,
      offeredFare: 440,
      recommendedFare: 470,
      paymentMethod: 'cash',
      note: 'Waiting near main entrance',
      status: 'open',
      createdAt: Date.now(),
    };
    setDriverRequests((prev) => [extra, ...prev.filter((r) => r.status !== 'declined')]);
    showNotice('New ride requests loaded');
  };

  const handleRebookRide = (ride: CompletedRide) => {
    const targetCity = CITIES[ride.cityId] ?? city;
    setCityId(targetCity.id);
    if (ride.pickupLat != null && ride.pickupLng != null) {
      setPickup({
        id: ride.pickupId,
        name: ride.pickupName,
        area: targetCity.name,
        lat: ride.pickupLat,
        lng: ride.pickupLng,
      });
    } else {
      const foundPickup = targetCity.locations.find((l) => l.id === ride.pickupId);
      if (foundPickup) setPickup(foundPickup);
    }

    if (ride.dropLat != null && ride.dropLng != null) {
      setDrop({
        id: ride.dropId,
        name: ride.dropName,
        area: targetCity.name,
        lat: ride.dropLat,
        lng: ride.dropLng,
      });
    } else {
      const foundDrop = targetCity.locations.find((l) => l.id === ride.dropId);
      if (foundDrop) setDrop(foundDrop);
    }

    setVehicleId(ride.vehicleId === 'intercity' ? 'mini' : ride.vehicleId);
    setActiveSection(ride.vehicleId === 'freight' ? 'freight' : 'ride');
    setBookingStage('draft');
    showNotice(`Route loaded: ${ride.pickupName} → ${ride.dropName}`);
  };

  const handleUseSavedPlace = (place: SavedPlace, as: 'pickup' | 'drop') => {
    const targetCity = CITIES[place.cityId] ?? city;
    const found = targetCity.locations.find((l) => l.id === place.locationId);
    const loc: CityLocation | null = found
      ? found
      : place.lat != null && place.lng != null
      ? {
          id: place.locationId,
          name: place.locationName,
          area: place.area,
          lat: place.lat,
          lng: place.lng,
        }
      : null;
    if (!loc) return;
    if (place.cityId !== cityId) setCityId(place.cityId);
    if (as === 'pickup') setPickup(loc);
    else setDrop(loc);
    setActiveSection('ride');
    setBookingStage('draft');
    showNotice(`${place.label} set as ${as === 'pickup' ? 'pickup' : 'drop-off'}`);
  };

  const handleAddSavedPlace = (label: string, locationId: string) => {
    const loc = city.locations.find((l) => l.id === locationId);
    if (!loc) return;
    setSavedPlaces((prev) => [
      ...prev,
      {
        id: `sp_${Date.now()}`,
        label,
        locationId: loc.id,
        cityId,
        locationName: loc.name,
        area: loc.area,
        lat: loc.lat,
        lng: loc.lng,
      },
    ]);
    showNotice(`Saved ${label}`);
  };

  const handleRemoveSavedPlace = (id: string) => {
    setSavedPlaces((prev) => prev.filter((p) => p.id !== id));
  };

  const handleTopUpWallet = (amount: number) => {
    setWalletBalance((b) => b + amount);
    setTransactions((txs) => [
      {
        id: `tx_top_${Date.now()}`,
        title: 'Wallet Top-up',
        date: 'Today',
        amount,
        type: 'topup',
      },
      ...txs,
    ]);
    showNotice(`Added ${formatINR(amount)} to Arifwala Wallet`);
  };

  const handleWithdrawWallet = (amount: number, methodLabel: string) => {
    setWalletBalance((b) => Math.max(0, b - amount));
    setTransactions((txs) => [
      {
        id: `tx_wd_${Date.now()}`,
        title: `Payout Request · ${methodLabel}`,
        date: 'Today',
        amount: -amount,
        type: 'ride',
      },
      ...txs,
    ]);
    showNotice(`Payout request of ${formatINR(amount)} logged for ${methodLabel}`);
  };

  const handlePrimaryHeaderAction = () => {
    if (activeRide) {
      setActiveSection('ride');
      setBookingStage('active');
      return;
    }
    if (activeSection === 'driver') {
      setIsDriverOnline((v) => !v);
      return;
    }
    if (bookingStage === 'draft') {
      handleStartBidding();
    } else {
      setActiveSection('ride');
    }
  };

  const cityVehicles = VEHICLE_OPTIONS.filter((v) => v.category === 'city');

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en">
      <div className="flex min-h-screen flex-col bg-[#F4F6F8] text-slate-900 lg:h-screen lg:overflow-hidden">
        {quotaExceeded && (
          <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-950 underline hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <TopBar
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          onPrimaryAction={handlePrimaryHeaderAction}
          hasActiveRide={Boolean(activeRide)}
          isDriverOnline={isDriverOnline}
        />

        {bannerNotice && (
          <div
            role="status"
            className="fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
          >
            {bannerNotice}
          </div>
        )}

        <main className="flex flex-1 flex-col pb-16 md:pb-0 lg:grid lg:grid-cols-[440px_1fr] lg:overflow-hidden">
          <section
            aria-label="Interactive world map"
            className="order-1 h-[44vh] min-h-[320px] w-full border-b border-slate-200 lg:order-2 lg:h-full lg:border-b-0 lg:border-l"
          >
            <WorldGoogleMap
              presets={WORLD_PRESETS}
              activePresetId={activePresetId}
              onSelectPreset={handleSelectWorldPreset}
              pickup={pickup}
              drop={effectiveDrop}
              selectionTarget={selectionTarget}
              onSetSelectionTarget={setSelectionTarget}
              onMapClickLocation={handleMapClickLocation}
              selectedVehicle={effectiveVehicleId}
              activeRide={activeRide}
              distanceKm={distanceKm}
              durationMin={durationMin}
              isBidding={bookingStage === 'bidding'}
              onRouteComputed={handleRouteComputed}
              userLocation={userLocation}
              userLocationInfo={userLocationInfo}
              locationStatus={locationStatus}
              locationStatusMessage={locationStatusMessage}
              isOnline={isOnline}
              liveTracking={liveTracking}
              followDevice={followDevice}
              gpsTrail={gpsTrail}
              gpsDistanceKm={gpsDistanceKm}
              onStartLiveGps={handleStartLiveGps}
              onStopLiveGps={handleStopLiveGps}
              onToggleFollowDevice={handleToggleFollowDevice}
              onClearGpsTrail={handleClearGpsTrail}
              onSyncPickupToDevice={handleSyncPickupToDevice}
              gpsFixCount={gpsFixCount}
              onUserPanMap={handleUserPanMap}
              locatingDevice={locatingDevice}
              onLocateMe={() => locateDevice(false)}
              focusCamera={focusCamera}
            />
          </section>

          <section
            aria-label="Booking controls"
            className="panel-scroll order-2 flex-1 overflow-y-auto bg-[#F4F6F8] p-4 lg:order-1 lg:h-full lg:p-5"
          >
            {showCustomerSignUp ? (
              <CustomerSignUpPanel
                profile={customerProfile}
                onUpdateProfile={(next) => {
                  setCustomerProfile(next);
                  if (auth.currentUser && next.status === 'pending_approval') {
                    syncCustomerProfileToCloud(next).catch(() => {});
                  }
                }}
                onBack={() => setShowCustomerSignUp(false)}
                onNotify={showNotice}
              />
            ) : activeSection === 'admin' ? (
              <AdminLedgerPanel
                firebaseUser={firebaseUser}
                authReady={authReady}
                settings={adminSettings}
                onUpdateSettings={setAdminSettings}
                rides={rideHistory}
                driverEarnings={driverEarnings}
                driverTrips={driverTrips}
                walletBalance={walletBalance}
                companyBalance={companyBalance}
                companyLedger={companyLedger}
                driverProfile={driverProfile}
                onUpdateDriverProfile={(next) => {
                  setDriverProfile(next);
                  if (auth.currentUser) {
                    syncDriverProfileToCloud(next).catch(() => {});
                  }
                }}
                customerProfile={customerProfile}
                onUpdateCustomerProfile={setCustomerProfile}
                onBack={() =>
                  handleSelectSection(previousSection === 'admin' ? 'ride' : previousSection)
                }
                onNotify={showNotice}
              />
            ) : activeSection === 'driver' ? (
              <DriverModePanel
                isOnline={isDriverOnline}
                onToggleOnline={() => setIsDriverOnline((v) => !v)}
                requests={driverRequests}
                cityName={city.name}
                todayEarnings={driverEarnings}
                todayTrips={driverTrips}
                walletBalance={walletBalance}
                commissionPct={adminSettings.commissionPct}
                autoDeductCommission={adminSettings.autoDeductCommission !== false}
                companyBalance={companyBalance}
                onToggleAutoCommission={handleToggleAutoCommission}
                transactions={transactions}
                driverProfile={driverProfile}
                onUpdateDriverProfile={(next) => {
                  setDriverProfile(next);
                  if (auth.currentUser) {
                    syncDriverProfileToCloud(next).catch(() => {});
                  }
                }}
                onClaimFare={handleDriverClaimFare}
                onAcceptIntercityLead={handleAcceptIntercityLead}
                onDeclineRequest={handleDriverDecline}
                onCompleteDriverTrip={handleCompleteDriverTrip}
                onRefreshRequests={handleRefreshDriverRequests}
                onSwitchToPassenger={handleBackFromDriver}
                onNavigateSection={handleSelectSection}
                onTopUpWallet={handleTopUpWallet}
                onWithdrawWallet={handleWithdrawWallet}
                onNotify={showNotice}
              />
            ) : activeSection === 'history' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectSection(previousSection === 'history' ? 'ride' : previousSection)
                    }
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
                    {previousSection === 'driver' ? 'Driver Mode' : 'Back'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSection('driver')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                  >
                    Driver Mode
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <RidesAndWalletPanel
                  rides={rideHistory}
                  savedPlaces={savedPlaces}
                  city={city}
                  walletBalance={walletBalance}
                  transactions={transactions}
                  initialTab={historyTab}
                  onRebookRide={handleRebookRide}
                  onUseSavedPlace={handleUseSavedPlace}
                  onAddSavedPlace={handleAddSavedPlace}
                  onRemoveSavedPlace={handleRemoveSavedPlace}
                  onTopUpWallet={handleTopUpWallet}
                />
              </div>
            ) : activeRide && bookingStage === 'active' ? (
              <ActiveRidePanel
                ride={activeRide}
                onAdvanceStep={handleAdvanceStep}
                onSendMessage={handleSendMessage}
                onCancelRide={handleCancelActiveRide}
                onCompleteWithRating={handleCompleteWithRating}
              />
            ) : bookingStage === 'bidding' ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={handleCancelBidding}
                        aria-label="Back to edit fare"
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-800 transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
                      </button>
                      <div>
                        <h1 className="font-display text-lg font-bold text-slate-900">
                          Choose your driver
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {getVehicleOption(effectiveVehicleId).name} · {pickup.name} →{' '}
                          {activeSection === 'intercity' ? selectedIntercity.name : drop.name}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11px] text-slate-500">Your offer</div>
                      <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                        {formatINR(offeredFare)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => handleBoostOffer(fareStep * 2)}
                      className="min-h-[38px] flex-1 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                    >
                      Raise +{formatINR(fareStep * 2)}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBoostOffer(fareStep * 4)}
                      className="min-h-[38px] flex-1 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Raise +{formatINR(fareStep * 4)}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelBidding}
                      className="min-h-[38px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                {driverOffers.length === 0 ? (
                  <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-slate-900" />
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      Sending your {formatINR(offeredFare)} offer to nearby drivers
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Incoming bids and counter-offers will appear here in seconds.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {driverOffers.map((offer) => (
                      <DriverOfferCard
                        key={offer.id}
                        offer={offer}
                        riderOfferedFare={offeredFare}
                        onAccept={(o) => acceptOffer(o)}
                        onCounter={handleCounterDriverOffer}
                        onDecline={handleDeclineOffer}
                      />
                    ))}
                    {driverOffers.length < 4 && (
                      <div className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Listening for more driver bids…</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Passenger / Customer Sign Up / Driver Mode Quick Arrow Switch Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {activeSection !== 'ride' && (
                      <button
                        type="button"
                        onClick={() => handleSelectSection('ride')}
                        aria-label="Back to City Ride"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowCustomerSignUp(true)}
                      className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:border-slate-900 cursor-pointer"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                        {customerProfile.photoDataUrl ? (
                          <img
                            src={customerProfile.photoDataUrl}
                            alt={customerProfile.fullName || 'Customer'}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-3.5 w-3.5 text-slate-600" />
                        )}
                      </span>
                      <span className="whitespace-nowrap">
                        {customerProfile.status === 'verified'
                          ? customerProfile.fullName.split(' ')[0] || 'Verified'
                          : customerProfile.status === 'pending_approval' ||
                            customerProfile.status === 'otp_sent'
                          ? 'Verify OTP'
                          : 'Sign Up'}
                      </span>
                      {customerProfile.status === 'verified' && (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectSection('driver')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
                  >
                    Driver Mode
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>
                </div>

                <div className="px-0.5">
                  <h1
                    className="font-display text-2xl font-extrabold tracking-tight text-slate-900"
                    style={{ textWrap: 'balance' }}
                  >
                    {activeSection === 'freight'
                      ? 'Book loader & cargo'
                      : activeSection === 'intercity'
                      ? 'City to city rides'
                      : 'Name your fare, ride anywhere'}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {activeSection === 'freight'
                      ? 'Suzuki pickups and mini trucks with load bidding and optional helpers.'
                      : activeSection === 'intercity'
                      ? 'Offer your motorway outstation fare directly to verified cab drivers.'
                      : 'Auto-locates your device online in Pakistan or search any place worldwide.'}
                  </p>
                </div>

                {activeSection === 'freight' && (
                  <div className="relative h-32 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-200">
                    {!freightImgError ? (
                      <img
                        src={FREIGHT_BANNER_URL}
                        alt="Urban cargo pickup van ready for city transport"
                        referrerPolicy="no-referrer"
                        onError={() => setFreightImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 text-slate-600">
                        <Truck className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                    <div className="absolute bottom-3 left-3.5 text-white">
                      <div className="font-display text-sm font-bold">
                        Suzuki Ravi / Shehzore · Up to 1,200 kg
                      </div>
                      <div className="text-[11px] text-slate-200">
                        Shifting · Wholesale goods · Loading helpers
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-stretch gap-3">
                    <div className="flex flex-col items-center py-4">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#A7F432] ring-2 ring-slate-900" />
                      <span className="my-1 w-px flex-1 bg-slate-300" />
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-900" />
                    </div>

                    <div className="flex-1 space-y-2.5">
                      <PlaceSearchInput
                        id="pickup-search"
                        label="Pickup location (GPS or worldwide search)"
                        value={pickup}
                        quickLocations={city.locations}
                        onFocusField={() => setSelectionTarget('pickup')}
                        onSelect={(loc) => {
                          setPickup(loc);
                          setSelectionTarget('drop');
                        }}
                      />

                      {activeSection !== 'intercity' ? (
                        <PlaceSearchInput
                          id="drop-search"
                          label="Drop-off destination (worldwide)"
                          value={drop}
                          quickLocations={city.locations}
                          onFocusField={() => setSelectionTarget('drop')}
                          onSelect={(loc) => setDrop(loc)}
                        />
                      ) : (
                        <div>
                          <label
                            htmlFor="intercity-dest"
                            className="block text-[11px] font-medium text-slate-500"
                          >
                            Destination city
                          </label>
                          <select
                            id="intercity-dest"
                            value={intercityDestId}
                            onChange={(e) => setIntercityDestId(e.target.value)}
                            className="mt-0.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                          >
                            {city.intercityDestinations.map((dest) => (
                              <option key={dest.id} value={dest.id}>
                                {dest.name} — {dest.state} ({dest.distanceKm} km)
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {activeSection !== 'intercity' && (
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={handleSwapLocations}
                          aria-label="Swap pickup and drop-off"
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                        >
                          <ArrowUpDown className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">
                      {distanceKm} km ·{' '}
                      {activeSection === 'intercity'
                        ? selectedIntercity.durationHrs
                        : `${durationMin} min`}
                    </span>
                    <span>Fair est. {formatINR(recommendedFare)}</span>
                  </div>
                </div>

                {activeSection === 'ride' && (
                  <div className="grid grid-cols-2 gap-2">
                    {cityVehicles.map((v) => {
                      const est = calculateRecommendedFare({ vehicleId: v.id, distanceKm });
                      const active = effectiveVehicleId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVehicleId(v.id)}
                          className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-slate-900 bg-white shadow-sm ring-1 ring-slate-900'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                                active
                                  ? 'bg-[#A7F432] text-slate-900'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {getVehicleIcon(v.id)}
                            </span>
                            <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
                              {formatINR(est)}
                            </span>
                          </div>
                          <div className="mt-2.5 font-display text-sm font-bold text-slate-900">
                            {v.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.etaBaseMin} min · {v.seats}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeSection === 'intercity' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setIsRoundTrip(false)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          !isRoundTrip ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        One-way
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsRoundTrip(true)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          isRoundTrip ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        Round trip
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="travel-date"
                          className="block text-[11px] font-medium text-slate-500"
                        >
                          Departure date
                        </label>
                        <input
                          id="travel-date"
                          type="date"
                          value={travelDate}
                          onChange={(e) => setTravelDate(e.target.value)}
                          className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                        />
                      </div>
                      <div>
                        <span className="block text-[11px] font-medium text-slate-500">
                          Passengers
                        </span>
                        <div className="mt-1 flex h-10 items-center justify-between rounded-xl border border-slate-200 px-2">
                          <button
                            type="button"
                            onClick={() => setPassengers((p) => Math.max(1, p - 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
                            aria-label="Decrease passengers"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
                            <Users className="h-3.5 w-3.5 text-slate-500" />
                            {passengers}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPassengers((p) => Math.min(6, p + 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
                            aria-label="Increase passengers"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeSection === 'freight' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <div>
                      <label
                        htmlFor="cargo-type"
                        className="block text-[11px] font-medium text-slate-500"
                      >
                        What are you transporting?
                      </label>
                      <select
                        id="cargo-type"
                        value={cargoType}
                        onChange={(e) => setCargoType(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900"
                      >
                        {CARGO_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-600">Approx. load weight</span>
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {cargoWeightKg} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={1200}
                        step={50}
                        value={cargoWeightKg}
                        onChange={(e) => setCargoWeightKg(Number(e.target.value))}
                        className="fare-slider mt-2"
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Loading helpers
                        </div>
                        <div className="text-[11px] text-slate-500">+Rs. 650 per helper</div>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => setHelpersCount((h) => Math.max(0, h - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
                          aria-label="Remove helper"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                          {helpersCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setHelpersCount((h) => Math.min(3, h + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
                          aria-label="Add helper"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-slate-900">
                      Offer your fare
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        likelihood.tone === 'fast'
                          ? 'text-emerald-700'
                          : likelihood.tone === 'fair'
                          ? 'text-amber-700'
                          : 'text-red-600'
                      }`}
                    >
                      {likelihood.label}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOfferedFare((f) => Math.max(minAllowedFare, f - fareStep))
                      }
                      aria-label="Decrease fare offer"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900 transition-colors hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Minus className="h-5 w-5" />
                    </button>

                    <div className="flex h-12 flex-1 items-center justify-center rounded-xl border-2 border-slate-900 bg-white px-3">
                      <span className="mr-1 font-mono text-base font-bold text-slate-400">
                        Rs.
                      </span>
                      <input
                        type="number"
                        min={minAllowedFare}
                        max={maxAllowedFare * 2}
                        step={10}
                        value={offeredFare}
                        onChange={(e) =>
                          setOfferedFare(Math.max(50, Number(e.target.value) || 0))
                        }
                        className="w-28 bg-transparent text-center font-mono text-2xl font-bold tabular-nums text-slate-900 outline-none"
                        aria-label="Your offered fare in Pakistani Rupees"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setOfferedFare((f) => f + fareStep)}
                      aria-label="Increase fare offer"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900 transition-colors hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="mt-3.5">
                    <input
                      type="range"
                      min={minAllowedFare}
                      max={maxAllowedFare}
                      step={10}
                      value={Math.min(maxAllowedFare, Math.max(minAllowedFare, offeredFare))}
                      onChange={(e) => setOfferedFare(Number(e.target.value))}
                      className="fare-slider"
                      aria-label="Adjust offered fare"
                    />
                    <div className="mt-1.5 text-[11px] text-slate-500">
                      {likelihood.description}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {[
                      {
                        label: '-15%',
                        val: Math.max(
                          minAllowedFare,
                          Math.round((recommendedFare * 0.85) / 10) * 10
                        ),
                      },
                      { label: 'Fair', val: recommendedFare },
                      {
                        label: '+10%',
                        val: Math.round((recommendedFare * 1.1) / 10) * 10,
                      },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setOfferedFare(chip.val)}
                        className={`min-h-[36px] rounded-lg border px-1.5 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                          offeredFare === chip.val
                            ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {chip.label} · {formatINR(chip.val)}
                      </button>
                    ))}
                  </div>

                  <label className="mt-3 flex cursor-pointer items-center gap-2.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoAccept}
                      onChange={(e) => setAutoAccept(e.target.checked)}
                      className="h-4 w-4 rounded accent-slate-900"
                    />
                    <span>
                      Auto-accept the nearest driver matching{' '}
                      <strong className="font-mono">{formatINR(offeredFare)}</strong>
                    </span>
                  </label>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Payment Method
                    </span>
                    <span className="text-[11px] font-semibold text-slate-800">
                      {PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod)?.label ?? 'Cash'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {PAYMENT_OPTIONS.map(({ id, label, Icon }) => {
                      const selected = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPaymentMethod(id)}
                          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                            selected
                              ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod)?.hint ??
                      'Select how you want to pay your driver.'}
                  </p>

                  <input
                    type="text"
                    value={rideNote}
                    onChange={(e) => setRideNote(e.target.value)}
                    placeholder="Optional note for driver (e.g., Gate 2, extra bag)"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleStartBidding}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-5 font-display text-sm font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-[#95E31F] active:scale-[0.99] cursor-pointer"
                >
                  <Check className="h-4 w-4" strokeWidth={2.8} />
                  Find Drivers for {formatINR(offeredFare)}
                </button>
              </div>
            )}
          </section>
        </main>
      </div>
    </APIProvider>
  );
}
