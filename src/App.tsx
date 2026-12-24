import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  SlidersHorizontal,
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
  DriverPaymentMethod,
  DriverRegistrationData,
  DriverRequestItem,
  DriverSettlementReceipt,
  GovTaxLedgerEntry,
  GpsTrailPoint,
  LocationStatus,
  PaymentMethod,
  SavedPlace,
  UserRole,
  VehicleId,
  WalletTransaction,
  WorldRegionPreset,
} from './types/ride';
import {
  calculateDurationMin,
  calculateRecommendedFare,
  calculateRouteDistanceKm,
  formatINR,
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
  reverseGeocodeDeviceCoords,
} from './utils/deviceLocation';
import { TopBar } from './components/TopBar';
import {
  GeoWatchErrorCode,
  LiveGpsFixPayload,
  WorldLeafletMap,
} from './components/WorldLeafletMap';
import { PlaceSearchInput } from './components/PlaceSearchInput';
import { DriverOfferCard } from './components/DriverOfferCard';
import { ActiveRidePanel } from './components/ActiveRidePanel';
import { DriverModePanel } from './components/DriverModePanel';
import { RidesAndWalletPanel } from './components/RidesAndWalletPanel';
import { CustomerSignUpPanel } from './components/CustomerSignUpPanel';
import { CustomerRideTier, CustomerSideDrawer } from './components/CustomerSideDrawer';
import { DriverPageView, DriverSideDrawer, DriverThemeMode } from './components/DriverSideDrawer';
import { DriverHubTab } from './components/DriverProfileHub';
import { DEFAULT_DRIVER_PAYMENT_ACCOUNTS } from './components/DriverPaymentsPanel';
import { DriverSettlementModal } from './components/DriverSettlementModal';
import { PakistanCitiesModal } from './components/PakistanCitiesModal';
import { PakistanLocationEntry } from './data/pakistanLocations';
import { AppLanguage, OnboardingFlow } from './components/OnboardingFlow';
import {
  AccountScreenTab,
  CustomerAccountScreens,
  NoInternetScreen,
  NotificationPrefs,
} from './components/CustomerAccountScreens';
import { AdminLedgerPanel, DEFAULT_ADMIN_SETTINGS } from './components/AdminLedgerPanel';
import { AppTafseelModal } from './components/AppTafseelModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthGateMode, AuthGateScreen, RegistrationDraft } from './components/AuthGateScreen';
import { auth, signOutFirebase, testConnection } from './lib/firebase';
import {
  fetchCloudAdminSettings,
  fetchMyCustomerProfile,
  fetchMyDriverProfile,
  recordCloudCommissionEntry,
  recordCloudRide,
  syncCustomerProfileToCloud,
  syncDriverProfileToCloud,
} from './lib/firestoreService';

const AUTH_PATHS = new Set(['/login', '/signin', '/register', '/signup', '/auth']);

function isAuthPathname(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return AUTH_PATHS.has(normalized);
}

function getSectionFromLocation(): AppSection {
  if (typeof window === 'undefined') return 'ride';
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (hash === '#admin' || params.get('admin') === 'true' || params.get('admin') === '1' || path === '/admin') {
    return 'admin';
  }
  const qSec = params.get('section')?.toLowerCase();
  if (qSec === 'driver' || path === '/driver') return 'driver';
  if (qSec === 'intercity' || path === '/intercity') return 'intercity';
  if (qSec === 'freight' || path === '/freight') return 'freight';
  if (qSec === 'history' || path === '/history') return 'history';
  return 'ride';
}

function getRoutePathForSection(section: AppSection): string {
  switch (section) {
    case 'admin':
      return '/admin';
    case 'driver':
      return '/driver';
    case 'intercity':
      return '/intercity';
    case 'freight':
      return '/freight';
    case 'history':
      return '/history';
    case 'ride':
    default:
      return '/ride';
  }
}

const SECTION_LABELS: Record<AppSection, string> = {
  ride: 'City Ride booking',
  intercity: 'City to City booking',
  freight: 'Courier & Freight booking',
  history: 'My Rides & Wallet',
  driver: 'Driver Mode',
  admin: 'Admin Panel',
};

const STORAGE_KEY = 'biddrive_pk_live_v1';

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
  govTaxBalance?: number;
  govTaxLedger?: GovTaxLedgerEntry[];
}

const EMPTY_LOCATION: CityLocation = {
  id: '',
  name: '',
  area: '',
  lat: 0,
  lng: 0,
};

function hasValidLocation(loc: CityLocation | null | undefined): loc is CityLocation {
  return Boolean(loc && loc.name.trim() && (loc.lat !== 0 || loc.lng !== 0));
}

const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  fullName: '',
  phone: '',
  email: '',
  cnicNumber: '',
  status: 'unregistered',
};

const DEFAULT_DRIVER_PROFILE: DriverRegistrationData = {
  fullName: '',
  phone: '',
  city: 'Lahore',
  vehicleType: 'mini',
  vehicleModel: '',
  plateNumber: '',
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
  intercityCities: ['Lahore', 'Islamabad', 'Karachi', 'Multan', 'Arifwala'],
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

  // Active user role ('customer' | 'driver') & navigation / route-protection state
  const initialRequestedSection = useMemo(() => getSectionFromLocation(), []);
  const [userRole, setUserRole] = useState<UserRole>(
    initialRequestedSection === 'driver' ? 'driver' : 'customer'
  );
  const [activeSection, setActiveSection] = useState<AppSection>(initialRequestedSection);
  const [previousSection, setPreviousSection] = useState<AppSection>('ride');
  const [authMode, setAuthMode] = useState<AuthGateMode>(() => {
    if (typeof window === 'undefined') return 'login';
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    return path === '/register' || path === '/signup' ? 'register' : 'login';
  });
  const [authRedirectNotice, setAuthRedirectNotice] = useState<string | null>(null);
  const intendedSectionRef = useRef<AppSection>(initialRequestedSection);

  // Automatic route protection & redirect synchronization
  useEffect(() => {
    if (!authReady) return;

    const enforceRouteProtection = () => {
      const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const requested = getSectionFromLocation();

      if (!firebaseUser) {
        const isRegisterRoute =
          currentPath === '/register' || currentPath === '/signup' || hash === '#/register';
        const isExplicitAuthRoute = isAuthPathname(currentPath) || hash === '#/login' || hash === '#/register' || hash === '#/auth';

        if (!isExplicitAuthRoute) {
          intendedSectionRef.current = requested;
          setAuthRedirectNotice(
            `Please sign in or register to access ${SECTION_LABELS[requested]}.`
          );
          window.history.replaceState(null, '', '/login');
          setAuthMode('login');
        } else {
          setAuthMode(isRegisterRoute ? 'register' : 'login');
          if (hash === '#admin' || params.get('admin') === 'true') {
            intendedSectionRef.current = 'admin';
          }
        }
        return;
      }

      // User IS authenticated
      setAuthRedirectNotice(null);
      if (isAuthPathname(currentPath) || hash === '#/login' || hash === '#/register' || hash === '#/auth') {
        const target = intendedSectionRef.current || 'ride';
        setActiveSection(target);
        setUserRole(target === 'driver' ? 'driver' : 'customer');
        window.history.replaceState(null, '', getRoutePathForSection(target));
        return;
      }

      if (hash === '#admin' || params.get('admin') === 'true' || params.get('admin') === '1' || currentPath === '/admin') {
        setActiveSection('admin');
      } else if (currentPath === '/driver') {
        setUserRole('driver');
        setActiveSection('driver');
      } else if (currentPath === '/intercity' || currentPath === '/freight' || currentPath === '/history' || currentPath === '/ride') {
        const nextSec = currentPath.slice(1) as AppSection;
        setUserRole('customer');
        setActiveSection(nextSec);
      }
    };

    enforceRouteProtection();
    window.addEventListener('popstate', enforceRouteProtection);
    window.addEventListener('hashchange', enforceRouteProtection);
    return () => {
      window.removeEventListener('popstate', enforceRouteProtection);
      window.removeEventListener('hashchange', enforceRouteProtection);
    };
  }, [authReady, firebaseUser]);

  // Hydrate cloud customer/driver metadata once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let active = true;

    fetchMyCustomerProfile()
      .then((cloudCust) => {
        if (!active) return;
        setCustomerProfile((prev) => ({
          ...prev,
          fullName: cloudCust?.fullName || prev.fullName || firebaseUser.displayName || '',
          email: cloudCust?.email || prev.email || firebaseUser.email || '',
          phone: cloudCust?.phone || prev.phone,
          cnicNumber: cloudCust?.cnicNumber || prev.cnicNumber,
          status:
            prev.status === 'verified'
              ? 'verified'
              : cloudCust?.status && cloudCust.status !== 'unregistered'
              ? cloudCust.status
              : prev.status,
        }));
      })
      .catch(() => {
        if (!active) return;
        setCustomerProfile((prev) => ({
          ...prev,
          fullName: prev.fullName || firebaseUser.displayName || '',
          email: prev.email || firebaseUser.email || '',
        }));
      });

    fetchMyDriverProfile()
      .then((cloudDrv) => {
        if (!active || !cloudDrv) return;
        setDriverProfile((prev) => ({
          ...prev,
          fullName: cloudDrv.fullName || prev.fullName || firebaseUser.displayName || '',
          phone: cloudDrv.phone || prev.phone,
          city: cloudDrv.city || prev.city,
          vehicleType: cloudDrv.vehicleType || prev.vehicleType,
          vehicleModel: cloudDrv.vehicleModel || prev.vehicleModel,
          plateNumber: cloudDrv.plateNumber || prev.plateNumber,
          cnicNumber: cloudDrv.cnicNumber || prev.cnicNumber,
          licenseNumber: cloudDrv.licenseNumber || prev.licenseNumber,
          registrationStatus:
            prev.registrationStatus === 'verified'
              ? 'verified'
              : cloudDrv.registrationStatus || prev.registrationStatus,
          intercityCities: cloudDrv.intercityCities || prev.intercityCities,
        }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [authReady, firebaseUser]);

  const [cityId, setCityId] = useState<CityId>('arifwala');
  const [activePresetId, setActivePresetId] = useState<string>('pakistan');
  const city = CITIES[cityId];

  // Pickup & drop-off start empty on page load until chosen or synced to live device GPS
  const [pickup, setPickup] = useState<CityLocation>(EMPTY_LOCATION);
  const [drop, setDrop] = useState<CityLocation>(EMPTY_LOCATION);
  const [selectionTarget, setSelectionTarget] = useState<'pickup' | 'drop'>('pickup');

  // Live online device GPS / IP location state
  const [userLocationInfo, setUserLocationInfo] = useState<DeviceLocationInfo | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('checking');
  const [locationStatusMessage, setLocationStatusMessage] = useState<string>(
    'Checking live GPS · Suba Punjab Map…'
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [liveTracking, setLiveTracking] = useState<boolean>(true);
  const [followDevice, setFollowDevice] = useState<boolean>(true);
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

  // Intercity options (any city in Pakistan via search or quick chips)
  const [intercityDestId, setIntercityDestId] = useState<string>(
    CITIES.lahore.intercityDestinations[0].id
  );
  const [customIntercityDrop, setCustomIntercityDrop] = useState<CityLocation | null>(null);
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
  const customerMainRef = useRef<HTMLElement | null>(null);

  const closestOfferEtaMin = useMemo(() => {
    if (driverOffers.length === 0) return null;
    return Math.min(...driverOffers.map((o) => o.etaMin));
  }, [driverOffers]);

  // Persisted user data
  const [rideHistory, setRideHistory] = useState<CompletedRide[]>(
    initialPersisted.rideHistory ?? INITIAL_RIDE_HISTORY
  );
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(
    initialPersisted.savedPlaces ?? INITIAL_SAVED_PLACES
  );
  const [walletBalance, setWalletBalance] = useState<number>(
    initialPersisted.walletBalance ?? 0
  );
  const [transactions, setTransactions] = useState<WalletTransaction[]>(
    initialPersisted.transactions ?? INITIAL_WALLET_TXNS
  );

  // Navigation & history sub-tab state
  const [historyTab, setHistoryTab] = useState<'rides' | 'places' | 'wallet'>('rides');
  const [showCustomerSignUp, setShowCustomerSignUp] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [cityMenuMode, setCityMenuMode] = useState<'city' | 'drop'>('city');
  const [selectedAreaLabel, setSelectedAreaLabel] = useState('');
  const [showBookingOptions, setShowBookingOptions] = useState(false);
  const [rideTier, setRideTier] = useState<CustomerRideTier>('economy');
  const [driverSubView, setDriverSubView] = useState<DriverPageView>('home');
  const [driverHubOpen, setDriverHubOpen] = useState<DriverHubTab | null>(null);
  const [driverPaymentOpen, setDriverPaymentOpen] = useState<DriverPaymentMethod | null>(null);
  const [driverThemeMode, setDriverThemeMode] = useState<DriverThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('biddrive_driver_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });
  const [isNightTime, setIsNightTime] = useState<boolean>(() => {
    const h = new Date().getHours();
    return h >= 18 || h < 6;
  });

  useEffect(() => {
    const updateClock = () => {
      const h = new Date().getHours();
      setIsNightTime(h >= 18 || h < 6);
    };
    const timer = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('biddrive_driver_theme', driverThemeMode);
    } catch {
      // ignore storage errors
    }
  }, [driverThemeMode]);

  const [customerDarkMode, setCustomerDarkMode] = useState(false);
  const [accountTabOpen, setAccountTabOpen] = useState<AccountScreenTab | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<'customer' | 'driver' | null>(null);
  const [showTafseelModal, setShowTafseelModal] = useState(false);
  const [appLanguage, setAppLanguage] = useState<AppLanguage>('ur');
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    rideUpdates: true,
    offers: true,
    promotions: false,
    sound: true,
    vibration: true,
  });

  const isDriverDarkActive =
    userRole === 'driver' &&
    activeSection !== 'admin' &&
    (driverThemeMode === 'dark' || (driverThemeMode === 'auto' && isNightTime));
  const isAppDarkActive =
    activeSection === 'admin'
      ? false
      : userRole === 'driver'
      ? isDriverDarkActive
      : customerDarkMode;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isAppDarkActive);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isAppDarkActive]);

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
    initialPersisted.driverEarnings ?? 0
  );
  const [driverTrips, setDriverTrips] = useState<number>(
    initialPersisted.driverTrips ?? 0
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
  const [govTaxBalance, setGovTaxBalance] = useState<number>(
    initialPersisted.govTaxBalance ?? 0
  );
  const [govTaxLedger, setGovTaxLedger] = useState<GovTaxLedgerEntry[]>(
    initialPersisted.govTaxLedger ?? []
  );
  const [settlementReceipt, setSettlementReceipt] =
    useState<DriverSettlementReceipt | null>(null);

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
        govTaxBalance,
        govTaxLedger,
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
    govTaxBalance,
    govTaxLedger,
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
        const cityLabel = `${CITIES[nearestCityId].name}, Pakistan`;
        const placeText = info.city
          ? formatDevicePlaceLabel(info)
          : nearestDist < 55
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
        if (nearestDist < 45) {
          setIntercityDestId(CITIES[nearestCityId].intercityDestinations[0].id);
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

  const lastReverseGridRef = useRef<string>('');

  const enrichDeviceGpsPlace = useCallback(
    (lat: number, lng: number, accuracyMeters?: number) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const gridKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      if (lastReverseGridRef.current === gridKey) return;
      lastReverseGridRef.current = gridKey;

      reverseGeocodeDeviceCoords(lat, lng).then((geo) => {
        if (!geo || (!geo.area && !geo.city)) {
          lastReverseGridRef.current = '';
          return;
        }
        const placeName = geo.area || geo.city || '';
        const accText = accuracyMeters != null ? ` (±${Math.round(accuracyMeters)}m)` : '';

        setUserLocationInfo((curr) => {
          if (!curr || curr.source !== 'gps') return curr;
          return {
            ...curr,
            city: placeName || curr.city,
            region: geo.region || curr.region,
            country: geo.country || curr.country,
            countryCode: geo.countryCode || curr.countryCode,
          };
        });

        setLocationStatusMessage(`Live GPS · ${placeName}${accText}`);
        setPickup((curr) =>
          curr.id.startsWith('gps_') || curr.id.startsWith('sync_')
            ? {
                ...curr,
                name: placeName ? `My Location (${placeName})` : curr.name,
                area: `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`,
              }
            : curr
        );
      });
    },
    []
  );

  const startDirectGpsWatch = useCallback(
    (highAccuracy: boolean, preserveExistingFix = false) => {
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
          const nearLabel = `${CITIES[nearId].name}, Pakistan`;
          const updatedPlaceText =
            nearDist < 55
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

          enrichDeviceGpsPlace(coords.lat, coords.lng, nextAcc);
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
            if (!preserveExistingFix) {
              setLocationStatusMessage('Switching to fast Wi-Fi / network location…');
            }
            startDirectGpsWatch(false, preserveExistingFix);
            return;
          }

          if (!receivedAnyFix && !preserveExistingFix) {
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
          maximumAge: highAccuracy ? 4000 : 30000,
          timeout: highAccuracy ? 10000 : 15000,
        }
      );

      watchIdRef.current = id;
    },
    [stopWatcher, appendTrailPoint, applyDetectedLocation, enrichDeviceGpsPlace, showNotice]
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
        startDirectGpsWatch(true, true);
        enrichDeviceGpsPlace(gpsInfo.lat, gpsInfo.lng, gpsInfo.accuracyMeters);

        const { cityId: nearId, distanceKm: nearDist } = findNearestCity(
          { lat: gpsInfo.lat, lng: gpsInfo.lng },
          CITIES
        );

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
        setLocationStatusMessage('Offline · Showing Punjab Map');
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
          ? 'GPS blocked · Showing Pakistan Map'
          : 'Select any city on Pakistan Map'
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

  const handleMapLiveGpsFix = useCallback(
    (fix: LiveGpsFixPayload) => {
      const coords = { lat: fix.lat, lng: fix.lng };
      const { cityId: nearId, distanceKm: nearDist } = findNearestCity(coords, CITIES);
      const nearLabel = `${CITIES[nearId].name}, Pakistan`;
      const placeText =
        nearDist < 55
          ? nearLabel
          : `${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`;

      const isFirstFix = !hasLockedFirstFixRef.current;
      if (isFirstFix) {
        hasLockedFirstFixRef.current = true;
        applyDetectedLocation(
          {
            lat: fix.lat,
            lng: fix.lng,
            source: 'gps',
            accuracyMeters: fix.accuracyMeters,
            speedKmh: fix.speedKmh,
            heading: fix.heading,
            altitudeMeters: fix.altitudeMeters,
            timestamp: fix.timestamp,
          },
          false,
          true
        );
        setGpsTrail([{ lat: fix.lat, lng: fix.lng, timestamp: fix.timestamp }]);
      } else {
        appendTrailPoint(fix.lat, fix.lng, fix.timestamp);
        setUserLocationInfo((curr) => ({
          lat: fix.lat,
          lng: fix.lng,
          source: 'gps',
          accuracyMeters: fix.accuracyMeters,
          speedKmh: fix.speedKmh,
          heading: fix.heading,
          altitudeMeters: fix.altitudeMeters,
          city: curr?.source === 'gps' ? curr.city : undefined,
          region: curr?.source === 'gps' ? curr.region : undefined,
          country: curr?.source === 'gps' ? curr.country : undefined,
          countryCode: curr?.source === 'gps' ? curr.countryCode : undefined,
          timestamp: fix.timestamp,
        }));
      }

      setGpsFixCount((c) => c + 1);
      setLocatingDevice(false);
      setLiveTracking(true);
      setLocationStatus('gps_live');
      setLocationStatusMessage(
        `Live GPS · ${placeText} (±${Math.round(fix.accuracyMeters)}m)`
      );
      enrichDeviceGpsPlace(fix.lat, fix.lng, fix.accuracyMeters);
    },
    [applyDetectedLocation, appendTrailPoint, enrichDeviceGpsPlace]
  );

  const handleMapLiveGpsError = useCallback(
    (code: GeoWatchErrorCode, message: string) => {
      setLocatingDevice(false);
      if (code === 'permission_denied' || code === 'unsupported') {
        setLiveTracking(false);
        setFollowDevice(false);
        setLocationStatus(code === 'permission_denied' ? 'blocked' : 'error');
        setLocationStatusMessage(message);
        if (navigator.onLine && !hasLockedFirstFixRef.current) {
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
              true
            );
          });
        }
        return;
      }

      if (!hasLockedFirstFixRef.current) {
        setLocationStatus('error');
        setLocationStatusMessage(message);
      }
    },
    [applyDetectedLocation]
  );

  const handleStartLiveGps = useCallback(() => {
    locateReqIdRef.current += 1;
    hasLockedFirstFixRef.current = false;
    setGpsFixCount(0);
    setLocatingDevice(true);
    setLiveTracking(true);
    setFollowDevice(true);
    setLocationStatus('checking');
    setLocationStatusMessage('Requesting high-accuracy device GPS…');
  }, []);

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
      if (!liveTracking && auth.currentUser) {
        locateDevice(true);
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [liveTracking, locateDevice, showNotice]);

  const selectedIntercity = useMemo(() => {
    const originRef = hasValidLocation(pickup)
      ? pickup
      : userLocation
      ? {
          id: 'device_origin',
          name: 'My Location',
          area: '',
          lat: userLocation.lat,
          lng: userLocation.lng,
        }
      : city.locations[0];
    if (customIntercityDrop) {
      const dKm = calculateRouteDistanceKm(originRef, customIntercityDrop);
      const mins = calculateDurationMin(dKm, 'intercity');
      const hrs = Math.floor(mins / 60);
      const rem = mins % 60;
      return {
        id: customIntercityDrop.id,
        name: customIntercityDrop.name,
        state: customIntercityDrop.area || 'Pakistan',
        lat: customIntercityDrop.lat,
        lng: customIntercityDrop.lng,
        distanceKm: dKm,
        durationHrs: `${hrs}h ${String(rem).padStart(2, '0')}m`,
        baseFare: calculateRecommendedFare({ vehicleId: 'intercity', distanceKm: dKm }),
      };
    }
    return (
      city.intercityDestinations.find((d) => d.id === intercityDestId) ??
      city.intercityDestinations[0]
    );
  }, [city, intercityDestId, customIntercityDrop, pickup, userLocation]);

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
    if (activeSection === 'intercity') {
      if (liveRouteMetrics && liveRouteMetrics.key === routePairKey && hasValidLocation(pickup)) {
        return liveRouteMetrics.distanceKm;
      }
      return selectedIntercity.distanceKm;
    }
    if (!hasValidLocation(pickup) || !hasValidLocation(effectiveDrop)) {
      return 0;
    }
    if (liveRouteMetrics && liveRouteMetrics.key === routePairKey) {
      return liveRouteMetrics.distanceKm;
    }
    return calculateRouteDistanceKm(pickup, effectiveDrop);
  }, [activeSection, selectedIntercity, liveRouteMetrics, routePairKey, pickup, effectiveDrop]);

  const durationMin = useMemo(() => {
    if (activeSection === 'intercity') {
      if (liveRouteMetrics && liveRouteMetrics.key === routePairKey && hasValidLocation(pickup)) {
        return liveRouteMetrics.durationMin;
      }
      const parts = selectedIntercity.durationHrs.match(/(\d+)h\s*(\d+)?m?/);
      const hrs = parts ? Number(parts[1]) : 3;
      const mins = parts && parts[2] ? Number(parts[2]) : 0;
      return hrs * 60 + mins;
    }
    if (!hasValidLocation(pickup) || !hasValidLocation(effectiveDrop)) {
      return 0;
    }
    if (liveRouteMetrics && liveRouteMetrics.key === routePairKey) {
      return liveRouteMetrics.durationMin;
    }
    return calculateDurationMin(distanceKm, effectiveVehicleId);
  }, [activeSection, selectedIntercity, liveRouteMetrics, routePairKey, distanceKm, effectiveVehicleId, pickup, effectiveDrop]);

  const recommendedFare = useMemo(() => {
    if (activeSection === 'intercity' && !customIntercityDrop) {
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
    setCustomIntercityDrop(null);
    if (preset.id === 'pakistan') {
      showNotice('Suba Punjab Map — Filhaal service sirf Punjab ke liye hai');
      return;
    }
    if (preset.cityId) {
      const nextCity = CITIES[preset.cityId];
      setCityId(preset.cityId);
      setPickup(nextCity.locations[0]);
      setDrop(nextCity.locations[Math.min(1, nextCity.locations.length - 1)]);
      setIntercityDestId(nextCity.intercityDestinations[0].id);
      showNotice(`Switched to ${nextCity.name}, Pakistan`);
    } else if (preset.pickup && preset.drop) {
      setPickup(preset.pickup);
      setDrop(preset.drop);
      showNotice(`Switched map to ${preset.label}, Pakistan`);
    }
    if (bookingStage === 'bidding') {
      clearOfferTimers();
      setDriverOffers([]);
      setBookingStage('draft');
    }
  };

  const handleChangeAuthMode = useCallback((nextMode: AuthGateMode) => {
    setAuthMode(nextMode);
    const targetPath = nextMode === 'register' ? '/register' : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState(null, '', targetPath);
    }
  }, []);

  const handleAuthenticatedFromGate = useCallback(
    async (draft?: RegistrationDraft) => {
      setAuthRedirectNotice(null);
      if (draft) {
        if (draft.role === 'driver') {
          const nextDriver: DriverRegistrationData = {
            ...driverProfile,
            fullName: draft.fullName,
            phone: draft.phone,
            city: draft.city || driverProfile.city,
            vehicleType: draft.vehicleType || driverProfile.vehicleType,
            vehicleModel: draft.vehicleModel || driverProfile.vehicleModel,
          };
          setDriverProfile(nextDriver);
          setUserRole('driver');
          setActiveSection('driver');
          intendedSectionRef.current = 'driver';
          window.history.replaceState(null, '', '/driver');
          if (auth.currentUser) {
            syncDriverProfileToCloud(nextDriver).catch(() => {});
          }
        } else {
          const nextCustomer: CustomerProfile = {
            ...customerProfile,
            fullName: draft.fullName,
            phone: draft.phone,
            email: customerProfile.email || auth.currentUser?.email || '',
          };
          setCustomerProfile(nextCustomer);
          setUserRole('customer');
          setActiveSection('ride');
          intendedSectionRef.current = 'ride';
          window.history.replaceState(null, '', '/ride');
          if (auth.currentUser && nextCustomer.status !== 'unregistered') {
            syncCustomerProfileToCloud(nextCustomer).catch(() => {});
          }
        }
        return;
      }

      const targetSection = intendedSectionRef.current || (userRole === 'driver' ? 'driver' : 'ride');
      setActiveSection(targetSection);
      if (targetSection === 'driver') {
        setUserRole('driver');
      } else if (targetSection !== 'admin') {
        setUserRole('customer');
      }
      window.history.replaceState(null, '', getRoutePathForSection(targetSection));
    },
    [customerProfile, driverProfile, userRole]
  );

  const handleSignOut = useCallback(async () => {
    stopWatcher();
    setIsDrawerOpen(false);
    setAccountTabOpen(null);
    setShowCustomerSignUp(false);
    setShowOnboarding(null);
    setBookingStage('draft');
    setDriverOffers([]);
    setActiveRide(null);
    setDriverHubOpen(null);
    setDriverPaymentOpen(null);
    setDriverSubView('home');
    setUserRole('customer');
    setActiveSection('ride');
    intendedSectionRef.current = 'ride';
    await signOutFirebase().catch(() => {});
    window.history.replaceState(null, '', '/login');
    setAuthMode('login');
    setAuthRedirectNotice('You have been signed out. Sign in to access ride booking and your account.');
    showNotice('Signed out');
  }, [showNotice, stopWatcher]);

  const handleSelectSection = (section: AppSection) => {
    if (!firebaseUser) {
      intendedSectionRef.current = section;
      setAuthRedirectNotice(`Please sign in or register to access ${SECTION_LABELS[section]}.`);
      window.history.replaceState(null, '', '/login');
      setAuthMode('login');
      return;
    }

    setIsDrawerOpen(false);
    if (section !== activeSection) {
      setPreviousSection(activeSection);
    }

    if (section === 'driver') {
      // Switching to Driver Role: hide all customer-only screens
      setShowCustomerSignUp(false);
      setAccountTabOpen(null);
      setShowBookingOptions(false);
      setUserRole('driver');
      setActiveSection('driver');
      window.history.pushState(null, '', '/driver');
      return;
    }

    if (section !== 'admin') {
      // Switching to Customer Role: hide all driver-only sub-views
      setDriverHubOpen(null);
      setDriverPaymentOpen(null);
      setDriverSubView('home');
      setUserRole('customer');
    }

    setShowCustomerSignUp(false);
    setAccountTabOpen(null);
    setActiveSection(section);
    window.history.pushState(null, '', getRoutePathForSection(section));
    if (section === 'ride' && (vehicleId === 'freight' || vehicleId === 'intercity')) {
      setVehicleId('mini');
    }
    if (section === 'freight') setVehicleId('freight');
    if (section === 'intercity') setVehicleId('intercity');
  };

  const handleBackFromDriver = () => {
    const target: AppSection =
      previousSection === 'driver' || previousSection === 'admin' ? 'ride' : previousSection;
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
    if (!firebaseUser) {
      intendedSectionRef.current = activeSection;
      setAuthRedirectNotice('Please sign in or register before booking a ride.');
      window.history.replaceState(null, '', '/login');
      setAuthMode('login');
      return;
    }
    let resolvedPickup = pickup;
    if (!hasValidLocation(resolvedPickup)) {
      if (userLocationInfo) {
        resolvedPickup = {
          id: `gps_auto_${Date.now()}`,
          name: userLocationInfo.city
            ? `My Location (${userLocationInfo.city})`
            : 'My Live GPS Location',
          area: `${userLocationInfo.lat.toFixed(5)}° N, ${userLocationInfo.lng.toFixed(5)}° E`,
          lat: userLocationInfo.lat,
          lng: userLocationInfo.lng,
        };
        setPickup(resolvedPickup);
      } else {
        showNotice('Please enter a pickup location or enable live device GPS.');
        return;
      }
    }

    if (activeSection !== 'intercity' && !hasValidLocation(drop)) {
      showNotice('Please enter a drop-off destination.');
      return;
    }

    if (
      activeSection !== 'intercity' &&
      Math.abs(resolvedPickup.lat - drop.lat) < 0.0002 &&
      Math.abs(resolvedPickup.lng - drop.lng) < 0.0002
    ) {
      showNotice('Please choose two different locations for pickup and drop-off.');
      return;
    }

    clearOfferTimers();
    setDriverOffers([]);
    setBookingStage('bidding');
    customerMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

    // Publish this real customer booking into Driver Mode requests with exact coordinates
    const realReq: DriverRequestItem = {
      id: `live_req_${Date.now()}`,
      riderName: customerProfile.fullName.trim() || 'Passenger',
      riderRating: customerProfile.rating ?? 5.0,
      riderTrips: customerProfile.tripsCount ?? 0,
      vehicleId: effectiveVehicleId,
      pickupName: resolvedPickup.name,
      dropName: effectiveDrop.name,
      pickupLat: resolvedPickup.lat,
      pickupLng: resolvedPickup.lng,
      dropLat: effectiveDrop.lat,
      dropLng: effectiveDrop.lng,
      distanceKm,
      pickupAwayKm: userLocation
        ? Math.round(
            haversineDistanceKm(userLocation, { lat: pickup.lat, lng: pickup.lng }) * 10
          ) / 10
        : 0.5,
      offeredFare,
      recommendedFare,
      paymentMethod,
      note: rideNote.trim() || undefined,
      cargoLabel:
        effectiveVehicleId === 'freight'
          ? `${cargoType} · ${cargoWeightKg} kg · ${helpersCount} helper`
          : undefined,
      status: 'open',
      createdAt: Date.now(),
    };
    setDriverRequests((prev) => [realReq, ...prev]);
    showNotice(`Live request sent (${formatINR(offeredFare)}) — waiting for online drivers`);
  };

  const handleBoostOffer = (delta: number) => {
    const nextFare = offeredFare + delta;
    setOfferedFare(nextFare);
    setDriverRequests((prev) => {
      const idx = prev.findIndex((r) => r.status === 'open' && r.id.startsWith('live_req_'));
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], offeredFare: nextFare };
      return next;
    });
    showNotice(`Offer raised to ${formatINR(nextFare)}`);
  };

  const handleCounterDriverOffer = (offerId: string, counterFare: number) => {
    setDriverOffers((prev) =>
      prev.map((o) =>
        o.id === offerId ? { ...o, status: 'countered', userCounterFare: counterFare } : o
      )
    );

    showNotice(`Counter-offer of ${formatINR(counterFare)} sent to driver.`);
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

  const focusDriverTripOnMap = useCallback(
    (req: DriverRequestItem, phase: 'to_pickup' | 'to_drop') => {
      const hasPickupCoords = req.pickupLat != null && req.pickupLng != null;
      const hasDropCoords = req.dropLat != null && req.dropLng != null;

      if (phase === 'to_pickup' && hasPickupCoords) {
        const dest = { lat: req.pickupLat!, lng: req.pickupLng! };
        // Use driver's live GPS if reasonably close (< 150 km), otherwise show approach route
        const driverClose =
          userLocation && haversineDistanceKm(userLocation, dest) < 150;
        const origin = driverClose
          ? userLocation
          : { lat: dest.lat - 0.012, lng: dest.lng - 0.014 };
        setFollowDevice(false);
        setPickup({
          id: `drv_origin_${req.id}`,
          name: driverClose ? 'Your Location' : 'Driver Approach',
          area: 'En route to pickup',
          lat: origin.lat,
          lng: origin.lng,
        });
        setDrop({
          id: `drv_pickup_${req.id}`,
          name: req.pickupName,
          area: `Passenger: ${req.riderName}`,
          lat: dest.lat,
          lng: dest.lng,
        });
        setFocusCamera({
          center: dest,
          zoom: 14,
          key: `drv_to_pickup_${req.id}_${Date.now()}`,
        });
        showNotice(`Auto Google Map → Passenger pickup: ${req.pickupName}`);
      } else if (phase === 'to_drop' && hasDropCoords) {
        const origin = hasPickupCoords
          ? { lat: req.pickupLat!, lng: req.pickupLng! }
          : { lat: pickup.lat, lng: pickup.lng };
        const dest = { lat: req.dropLat!, lng: req.dropLng! };
        setFollowDevice(false);
        setPickup({
          id: `drv_p_start_${req.id}`,
          name: req.pickupName,
          area: 'Trip started',
          lat: origin.lat,
          lng: origin.lng,
        });
        setDrop({
          id: `drv_drop_${req.id}`,
          name: req.dropName,
          area: `Drop-off for ${req.riderName}`,
          lat: dest.lat,
          lng: dest.lng,
        });
        setFocusCamera({
          center: dest,
          zoom: 13,
          key: `drv_to_drop_${req.id}_${Date.now()}`,
        });
        showNotice(`Auto Google Map → Drop-off: ${req.dropName}`);
      }
    },
    [userLocation, pickup.lat, pickup.lng, showNotice]
  );

  const handleDriverClaimFare = (reqId: string, fare: number) => {
    if (!firebaseUser) {
      intendedSectionRef.current = 'driver';
      setAuthRedirectNotice('Please sign in or register to accept ride requests.');
      window.history.replaceState(null, '', '/login');
      setAuthMode('login');
      return;
    }
    const req = driverRequests.find((r) => r.id === reqId);
    if (
      req &&
      req.status === 'open' &&
      req.vehicleId !== 'intercity' &&
      req.pickupAwayKm > 3
    ) {
      showNotice(`Ye City Ride ${req.pickupAwayKm} km door hai — radar ki had 3 km hai.`);
      return;
    }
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
            ? {
                ...r,
                status: 'accepted',
                tripPhase: 'to_pickup',
                myBidFare: fare,
                commissionDeducted: result.fee,
              }
            : r
        )
      );
      if (req) {
        setDriverSubView('home');
        focusDriverTripOnMap(req, 'to_pickup');
      } else {
        showNotice(`Passenger accepted your ${formatINR(fare)} offer!`);
      }
    }, 1200);
  };

  const handleAdvanceDriverTripPhase = (
    reqId: string,
    phase: 'to_pickup' | 'arrived_pickup' | 'to_drop'
  ) => {
    const targetReq = driverRequests.find((r) => r.id === reqId);
    setDriverRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, tripPhase: phase } : r))
    );
    if (phase === 'arrived_pickup') {
      showNotice('Pickup par pohanch gaye! Sawari baithne par swipe karein.');
    } else if (phase === 'to_drop' && targetReq) {
      focusDriverTripOnMap(targetReq, 'to_drop');
    }
  };

  const handleDriverDecline = (reqId: string) => {
    setDriverRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, status: 'declined' } : r))
    );
  };

  const handleCompleteDriverTrip = (reqId: string) => {
    const trip = driverRequests.find((r) => r.id === reqId);
    if (!trip) return;

    const nowTs = Date.now();
    const grossFare = trip.myBidFare ?? trip.offeredFare;
    const autoOn = adminSettings.autoDeductCommission !== false;
    const commissionPct = Math.max(0, Math.min(50, adminSettings.commissionPct));
    const praPct = Math.max(0, Math.min(30, adminSettings.praTaxPct));
    const whtPct = Math.max(0, Math.min(20, adminSettings.whtTaxPct));
    const fedPct = Math.max(0, Math.min(20, adminSettings.fedTaxPct));

    // 1. Company Commission Khata (completely separate from tax!)
    const alreadyDeductedFee = trip.commissionDeducted ?? 0;
    const companyCommission =
      alreadyDeductedFee > 0
        ? alreadyDeductedFee
        : autoOn && commissionPct > 0
        ? Math.round((grossFare * commissionPct) / 100)
        : 0;
    const extraCompanyCut = Math.max(0, companyCommission - alreadyDeductedFee);

    // 2. Government Tax Khata (completely separate ledger from Company!)
    const praTaxAmount = Math.round((grossFare * praPct) / 100);
    const whtTaxAmount = Math.round((grossFare * whtPct) / 100);
    const fedTaxAmount = Math.round((grossFare * fedPct) / 100);
    const totalGovtTax = praTaxAmount + whtTaxAmount + fedTaxAmount;

    // 3. Driver Net Earning after both auto-cuts
    const driverNetEarning = Math.max(0, grossFare - companyCommission - totalGovtTax);

    const nextCompanyTotal = companyBalance + extraCompanyCut;
    const nextGovTaxTotal = govTaxBalance + totalGovtTax;
    const routeTitle = `${trip.pickupName} → ${trip.dropName}`;

    if (extraCompanyCut > 0) {
      setCompanyBalance(nextCompanyTotal);
      setCompanyLedger((prev) => [
        {
          id: `cl_comp_${nowTs}`,
          title: routeTitle,
          driverName: driverProfile.fullName || 'Driver',
          grossFare,
          commissionPct,
          commissionAmount: extraCompanyCut,
          source: 'city_ride',
          date: 'Today',
          timestamp: nowTs,
        },
        ...prev,
      ]);
      if (auth.currentUser) {
        recordCloudCommissionEntry({
          driverName: driverProfile.fullName || 'Driver',
          title: routeTitle,
          grossFare,
          commissionPct,
          commissionAmount: extraCompanyCut,
          source: 'city_ride',
        }).catch(() => {});
      }
    }

    if (totalGovtTax > 0) {
      setGovTaxBalance(nextGovTaxTotal);
      setGovTaxLedger((prev) => [
        {
          id: `gt_${nowTs}`,
          title: routeTitle,
          driverName: driverProfile.fullName || 'Driver',
          grossFare,
          praTaxPct: praPct,
          praTaxAmount,
          whtTaxPct: whtPct,
          whtTaxAmount,
          fedTaxPct: fedPct,
          fedTaxAmount,
          totalTaxAmount: totalGovtTax,
          source: 'city_ride',
          date: 'Today',
          timestamp: nowTs,
        },
        ...prev,
      ]);
    }

    setDriverEarnings((e) => e + driverNetEarning);
    setDriverTrips((t) => t + 1);
    // Add net earning to wallet (and deduct separate tax if fee was already taken earlier)
    setWalletBalance((w) => Math.max(0, w + driverNetEarning));

    const newTxns: WalletTransaction[] = [
      {
        id: `tx_drv_${nowTs}`,
        title: `Driver Net Earning · ${routeTitle}`,
        date: 'Today',
        amount: driverNetEarning,
        type: 'driver_earning',
      },
    ];
    if (totalGovtTax > 0) {
      newTxns.push({
        id: `tx_tax_${nowTs}`,
        title: `Govt Tax Khata (PRA/WHT) · ${routeTitle}`,
        date: 'Today',
        amount: -totalGovtTax,
        type: 'ride',
      });
    }
    setTransactions((txs) => [...newTxns, ...txs]);

    setDriverRequests((prev) => prev.filter((r) => r.id !== reqId));

    // Immediately show Payment & Auto-Cut Settlement Screen!
    setSettlementReceipt({
      rideId: trip.id,
      riderName: trip.riderName,
      pickupName: trip.pickupName,
      dropName: trip.dropName,
      distanceKm: trip.distanceKm,
      paymentMethod: trip.paymentMethod,
      grossFare,
      companyCommissionPct: commissionPct,
      companyCommission,
      praTaxPct: praPct,
      praTaxAmount,
      whtTaxPct: whtPct,
      whtTaxAmount,
      fedTaxPct: fedPct,
      fedTaxAmount,
      totalGovtTax,
      driverNetEarning,
      companyKhataTotal: nextCompanyTotal,
      govTaxKhataTotal: nextGovTaxTotal,
      completedAt: nowTs,
    });

    if (auth.currentUser) {
      recordCloudRide({
        id: `drv_${nowTs}`,
        vehicleId: trip.vehicleId,
        cityId,
        pickupName: trip.pickupName,
        dropName: trip.dropName,
        pickupId: 'drv',
        dropId: 'drv',
        distanceKm: trip.distanceKm,
        agreedFare: grossFare,
        offeredFare: trip.offeredFare,
        paymentMethod: trip.paymentMethod,
        driverName: driverProfile.fullName || 'Driver',
        driverAvatar: '',
        vehicleModel: driverProfile.vehicleModel,
        completedAt: nowTs,
        status: 'completed',
      }).catch(() => {});
    }

    showNotice(
      `Ride complete! Company ${formatINR(companyCommission)} & Govt Tax ${formatINR(totalGovtTax)} alag khate mein cut gaye.`
    );
  };

  const handleRefreshDriverRequests = () => {
    setDriverRequests((prev) => prev.filter((r) => r.status !== 'declined'));
    showNotice('Live requests refreshed — waiting for real passenger bookings');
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
    showNotice(`Added ${formatINR(amount)} to Pakistan Ride Wallet`);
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
    if (!firebaseUser) return;
    if (userRole === 'driver') {
      setIsDriverOnline((v) => !v);
      return;
    }
    if (activeRide) {
      setActiveSection('ride');
      setBookingStage('active');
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
    <>
      {bannerNotice && (
        <div
          role="status"
          className="fixed top-20 left-1/2 z-[100] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {bannerNotice}
        </div>
      )}
      <ProtectedRoute
        authReady={authReady}
        isAuthenticated={Boolean(firebaseUser)}
      fallback={
        <AuthGateScreen
          mode={authMode}
          onChangeMode={handleChangeAuthMode}
          selectedRole={userRole}
          onSelectRole={(role) => {
            setUserRole(role);
            intendedSectionRef.current = role === 'driver' ? 'driver' : 'ride';
          }}
          redirectNotice={authRedirectNotice}
          onAuthenticated={handleAuthenticatedFromGate}
          onNotify={showNotice}
        />
      }
    >
      <div className="flex min-h-screen flex-col bg-[#F4F6F8] text-slate-900 transition-colors dark:bg-black dark:text-neutral-100 lg:h-screen lg:overflow-hidden">
        {activeSection === 'admin' ? (
          <div className="flex-1 overflow-y-auto">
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
              govTaxBalance={govTaxBalance}
              govTaxLedger={govTaxLedger}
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
          </div>
        ) : (
          <>
            <TopBar
              userRole={userRole}
              activeSection={activeSection}
              onSelectSection={handleSelectSection}
              onOpenDrawer={() => setIsDrawerOpen(true)}
              onPrimaryAction={handlePrimaryHeaderAction}
              onOpenTafseel={() => setShowTafseelModal(true)}
              hasActiveRide={userRole === 'customer' && Boolean(activeRide)}
              isDriverOnline={isDriverOnline}
            />

            {userRole === 'driver' ? (
              <DriverSideDrawer
                open={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                activeView={driverSubView}
                activeHub={driverHubOpen}
                activePayment={driverPaymentOpen}
                onSelectView={(view) => {
                  setDriverHubOpen(null);
                  setDriverPaymentOpen(null);
                  setDriverSubView(view);
                }}
                onOpenHub={(tab) => {
                  setDriverPaymentOpen(null);
                  setDriverHubOpen(tab);
                }}
                onOpenPayment={(method) => {
                  setDriverHubOpen(null);
                  setDriverPaymentOpen(method);
                }}
                onOpenFreight={() => {
                  setDriverHubOpen(null);
                  setDriverPaymentOpen(null);
                  setDriverSubView('home');
                  handleSelectSection('freight');
                }}
                onSwitchToPassenger={() => {
                  setDriverHubOpen(null);
                  setDriverPaymentOpen(null);
                  setDriverSubView('home');
                  handleBackFromDriver();
                }}
                onOpenTafseel={() => setShowTafseelModal(true)}
                isOnline={isDriverOnline}
                onToggleOnline={() => setIsDriverOnline((v) => !v)}
                driverProfile={driverProfile}
                paymentAccounts={{
                  ...DEFAULT_DRIVER_PAYMENT_ACCOUNTS,
                  ...(driverProfile.paymentAccounts ?? {}),
                }}
                selectedCitiesCount={
                  driverProfile.intercityCities?.length
                    ? Math.min(5, driverProfile.intercityCities.length)
                    : 5
                }
                walletBalance={walletBalance}
                onRefreshRequests={handleRefreshDriverRequests}
                liveTracking={liveTracking}
                onStartLiveGps={handleStartLiveGps}
                onStopLiveGps={handleStopLiveGps}
                themeMode={driverThemeMode}
                resolvedDark={isDriverDarkActive}
                onChangeThemeMode={setDriverThemeMode}
                currentCityLabel={selectedAreaLabel || driverProfile.city || city.name}
                onOpenCityMenu={() => {
                  setCityMenuMode('city');
                  setShowCityMenu(true);
                }}
                authEmail={firebaseUser?.email}
                onSignOut={handleSignOut}
                onNotify={showNotice}
              />
            ) : (
              <CustomerSideDrawer
                open={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                activeSection={activeSection}
                onSelectSection={(sec) => {
                  setShowCustomerSignUp(false);
                  handleSelectSection(sec);
                }}
                onOpenWallet={() => {
                  setShowCustomerSignUp(false);
                  setHistoryTab('wallet');
                  handleSelectSection('history');
                }}
                onOpenCustomerSignUp={() => {
                  if (activeSection === 'history') {
                    handleSelectSection('ride');
                  }
                  setShowCustomerSignUp(true);
                }}
                onSwitchToDriverMode={() => {
                  setShowCustomerSignUp(false);
                  setDriverSubView('home');
                  setDriverHubOpen(null);
                  setDriverPaymentOpen(null);
                  handleSelectSection('driver');
                }}
                onOpenTafseel={() => setShowTafseelModal(true)}
                customerProfile={customerProfile}
                walletBalance={walletBalance}
                rideTier={rideTier}
                onChangeRideTier={(tier) => {
                  setRideTier(tier);
                  if (activeSection === 'ride') {
                    setVehicleId(tier === 'economy' ? 'mini' : 'sedan');
                  }
                }}
                paymentMethod={paymentMethod}
                onChangePaymentMethod={(method) => setPaymentMethod(method)}
                locationLabel={
                  hasValidLocation(pickup)
                    ? pickup.name
                    : userLocationInfo
                    ? formatDevicePlaceLabel(userLocationInfo)
                    : 'Live GPS'
                }
                currentCityLabel={selectedAreaLabel || city.name}
                onOpenCityMenu={() => {
                  setCityMenuMode('city');
                  setShowCityMenu(true);
                }}
                onOpenAccountTab={(tab) => {
                  setShowCustomerSignUp(false);
                  setAccountTabOpen(tab);
                }}
                userCoords={
                  userLocation ??
                  (hasValidLocation(pickup)
                    ? { lat: pickup.lat, lng: pickup.lng }
                    : { lat: 30.3753, lng: 69.3451 })
                }
                authEmail={firebaseUser?.email}
                onSignOut={handleSignOut}
                onNotify={showNotice}
              />
            )}

        {showOnboarding && showOnboarding === userRole && (
          <OnboardingFlow
            mode={showOnboarding}
            initialLanguage={appLanguage}
            onCancel={() => setShowOnboarding(null)}
            onNotify={showNotice}
            onComplete={(res) => {
              setAppLanguage(res.language);
              if (showOnboarding === 'customer') {
                setCustomerProfile((prev) => ({
                  ...prev,
                  fullName: `${res.firstName} ${res.lastName}`.trim() || prev.fullName,
                  phone: res.phone || prev.phone,
                  email: res.email || prev.email,
                  photoDataUrl: res.photoDataUrl || prev.photoDataUrl,
                }));
              } else {
                setDriverProfile((prev) => ({
                  ...prev,
                  phone: res.phone || prev.phone,
                }));
              }
              setShowOnboarding(null);
              showNotice('Welcome to Arifwala PK!');
            }}
          />
        )}

        {userRole === 'driver' && settlementReceipt && (
          <DriverSettlementModal
            receipt={settlementReceipt}
            paymentAccounts={{
              ...DEFAULT_DRIVER_PAYMENT_ACCOUNTS,
              ...(driverProfile.paymentAccounts ?? {}),
            }}
            onConfirmPaid={() => {
              setSettlementReceipt(null);
              showNotice('Payment confirmed — ready for next ride!');
            }}
          />
        )}

        <PakistanCitiesModal
          open={showCityMenu}
          onClose={() => setShowCityMenu(false)}
          title={
            cityMenuMode === 'drop'
              ? 'Select Destination (Punjab Cities, Gaon & Stops)'
              : 'Punjab Cities, Gaon & Stops'
          }
          currentCityLabel={selectedAreaLabel || (userRole === 'driver' ? driverProfile.city : city.name) || city.name}
          isDriverMode={userRole === 'driver'}
          onViewAllPakistan={() => {
            setActivePresetId('pakistan');
            setSelectedAreaLabel('Suba Punjab');
            setFollowDevice(false);
            setFocusCamera({
              center: { lat: 31.1704, lng: 72.7097 },
              zoom: 7,
              key: `all_punjab_${Date.now()}`,
            });
            showNotice('Suba Punjab Map View (Drivers & Passengers)');
          }}
          onSelectEntry={(entry: PakistanLocationEntry) => {
            const locObj: CityLocation = {
              id: `pk_${entry.id}`,
              name: entry.name,
              area: `${entry.province}${entry.note ? ` · ${entry.note}` : ''}`,
              lat: entry.lat,
              lng: entry.lng,
            };
            if (cityMenuMode === 'drop') {
              setCustomIntercityDrop(locObj);
              setActivePresetId('pakistan');
              setFocusCamera({
                center: { lat: entry.lat, lng: entry.lng },
                zoom: 12,
                key: `pk_drop_${entry.id}_${Date.now()}`,
              });
              showNotice(`Destination set: ${entry.name}`);
              return;
            }
            setSelectedAreaLabel(entry.name);
            setFollowDevice(false);
            if (entry.presetId) {
              setActivePresetId(entry.presetId);
            } else {
              setActivePresetId('pakistan');
            }
            if (entry.cityId && CITIES[entry.cityId]) {
              const nextCity = CITIES[entry.cityId];
              setCityId(entry.cityId);
              setPickup(nextCity.locations[0]);
              setDrop(nextCity.locations[Math.min(1, nextCity.locations.length - 1)]);
              setIntercityDestId(nextCity.intercityDestinations[0].id);
            } else {
              setPickup(locObj);
              const matchedCity = findNearestCity({ lat: entry.lat, lng: entry.lng }, CITIES);
              setCityId(matchedCity.cityId);
            }
            if (userRole === 'driver') {
              setDriverProfile((prev) => ({ ...prev, city: entry.name }));
            }
            setFocusCamera({
              center: { lat: entry.lat, lng: entry.lng },
              zoom: 12,
              key: `pk_entry_${entry.id}_${Date.now()}`,
            });
            showNotice(`Location set: ${entry.name}, ${entry.province}`);
          }}
          onSelectExactPlace={(place: CityLocation) => {
            if (cityMenuMode === 'drop') {
              setCustomIntercityDrop(place);
              setActivePresetId('pakistan');
              setFocusCamera({
                center: { lat: place.lat, lng: place.lng },
                zoom: 15,
                key: `pk_exact_drop_${Date.now()}`,
              });
              showNotice(`Destination set: ${place.name}`);
              return;
            }
            setSelectedAreaLabel(place.name);
            setFollowDevice(false);
            setPickup(place);
            const matchedCity = findNearestCity({ lat: place.lat, lng: place.lng }, CITIES);
            setCityId(matchedCity.cityId);
            if (userRole === 'driver') {
              setDriverProfile((prev) => ({ ...prev, city: place.name }));
            }
            setFocusCamera({
              center: { lat: place.lat, lng: place.lng },
              zoom: 15,
              key: `pk_exact_${Date.now()}`,
            });
            showNotice(`Selected: ${place.name}`);
          }}
        />

        <AppTafseelModal
          isOpen={showTafseelModal}
          onClose={() => setShowTafseelModal(false)}
          onStartRide={() => {
            setShowTafseelModal(false);
            handleSelectSection('ride');
          }}
          onSwitchDriver={() => {
            setShowTafseelModal(false);
            handleSelectSection('driver');
          }}
        />

        <main
          ref={customerMainRef}
          className={
            userRole === 'customer'
              ? 'flex flex-1 flex-col overflow-y-auto bg-[#F4F6F8] dark:bg-black lg:grid lg:grid-cols-[minmax(0,600px)_360px] lg:justify-center lg:gap-6 lg:overflow-hidden lg:px-6 lg:py-5'
              : 'flex flex-1 flex-col lg:grid lg:grid-cols-[1fr_380px] lg:overflow-hidden'
          }
        >
          <section
            aria-label="Interactive OpenStreetMap"
            className={
              userRole === 'customer'
                ? 'order-1 mx-4 mt-3 h-[220px] min-h-[220px] shrink-0 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm dark:border-neutral-700 lg:order-2 lg:mx-0 lg:mt-0 lg:h-[390px] lg:min-h-[390px] lg:w-full lg:self-start'
                : 'order-2 h-[34vh] min-h-[260px] w-full border-t border-slate-200 lg:order-1 lg:h-full lg:border-t-0 lg:border-r'
            }
          >
            <WorldLeafletMap
              compact={userRole === 'customer'}
              driverOffersCount={userRole === 'customer' ? driverOffers.length : 0}
              closestOfferEtaMin={userRole === 'customer' ? closestOfferEtaMin : null}
              presets={WORLD_PRESETS}
              activePresetId={activePresetId}
              onSelectPreset={handleSelectWorldPreset}
              pickup={pickup}
              drop={effectiveDrop}
              selectionTarget={selectionTarget}
              onSetSelectionTarget={setSelectionTarget}
              onMapClickLocation={handleMapClickLocation}
              selectedVehicle={effectiveVehicleId}
              activeRide={userRole === 'customer' ? activeRide : null}
              distanceKm={distanceKm}
              durationMin={durationMin}
              isBidding={userRole === 'customer' && bookingStage === 'bidding'}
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
              onLiveGpsFix={handleMapLiveGpsFix}
              onLiveGpsError={handleMapLiveGpsError}
            />
          </section>

          <section
            aria-label={userRole === 'driver' ? 'Driver workspace' : 'Booking controls'}
            className={
              userRole === 'customer'
                ? 'panel-scroll order-2 flex-1 bg-[#F4F6F8] px-4 pt-3 pb-6 transition-colors dark:bg-black lg:order-1 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
                : 'panel-scroll order-2 flex-1 overflow-y-auto bg-[#F4F6F8] p-4 transition-colors dark:bg-black lg:order-2 lg:h-full lg:p-5'
            }
          >
            <div className={userRole === 'customer' ? 'mx-auto w-full max-w-xl' : ''}>
            {!isOnline ? (
              <NoInternetScreen onRetry={() => window.location.reload()} />
            ) : userRole === 'driver' ? (
              <DriverModePanel
                isOnline={isDriverOnline}
                onToggleOnline={() => setIsDriverOnline((v) => !v)}
                requests={driverRequests}
                cityName={city.name}
                todayEarnings={driverEarnings}
                todayTrips={driverTrips}
                walletBalance={walletBalance}
                companyBalance={companyBalance}
                govTaxBalance={govTaxBalance}
                commissionPct={adminSettings.commissionPct}
                totalTaxPct={
                  Math.max(0, adminSettings.praTaxPct) +
                  Math.max(0, adminSettings.whtTaxPct) +
                  Math.max(0, adminSettings.fedTaxPct)
                }
                autoDeductCommission={adminSettings.autoDeductCommission !== false}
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
                onAdvanceTripPhase={handleAdvanceDriverTripPhase}
                onNavigateMapToStop={focusDriverTripOnMap}
                onCompleteDriverTrip={handleCompleteDriverTrip}
                onRefreshRequests={handleRefreshDriverRequests}
                onTopUpWallet={handleTopUpWallet}
                onWithdrawWallet={handleWithdrawWallet}
                onNotify={showNotice}
                activeView={driverSubView}
                onChangeView={setDriverSubView}
                hubOpen={driverHubOpen}
                onChangeHubOpen={setDriverHubOpen}
                paymentOpen={driverPaymentOpen}
                onChangePaymentOpen={setDriverPaymentOpen}
                onOpenDriverMenu={() => setIsDrawerOpen(true)}
                onOpenAllPakistanLocations={() => {
                  setCityMenuMode('city');
                  setShowCityMenu(true);
                }}
              />
            ) : accountTabOpen ? (
              <CustomerAccountScreens
                initialTab={accountTabOpen}
                profile={customerProfile}
                savedPlaces={savedPlaces}
                language={appLanguage}
                darkMode={customerDarkMode}
                notifPrefs={notifPrefs}
                onUpdateProfile={setCustomerProfile}
                onChangeLanguage={setAppLanguage}
                onToggleDarkMode={() => setCustomerDarkMode((v) => !v)}
                onUpdateNotifPrefs={setNotifPrefs}
                onAddSavedPlace={(label, name, area) => {
                  const newPlace: SavedPlace = {
                    id: `sp_${Date.now()}`,
                    label,
                    locationId: `loc_${Date.now()}`,
                    cityId,
                    locationName: name,
                    area,
                    lat: hasValidLocation(pickup) ? pickup.lat : (userLocation?.lat ?? 30.3753),
                    lng: hasValidLocation(pickup) ? pickup.lng : (userLocation?.lng ?? 69.3451),
                  };
                  setSavedPlaces((prev) => [newPlace, ...prev]);
                }}
                onDeleteSavedPlace={(id) =>
                  setSavedPlaces((prev) => prev.filter((p) => p.id !== id))
                }
                onDeleteAccount={() => {
                  setCustomerProfile(DEFAULT_CUSTOMER_PROFILE);
                  setSavedPlaces([]);
                  setRideHistory([]);
                  setAccountTabOpen(null);
                  handleSignOut();
                }}
                onLogOut={handleSignOut}
                onBack={() => setAccountTabOpen(null)}
                onNotify={showNotice}
                onOpenTafseel={() => setShowTafseelModal(true)}
              />
            ) : showCustomerSignUp ? (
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
                  <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center dark:border-neutral-800 dark:bg-neutral-900">
                    <div className="relative flex h-20 w-20 items-center justify-center">
                      <span className="absolute inset-0 animate-ping rounded-full bg-[#A7F432]/30" />
                      <span className="absolute inset-2.5 animate-pulse rounded-full bg-[#A7F432]/40" />
                      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-[#A7F432]">
                        <Loader2 className="h-5 w-5 animate-spin" />
                      </span>
                    </div>
                    <p className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
                      Looking for drivers ({formatINR(offeredFare)})
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
                      Jab koi real online driver bid karega to uski offer yahan show hogi.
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
                <div className="px-0.5 pt-1">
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
                      ? 'Suzuki pickups and mini trucks across Pakistan with load bidding and optional helpers.'
                      : activeSection === 'intercity'
                      ? 'Travel between any cities in Pakistan — offer your motorway fare directly to verified drivers.'
                      : 'Serving all of Pakistan — from Karachi & Gwadar to Lahore, Islamabad, Peshawar, Quetta & Gilgit.'}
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
                        label="Pickup location"
                        value={pickup}
                        placeholder="Search pickup or tap Use Live GPS…"
                        quickLocations={city.locations}
                        onFocusField={() => setSelectionTarget('pickup')}
                        onSelect={(loc) => {
                          setPickup(loc);
                          setSelectionTarget('drop');
                        }}
                        onClear={() => setPickup(EMPTY_LOCATION)}
                        rightAction={
                          <button
                            type="button"
                            onClick={() => {
                              if (userLocationInfo) {
                                handleSyncPickupToDevice();
                              } else {
                                handleStartLiveGps();
                                showNotice('Detecting device live GPS location…');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white cursor-pointer"
                          >
                            <LocateFixed className="h-3 w-3" />
                            <span>Use Live GPS</span>
                          </button>
                        }
                      />

                      {activeSection !== 'intercity' ? (
                        <PlaceSearchInput
                          id="drop-search"
                          label="Drop-off destination"
                          value={drop}
                          placeholder="Search drop-off destination or tap map…"
                          quickLocations={city.locations}
                          onFocusField={() => setSelectionTarget('drop')}
                          onSelect={(loc) => setDrop(loc)}
                          onClear={() => setDrop(EMPTY_LOCATION)}
                        />
                      ) : (
                        <div className="space-y-2">
                          <PlaceSearchInput
                            id="intercity-dest-search"
                            label="Destination city (any city or town in Pakistan)"
                            value={effectiveDrop}
                            placeholder="e.g. Karachi, Lahore, Islamabad, Quetta, Skardu…"
                            quickLocations={city.intercityDestinations.map((d) => ({
                              id: d.id,
                              name: d.name,
                              area: `${d.state} · ${d.distanceKm} km`,
                              lat: d.lat,
                              lng: d.lng,
                            }))}
                            onFocusField={() => setSelectionTarget('drop')}
                            onSelect={(loc) => {
                              setCustomIntercityDrop(loc);
                              setActivePresetId('pakistan');
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCityMenuMode('drop');
                              setShowCityMenu(true);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-[#01411C] hover:text-[#01411C] cursor-pointer"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#01411C]" />
                            <span>Browse all Pakistan cities, gaon &amp; areas</span>
                          </button>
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
                      {activeSection === 'intercity'
                        ? `${distanceKm} km · ${selectedIntercity.durationHrs}`
                        : hasValidLocation(pickup) && hasValidLocation(effectiveDrop)
                        ? `${distanceKm} km · ${durationMin} min`
                        : 'Select pickup & drop-off'}
                    </span>
                    <span className="text-slate-600 font-semibold">Offer Any Fare</span>
                  </div>
                </div>

                {activeSection === 'ride' && (
                  <div className="grid grid-cols-2 gap-2">
                    {cityVehicles.map((v) => {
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
                            <span className="text-[11px] font-semibold text-slate-500">
                              {v.seats}
                            </span>
                          </div>
                          <div className="mt-2.5 font-display text-sm font-bold text-slate-900">
                            {v.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.etaBaseMin} min away
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-slate-900">
                      Offer your fare
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Apna Kiraya Khud Tay Karein
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOfferedFare((f) => Math.max(50, f - fareStep))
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
                        min={50}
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
                </div>

                {/* Quiet collapsible options bar */}
                <button
                  type="button"
                  onClick={() => setShowBookingOptions((v) => !v)}
                  aria-expanded={showBookingOptions}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-slate-900 cursor-pointer"
                >
                  <span className="min-w-0 truncate text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod)?.label ?? 'Cash'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="capitalize">{rideTier}</span>
                    {activeSection === 'intercity' && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{isRoundTrip ? 'Round trip' : 'One-way'}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{passengers} pass.</span>
                      </>
                    )}
                    {activeSection === 'freight' && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{cargoWeightKg} kg</span>
                        <span aria-hidden="true"> · </span>
                        <span>{helpersCount} helper{helpersCount === 1 ? '' : 's'}</span>
                      </>
                    )}
                    {autoAccept && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Auto-accept</span>
                      </>
                    )}
                    {rideNote.trim() && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Note added</span>
                      </>
                    )}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-slate-900 whitespace-nowrap">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {showBookingOptions ? 'Hide' : 'Settings'}
                  </span>
                </button>

                {showBookingOptions && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    {activeSection === 'intercity' && (
                      <div className="space-y-3 border-b border-slate-100 pb-3">
                        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                          <button
                            type="button"
                            onClick={() => setIsRoundTrip(false)}
                            className={`min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                              !isRoundTrip ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                            }`}
                          >
                            One-way
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsRoundTrip(true)}
                            className={`min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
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
                      <div className="space-y-3 border-b border-slate-100 pb-3">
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
                        <div className="flex items-center justify-between">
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

                    <input
                      type="text"
                      value={rideNote}
                      onChange={(e) => setRideNote(e.target.value)}
                      placeholder="Optional note for driver (e.g., Gate 2, extra bag)"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                    />
                  </div>
                )}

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
            </div>
          </section>
        </main>
      </>
    )}
        <OfflineIndicator />
      </div>
      </ProtectedRoute>
    </>
  );
}
