import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import {
  ArrowLeft,
  Bike,
  Car,
  Loader2,
  Navigation,
} from 'lucide-react';
import {
  CITIES,
  INITIAL_SAVED_PLACES,
  VEHICLE_OPTIONS,
  WORLD_PRESETS,
} from './data/mockData';
import {
  ActiveRide,
  ActiveTripStep,
  AdminSettings,
  AppSection,
  BookingStage,
  CampaignItem,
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
  FareRuleItem,
  GovTaxLedgerEntry,
  GpsTrailPoint,
  LocationStatus,
  PaymentMethod,
  PaymentMethodItem,
  RideTypeItem,
  SavedPlace,
  UserRole,
  VehicleId,
  VehicleOption,
  WalletTransaction,
  WorldRegionPreset,
} from './types/ride';
import {
  calculateDurationMin,
  calculateRecommendedFare,
  calculateRouteDistanceKm,
  formatINR,
  generateOtp,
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
import { CustomerHomeBooking } from './components/CustomerHomeBooking';
import { DriverOfferCard } from './components/DriverOfferCard';
import { ActiveRidePanel } from './components/ActiveRidePanel';
import { DriverModePanel } from './components/DriverModePanel';
import { DriverRadarStage } from './components/DriverCityRadarPanel';
import { DriverBottomNav } from './components/DriverBottomNav';
import { RidesAndWalletPanel } from './components/RidesAndWalletPanel';
import { CustomerSignUpPanel } from './components/CustomerSignUpPanel';
import { CustomerRideTier, CustomerSideDrawer } from './components/CustomerSideDrawer';
import { DriverPageView, DriverSideDrawer, DriverThemeMode } from './components/DriverSideDrawer';
import { DriverHubTab } from './components/DriverProfileHub';
import { DEFAULT_DRIVER_PAYMENT_ACCOUNTS } from './components/DriverPaymentsPanel';
import { DriverSettlementModal } from './components/DriverSettlementModal';
import { DriverSettingsModal } from './components/DriverSettingsModal';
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
import { CustomerGmailGate } from './components/CustomerGmailGate';
import { isValidGmail } from './utils/customerPolicy';
import {
  uploadCustomerCnicImageStub,
  uploadCustomerLivePhotoStub,
} from './lib/otpProvider';
import { auth, signOutFirebase, testConnection } from './lib/firebase';
import {
  createCloudBooking,
  fetchMyCustomerProfile,
  fetchMyDriverProfile,
  recordCloudCommissionEntry,
  recordCloudWalletTransaction,
  submitDriverRideOffer,
  subscribeCampaigns,
  subscribeFareRules,
  subscribeMyDriverActiveRides,
  subscribeMyPassengerRideHistory,
  subscribeMyUserRecord,
  subscribeMyWalletTransactions,
  subscribeOpenRidesForDrivers,
  subscribePaymentMethods,
  subscribeRideOffers,
  subscribeRideTypes,
  subscribeSettings,
  syncAdminVerificationSubmission,
  syncCustomerProfileToCloud,
  syncDriverProfileToCloud,
  syncUserToCloud,
  updateCloudBooking,
  updateRideOfferStatus,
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
    case 'auto':
      return <Navigation className={className} />;
    default:
      return <Car className={className} />;
  }
}

export default function App() {
  const initialPersisted = useMemo(() => loadPersisted(), []);

  // Firebase Auth readiness state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [customerProfileHydrated, setCustomerProfileHydrated] = useState(false);

  const syncedUserUidRef = useRef<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        syncedUserUidRef.current = null;
        setCustomerProfileHydrated(false);
      }
    });
    return () => unsub();
  }, []);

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
      })
      .finally(() => {
        if (!active) return;
        setCustomerProfileHydrated(true);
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
    ''
  );
  const [customIntercityDrop, setCustomIntercityDrop] = useState<CityLocation | null>(null);
  const [isRoundTrip, setIsRoundTrip] = useState(false);
  const [travelDate, setTravelDate] = useState('2026-12-23');

  // Freight options
  const [cargoType, setCargoType] = useState('Household shifting & boxes');
  const [cargoWeightKg, setCargoWeightKg] = useState(350);
  const [helpersCount, setHelpersCount] = useState(1);

  // Booking flow & real-time Firestore state
  const [bookingStage, setBookingStage] = useState<BookingStage>('draft');
  const [currentBookingId, setCurrentBookingId] = useState<string | null>(null);
  const [driverOffers, setDriverOffers] = useState<DriverOffer[]>([]);
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const offerTimersRef = useRef<number[]>([]);
  const customerMainRef = useRef<HTMLElement | null>(null);

  // Shared live Firestore collections (no demo/mock fallback arrays)
  const [cloudFareRules, setCloudFareRules] = useState<FareRuleItem[]>([]);
  const [cloudRideTypes, setCloudRideTypes] = useState<RideTypeItem[]>([]);
  const [cloudCampaigns, setCloudCampaigns] = useState<CampaignItem[]>([]);
  const [cloudPaymentMethods, setCloudPaymentMethods] = useState<PaymentMethodItem[]>([]);

  const closestOfferEtaMin = useMemo(() => {
    if (driverOffers.length === 0) return null;
    return Math.min(...driverOffers.map((o) => o.etaMin));
  }, [driverOffers]);

  // Live synced user data
  const [rideHistory, setRideHistory] = useState<CompletedRide[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(
    initialPersisted.savedPlaces ?? INITIAL_SAVED_PLACES
  );
  const [walletBalance, setWalletBalance] = useState<number>(
    initialPersisted.walletBalance ?? 0
  );
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);

  // Navigation & history sub-tab state
  const [historyTab, setHistoryTab] = useState<'rides' | 'places' | 'wallet'>('rides');
  const [showCustomerSignUp, setShowCustomerSignUp] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [cityMenuMode, setCityMenuMode] = useState<'city' | 'drop'>('city');
  const [selectedAreaLabel, setSelectedAreaLabel] = useState('');
  const [rideTier, setRideTier] = useState<CustomerRideTier>('economy');
  const [driverSubView, setDriverSubView] = useState<DriverPageView>('home');
  const [driverHubOpen, setDriverHubOpen] = useState<DriverHubTab | null>(null);
  const [driverPaymentOpen, setDriverPaymentOpen] = useState<DriverPaymentMethod | null>(null);
  const [showDriverSettingsModal, setShowDriverSettingsModal] = useState(false);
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

  // Driver mode state (real-time Firestore subscriptions)
  const [isDriverOnline, setIsDriverOnline] = useState(true);
  const [driverRadarRadiusKm, setDriverRadarRadiusKm] = useState<number>(3);
  const [openDriverRequests, setOpenDriverRequests] = useState<DriverRequestItem[]>([]);
  const [myDriverActiveRequests, setMyDriverActiveRequests] = useState<DriverRequestItem[]>([]);
  const [declinedRequestIds, setDeclinedRequestIds] = useState<string[]>([]);
  const [localDriverOverrides, setLocalDriverOverrides] = useState<
    Record<string, Partial<DriverRequestItem>>
  >({});

  const driverRequests = useMemo<DriverRequestItem[]>(() => {
    const activeIds = new Set(myDriverActiveRequests.map((r) => r.id));
    const combined = [
      ...myDriverActiveRequests,
      ...openDriverRequests.filter(
        (r) => !activeIds.has(r.id) && !declinedRequestIds.includes(r.id)
      ),
    ];
    return combined.map((req) => {
      const ov = localDriverOverrides[req.id];
      const computedAwayKm =
        userLocation && req.pickupLat != null && req.pickupLng != null
          ? Math.round(
              haversineDistanceKm(userLocation, { lat: req.pickupLat, lng: req.pickupLng }) * 10
            ) / 10
          : req.pickupAwayKm;
      return {
        ...req,
        ...ov,
        pickupAwayKm: computedAwayKm,
      };
    });
  }, [
    myDriverActiveRequests,
    openDriverRequests,
    declinedRequestIds,
    localDriverOverrides,
    userLocation,
  ]);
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
      { id: '', name: '', state: 'Punjab', lat: originRef.lat, lng: originRef.lng, distanceKm: 0, durationHrs: '0h 00m', baseFare: 0 }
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

  // Dynamic vehicle options & tariffs synced from Firestore Admin (settings, fareRules, rideTypes)
  const effectiveVehicleOptions = useMemo<VehicleOption[]>(() => {
    return VEHICLE_OPTIONS.map((baseOpt) => {
      const rt = cloudRideTypes.find((t) => t.id === baseOpt.id);
      const fr = cloudFareRules.find((r) => r.vehicleId === baseOpt.id);
      const ar = adminSettings.fareRates.find((r) => r.vehicleId === baseOpt.id);
      return {
        ...baseOpt,
        name: rt?.name || fr?.name || ar?.name || baseOpt.name,
        subtitle: rt?.subtitle || baseOpt.subtitle,
        seats: rt?.seats || baseOpt.seats,
        baseFare: rt?.baseFare ?? fr?.baseFare ?? ar?.baseFare ?? baseOpt.baseFare,
        perKmRate: rt?.perKmRate ?? fr?.perKmRate ?? ar?.perKmRate ?? baseOpt.perKmRate,
        minFare: rt?.minFare ?? fr?.minFare ?? ar?.minFare ?? baseOpt.minFare,
      };
    });
  }, [cloudRideTypes, cloudFareRules, adminSettings.fareRates]);

  const recommendedFare = useMemo(() => {
    if (activeSection === 'intercity' && !customIntercityDrop) {
      return isRoundTrip
        ? Math.round((selectedIntercity.baseFare * 1.78) / 10) * 10
        : selectedIntercity.baseFare;
    }
    const matchedOpt =
      effectiveVehicleOptions.find((v) => v.id === effectiveVehicleId) ?? effectiveVehicleOptions[0];
    if (matchedOpt) {
      let raw = matchedOpt.baseFare + distanceKm * matchedOpt.perKmRate;
      if (effectiveVehicleId === 'freight') {
        raw += Math.round((cargoWeightKg / 100) * 90);
        raw += helpersCount * 650;
      }
      if (effectiveVehicleId === 'intercity' && isRoundTrip) {
        raw *= 1.78;
      }
      const rounded = Math.round(raw / 10) * 10;
      return Math.max(matchedOpt.minFare, rounded);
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
    customIntercityDrop,
    selectedIntercity,
    isRoundTrip,
    effectiveVehicleOptions,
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

  // Real-time Firestore onSnapshot listeners once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;

    if (syncedUserUidRef.current !== firebaseUser.uid) {
      syncedUserUidRef.current = firebaseUser.uid;
      syncUserToCloud({
        role: userRole === 'driver' ? 'driver' : 'passenger',
        fullName: firebaseUser.displayName ?? undefined,
        email: firebaseUser.email ?? undefined,
        city: userRole === 'driver' ? driverProfile.city : city.name,
      }).catch(() => {});
    }

    const unsubs = [
      subscribeSettings((cfg) => {
        if (cfg && cfg.fareRates.length > 0) {
          setAdminSettings(cfg);
        }
      }),
      subscribeMyUserRecord(firebaseUser.uid, (u) => {
        if (u) {
          setWalletBalance(u.walletBalance);
        }
      }),
      subscribeFareRules(setCloudFareRules),
      subscribeRideTypes(setCloudRideTypes),
      subscribeCampaigns(setCloudCampaigns),
      subscribePaymentMethods(setCloudPaymentMethods),
      subscribeMyWalletTransactions(firebaseUser.uid, setTransactions),
      subscribeMyPassengerRideHistory(firebaseUser.uid, setRideHistory),
      subscribeOpenRidesForDrivers(setOpenDriverRequests),
      subscribeMyDriverActiveRides(firebaseUser.uid, setMyDriverActiveRequests),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser]);

  // Real-time incoming driver offers listener for active passenger booking
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified || !currentBookingId || bookingStage !== 'bidding') return;
    return subscribeRideOffers(currentBookingId, setDriverOffers);
  }, [authReady, firebaseUser, currentBookingId, bookingStage]);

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
      setIntercityDestId('');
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
            email: draft.email || customerProfile.email || auth.currentUser?.email || '',
            cnicNumber: draft.cnicNumber || customerProfile.cnicNumber,
            photoDataUrl: draft.photoDataUrl || customerProfile.photoDataUrl,
            cnicFrontDataUrl: draft.cnicFrontDataUrl || customerProfile.cnicFrontDataUrl,
            cnicBackDataUrl: draft.cnicBackDataUrl || customerProfile.cnicBackDataUrl,
            status:
              draft.cnicNumber &&
              draft.photoDataUrl &&
              draft.cnicFrontDataUrl &&
              draft.cnicBackDataUrl &&
              draft.email
                ? 'pending_approval'
                : customerProfile.status,
          };
          setCustomerProfile(nextCustomer);
          setCustomerProfileHydrated(true);
          setUserRole('customer');
          setActiveSection('ride');
          intendedSectionRef.current = 'ride';
          window.history.replaceState(null, '', '/ride');
          if (auth.currentUser && nextCustomer.status !== 'unregistered') {
            syncCustomerProfileToCloud(nextCustomer).catch(() => {});
            Promise.all([
              nextCustomer.photoDataUrl
                ? uploadCustomerLivePhotoStub(nextCustomer.photoDataUrl)
                : Promise.resolve({ uploaded: false, url: null, note: '' }),
              nextCustomer.cnicFrontDataUrl
                ? uploadCustomerCnicImageStub('front', nextCustomer.cnicFrontDataUrl)
                : Promise.resolve({ uploaded: false, url: null, note: '' }),
              nextCustomer.cnicBackDataUrl
                ? uploadCustomerCnicImageStub('back', nextCustomer.cnicBackDataUrl)
                : Promise.resolve({ uploaded: false, url: null, note: '' }),
            ])
              .then(([liveRes, frontRes, backRes]) => {
                if (!nextCustomer.cnicNumber) return;
                return syncAdminVerificationSubmission({
                  cnicNumber: nextCustomer.cnicNumber,
                  hasLivePhoto: Boolean(nextCustomer.photoDataUrl || liveRes.url),
                  hasCnicFront: Boolean(nextCustomer.cnicFrontDataUrl || frontRes.url),
                  hasCnicBack: Boolean(nextCustomer.cnicBackDataUrl || backRes.url),
                  cnicFrontImage: frontRes.url,
                  cnicBackImage: backRes.url,
                });
              })
              .catch(() => {});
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

      const rideDocId = currentBookingId ?? `ride_${Date.now()}`;
      const ride: ActiveRide = {
        id: rideDocId,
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
      if (currentBookingId) {
        updateRideOfferStatus(currentBookingId, offer.id, { status: 'accepted' }).catch(() => {});
        updateCloudBooking(currentBookingId, {
          driverId: offer.driver.id,
          driverName: offer.driver.name,
          agreedFare,
          status: 'accepted',
          tripPhase: 'en_route',
        }).catch(() => {});
      }
      showNotice(`${offer.driver.name} confirmed for ${formatINR(agreedFare)}`);
    },
    [
      activeSection,
      cargoType,
      cargoWeightKg,
      currentBookingId,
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

  const handleStartBidding = async () => {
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

    try {
      const bookingId = await createCloudBooking({
        riderName: customerProfile.fullName.trim() || firebaseUser.displayName || 'Passenger',
        pickupName: resolvedPickup.name,
        dropName: effectiveDrop.name,
        pickupLat: resolvedPickup.lat,
        pickupLng: resolvedPickup.lng,
        dropLat: effectiveDrop.lat,
        dropLng: effectiveDrop.lng,
        cityId,
        vehicleId: effectiveVehicleId,
        distanceKm,
        offeredFare,
        agreedFare: offeredFare,
        paymentMethod,
        status: 'bidding',
        note:
          effectiveVehicleId === 'freight'
            ? `${cargoType} · ${cargoWeightKg} kg · ${helpersCount} helper${rideNote.trim() ? ` · ${rideNote.trim()}` : ''}`
            : rideNote.trim() || undefined,
      });
      setCurrentBookingId(bookingId);
      showNotice(`Live request sent (${formatINR(offeredFare)}) — visible to drivers & Admin`);
    } catch {
      showNotice('Could not reach live Firestore — please retry');
    }
  };

  const handleBoostOffer = (delta: number) => {
    const nextFare = Math.max(50, offeredFare + delta);
    setOfferedFare(nextFare);
    if (currentBookingId) {
      updateCloudBooking(currentBookingId, { offeredFare: nextFare }).catch(() => {});
    }
    showNotice(`Offer raised to ${formatINR(nextFare)}`);
  };

  const handleCounterDriverOffer = (offerId: string, counterFare: number) => {
    setDriverOffers((prev) =>
      prev.map((o) =>
        o.id === offerId ? { ...o, status: 'countered', userCounterFare: counterFare } : o
      )
    );
    if (currentBookingId) {
      updateRideOfferStatus(currentBookingId, offerId, {
        status: 'countered',
        userCounterFare: counterFare,
      }).catch(() => {});
    }
    showNotice(`Counter-offer of ${formatINR(counterFare)} sent to driver.`);
  };

  const handleDeclineOffer = (offerId: string) => {
    setDriverOffers((prev) => prev.filter((o) => o.id !== offerId));
    if (currentBookingId) {
      updateRideOfferStatus(currentBookingId, offerId, { status: 'declined' }).catch(() => {});
    }
  };

  const handleCancelBidding = () => {
    clearOfferTimers();
    if (currentBookingId) {
      updateCloudBooking(currentBookingId, { status: 'cancelled' }).catch(() => {});
      setCurrentBookingId(null);
    }
    setDriverOffers([]);
    setBookingStage('draft');
  };

  const handleAdvanceStep = (nextStep: ActiveTripStep) => {
    const rideId = activeRide?.id;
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
    if (rideId) {
      const cloudStatus =
        nextStep === 'in_progress'
          ? 'in_progress'
          : nextStep === 'arrived'
          ? 'arrived'
          : nextStep === 'done'
          ? 'completed'
          : 'en_route';
      updateCloudBooking(rideId, { status: cloudStatus, tripPhase: nextStep }).catch(() => {});
    }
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
  };

  const handleCancelActiveRide = () => {
    if (!activeRide) return;
    updateCloudBooking(activeRide.id, { status: 'cancelled', tripPhase: 'cancelled' }).catch(() => {});
    setCurrentBookingId(null);
    setActiveRide(null);
    setBookingStage('draft');
    showNotice('Ride cancelled');
  };

  const handleCompleteWithRating = (rating: number) => {
    if (!activeRide) return;
    const rideId = activeRide.id;
    const agreed = activeRide.agreedFare;
    const payMethod = activeRide.paymentMethod;
    const routeLabel = `Ride · ${activeRide.pickup.name} to ${activeRide.drop.name}`;

    updateCloudBooking(rideId, { status: 'completed', tripPhase: 'done', rating }).catch(() => {});

    if (payMethod === 'wallet') {
      const nextWallet = Math.max(0, walletBalance - agreed);
      setWalletBalance(nextWallet);
      recordCloudWalletTransaction({
        title: routeLabel,
        amount: -agreed,
        type: 'ride',
      }).catch(() => {});
      syncUserToCloud({ role: 'passenger', walletBalance: nextWallet }).catch(() => {});
    }

    setCurrentBookingId(null);
    setActiveRide(null);
    setBookingStage('draft');
    setRideNote('');
    showNotice('Trip saved to live Firestore history');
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
    const nextWallet = Math.max(0, walletBalance - fee);
    setWalletBalance(nextWallet);
    setCompanyBalance((c) => c + fee);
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
      recordCloudWalletTransaction({
        title: `Company Commission (${pct}%) · ${title}`,
        amount: -fee,
        type: 'commission',
      }).catch(() => {});
      syncUserToCloud({ role: 'driver', walletBalance: nextWallet }).catch(() => {});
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

  const handleDriverClaimFare = async (reqId: string, fare: number) => {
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

    const driverDisplayName = driverProfile.fullName || firebaseUser.displayName || 'Driver';
    setLocalDriverOverrides((prev) => ({
      ...prev,
      [reqId]: {
        status: 'accepted',
        tripPhase: 'to_pickup',
        myBidFare: fare,
        commissionDeducted: result.fee,
      },
    }));

    try {
      await submitDriverRideOffer({
        rideId: reqId,
        driverName: driverDisplayName,
        vehicleModel: driverProfile.vehicleModel || 'Arifwala Ride',
        plateNumber: driverProfile.plateNumber || 'PK',
        claimedFare: fare,
        etaMin: Math.max(2, Math.round((req?.pickupAwayKm ?? 1.2) * 3)),
        distanceAwayKm: req?.pickupAwayKm ?? 1.2,
      });
      await updateCloudBooking(reqId, {
        driverId: firebaseUser.uid,
        driverName: driverDisplayName,
        agreedFare: fare,
        status: 'accepted',
        tripPhase: 'to_pickup',
      });
      setDriverSubView('home');
      showNotice(
        result.fee > 0
          ? `Ride accepted (${formatINR(fare)}) · ${formatINR(result.fee)} (${adminSettings.commissionPct}%) auto-cut`
          : `Ride accepted for ${formatINR(fare)}`
      );
    } catch {
      showNotice('Could not accept ride on Firestore — please retry');
    }
  };

  const handleAdvanceDriverTripPhase = (
    reqId: string,
    phase: 'to_pickup' | 'arrived_pickup' | 'to_drop'
  ) => {
    const targetReq = driverRequests.find((r) => r.id === reqId);
    setLocalDriverOverrides((prev) => ({
      ...prev,
      [reqId]: { ...prev[reqId], tripPhase: phase, ...(phase === 'to_pickup' ? { acceptedAt: (prev[reqId] as any)?.acceptedAt || Date.now() } : {}), ...(phase === 'to_drop' ? { startedAt: (prev[reqId] as any)?.startedAt || Date.now() } : {}) },
    }));
    const cloudStatus =
      phase === 'arrived_pickup' ? 'arrived' : phase === 'to_drop' ? 'in_progress' : 'accepted';
    updateCloudBooking(reqId, { status: cloudStatus, tripPhase: phase }).catch(() => {});
    if (phase === 'arrived_pickup') {
      showNotice('Pickup par pohanch gaye! Sawari baithne par swipe karein.');
    } else if (phase === 'to_drop' && targetReq) {
      showNotice(`Trip shuru! Drop-off: ${targetReq.dropName}`);
    }
  };

  const handleDriverDecline = (reqId: string) => {
    setDeclinedRequestIds((prev) => (prev.includes(reqId) ? prev : [...prev, reqId]));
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

    // 1. Company Commission Khata
    const alreadyDeductedFee = trip.commissionDeducted ?? 0;
    const companyCommission =
      alreadyDeductedFee > 0
        ? alreadyDeductedFee
        : autoOn && commissionPct > 0
        ? Math.round((grossFare * commissionPct) / 100)
        : 0;
    const extraCompanyCut = Math.max(0, companyCommission - alreadyDeductedFee);

    // 2. Government Tax Khata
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

    const nextWallet = Math.max(0, walletBalance + driverNetEarning);
    const nextTrips = driverTrips + 1;
    setDriverEarnings((e) => e + driverNetEarning);
    setDriverTrips(nextTrips);
    setWalletBalance(nextWallet);

    updateCloudBooking(reqId, { status: 'completed', tripPhase: 'done' }).catch(() => {});

    if (auth.currentUser) {
      recordCloudWalletTransaction({
        title: `Driver Net Earning · ${routeTitle}`,
        amount: driverNetEarning,
        type: 'driver_earning',
      }).catch(() => {});
      if (totalGovtTax > 0) {
        recordCloudWalletTransaction({
          title: `Govt Tax Khata (PRA/WHT) · ${routeTitle}`,
          amount: -totalGovtTax,
          type: 'ride',
        }).catch(() => {});
      }
      syncUserToCloud({
        role: 'driver',
        walletBalance: nextWallet,
        tripsCount: nextTrips,
      }).catch(() => {});
      syncDriverProfileToCloud(driverProfile, {
        isOnline: isDriverOnline,
        walletBalance: nextWallet,
        lat: userLocation?.lat,
        lng: userLocation?.lng,
        tripsCount: nextTrips,
      }).catch(() => {});
    }

    setLocalDriverOverrides((prev) => ({
      ...prev,
      [trip.id]: {
        ...prev[trip.id],
        completedAt: nowTs,
        commissionDeducted: companyCommission,
        taxDeducted: totalGovtTax,
        netDriverEarning: driverNetEarning,
      } as Partial<DriverRequestItem>,
    }));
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

    showNotice(
      `Ride complete! Company ${formatINR(companyCommission)} & Govt Tax ${formatINR(totalGovtTax)} alag khate mein cut gaye.`
    );
  };

  const handleRefreshDriverRequests = () => {
    setDeclinedRequestIds([]);
    showNotice('Live requests refreshed from Firestore');
  };

  const handleToggleDriverOnline = useCallback(() => {
    setIsDriverOnline((prev) => {
      const next = !prev;
      if (auth.currentUser) {
        syncDriverProfileToCloud(driverProfile, {
          isOnline: next,
          walletBalance,
          lat: userLocation?.lat,
          lng: userLocation?.lng,
        }).catch(() => {});
      }
      return next;
    });
  }, [driverProfile, walletBalance, userLocation]);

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
    const nextBal = walletBalance + amount;
    setWalletBalance(nextBal);
    if (auth.currentUser) {
      recordCloudWalletTransaction({
        title: 'Wallet Top-up',
        amount,
        type: 'topup',
      }).catch(() => {});
      syncUserToCloud({
        role: userRole === 'driver' ? 'driver' : 'passenger',
        walletBalance: nextBal,
      }).catch(() => {});
    }
    showNotice(`Added ${formatINR(amount)} to Pakistan Ride Wallet`);
  };

  const handleWithdrawWallet = (amount: number, methodLabel: string) => {
    const nextBal = Math.max(0, walletBalance - amount);
    setWalletBalance(nextBal);
    if (auth.currentUser) {
      recordCloudWalletTransaction({
        title: `Payout Request · ${methodLabel}`,
        amount: -amount,
        type: 'payout',
      }).catch(() => {});
      syncUserToCloud({
        role: userRole === 'driver' ? 'driver' : 'passenger',
        walletBalance: nextBal,
      }).catch(() => {});
    }
    showNotice(`Payout request of ${formatINR(amount)} logged for ${methodLabel}`);
  };

  const handlePrimaryHeaderAction = () => {
    if (!firebaseUser) return;
    if (userRole === 'driver') {
      handleToggleDriverOnline();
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

  const isCustomerHomeSheetView =
    userRole === 'customer' &&
    !accountTabOpen &&
    !showCustomerSignUp &&
    activeSection !== 'history' &&
    !(activeRide && bookingStage === 'active') &&
    bookingStage !== 'bidding';

  const needsCustomerGmailGate =
    Boolean(firebaseUser) &&
    customerProfileHydrated &&
    userRole === 'customer' &&
    activeSection !== 'admin' &&
    !isValidGmail(customerProfile.email) &&
    !isValidGmail(firebaseUser?.email || '');

  const handleSaveRequiredGmail = async (gmail: string) => {
    const nextProfile: CustomerProfile = {
      ...customerProfile,
      email: gmail,
    };
    setCustomerProfile(nextProfile);
    if (
      auth.currentUser &&
      nextProfile.status !== 'unregistered' &&
      nextProfile.status !== 'verified'
    ) {
      try {
        await syncCustomerProfileToCloud(nextProfile);
      } catch {
        // Keep local Gmail update if cloud rules restrict this record state
      }
    }
    showNotice('Gmail address saved.');
  };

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
            {((userRole === 'driver' && driverSubView !== 'home') || (userRole !== 'driver' && activeSection !== 'ride' && activeSection !== 'intercity' && activeSection !== 'freight' && activeSection !== 'driver')) && (<div className="sticky top-0 z-[90] bg-white/95 px-3 py-2 shadow-sm backdrop-blur"><button type="button" onClick={() => { if (userRole === 'driver') { setDriverSubView('home'); setDriverHubOpen(null); setDriverPaymentOpen(null); } else { setAccountTabOpen(null); handleSelectSection('ride'); } }} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-lg font-black text-white shadow-lg active:scale-95">← Wapas / Back</button></div>)} <TopBar
              userRole={userRole}
              activeSection={activeSection}
              onSelectSection={handleSelectSection}
              onOpenDrawer={() => setIsDrawerOpen(true)}
              onPrimaryAction={handlePrimaryHeaderAction}
              onOpenTafseel={() => setShowTafseelModal(true)}
              onOpenDriverSettings={() => {
                setShowDriverSettingsModal(true);
              }}
              driverDocsIncomplete={
                !driverProfile.documents.cnicFront ||
                !driverProfile.documents.licenseFront ||
                !driverProfile.documents.liveSelfie
              }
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
                onToggleOnline={handleToggleDriverOnline}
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
                onOpenDriverSettings={() => setShowDriverSettingsModal(true)}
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
              setIntercityDestId('');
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

        <DriverSettingsModal
          open={showDriverSettingsModal}
          onClose={() => setShowDriverSettingsModal(false)}
          themeMode={driverThemeMode}
          onChangeThemeMode={setDriverThemeMode}
          onOpenKyc={() => {
            setShowDriverSettingsModal(false);
            setDriverHubOpen('register');
          }}
          onNotify={showNotice}
        />

        <main
          ref={customerMainRef}
          className={
            userRole === 'customer'
              ? 'flex flex-1 flex-col overflow-y-auto bg-[#F4F6F8] dark:bg-black lg:grid lg:grid-cols-[minmax(0,600px)_360px] lg:justify-center lg:gap-6 lg:overflow-hidden lg:px-6 lg:py-5'
              : userRole === 'driver' && driverSubView === 'radar'
              ? 'flex flex-1 flex-col overflow-hidden bg-[#161816]'
              : 'flex flex-1 flex-col overflow-y-auto bg-[#F4F6F8] dark:bg-black lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 lg:overflow-hidden lg:px-6 lg:py-5'
          }
        >
          {userRole === 'customer' ? (
            <section
              aria-label="Interactive OpenStreetMap"
              className={
                isCustomerHomeSheetView
                  ? 'order-1 mx-0 mt-0 h-[270px] min-h-[270px] shrink-0 overflow-hidden rounded-none border-b border-neutral-800 bg-neutral-950 lg:order-2 lg:mx-0 lg:mt-0 lg:h-[440px] lg:min-h-[440px] lg:w-full lg:self-start lg:rounded-2xl lg:border lg:border-slate-300 lg:shadow-sm'
                  : 'order-1 mx-4 mt-3 h-[220px] min-h-[220px] shrink-0 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm dark:border-neutral-700 lg:order-2 lg:mx-0 lg:mt-0 lg:h-[390px] lg:min-h-[390px] lg:w-full lg:self-start'
              }
            >
              <WorldLeafletMap
                compact
                showPickupOverlay={isCustomerHomeSheetView}
                onPickupOverlayClick={() => {
                  setSelectionTarget('pickup');
                  if (userLocationInfo) {
                    handleSyncPickupToDevice();
                  } else {
                    handleStartLiveGps();
                    showNotice('Tap map or enable GPS to set your Pickup point');
                  }
                }}
                driverOffersCount={driverOffers.length}
                closestOfferEtaMin={closestOfferEtaMin}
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
                onLiveGpsFix={handleMapLiveGpsFix}
                onLiveGpsError={handleMapLiveGpsError}
              />
            </section>
          ) : (
            <section
              aria-label="Driver Live Radar"
              className={`order-1 px-3 pt-3 lg:order-1 lg:h-full lg:overflow-y-auto lg:p-0 ${
                driverHubOpen ||
                driverPaymentOpen ||
                driverSubView === 'radar' ||
                driverSubView === 'intercity' ||
                driverSubView === 'wallet' || driverSubView === 'performance' || driverSubView === 'inbox'
                  ? driverSubView === 'radar'
                    ? 'hidden'
                    : 'hidden'
                  : 'block'
              }`}
            >
              <div className="mx-auto w-full max-w-2xl">
                <DriverRadarStage
                  isOnline={isDriverOnline}
                  onToggleOnline={handleToggleDriverOnline}
                  requests={driverRequests}
                  cityName={city.name}
                  radiusKm={driverRadarRadiusKm}
                  onChangeRadiusKm={setDriverRadarRadiusKm}
                  onRefreshRequests={handleRefreshDriverRequests}
                  onOpenAllPakistanLocations={() => {
                    setCityMenuMode('city');
                    setShowCityMenu(true);
                  }}
                  onOpenDemandView={() => setDriverSubView('radar')}
                  onSelectRequest={(reqId) => {
                    const found = driverRequests.find((r) => r.id === reqId);
                    if (found) {
                      showNotice(`${found.pickupName} → ${found.dropName} (${found.pickupAwayKm} km)`);
                    }
                  }}
                />
              </div>
            </section>
          )}

          <section
            aria-label={userRole === 'driver' ? 'Driver workspace' : 'Booking controls'}
            className={
              userRole === 'customer'
                ? isCustomerHomeSheetView
                  ? 'panel-scroll order-2 relative z-10 -mt-4 flex-1 bg-transparent px-0 pb-6 lg:mt-0 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
                  : 'panel-scroll order-2 flex-1 bg-[#F4F6F8] px-4 pt-3 pb-6 transition-colors dark:bg-black lg:order-1 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
                : userRole === 'driver' && driverSubView === 'radar'
                ? 'order-2 flex-1 flex flex-col p-0 pb-14 lg:pb-0 h-[calc(100vh-56px)] overflow-hidden bg-[#161816]'
                : 'panel-scroll order-2 flex-1 bg-[#F4F6F8] px-4 pt-3 pb-20 transition-colors dark:bg-black lg:order-2 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
            }
          >
            <div className={userRole === 'customer' ? 'mx-auto w-full max-w-xl' : userRole === 'driver' && driverSubView === 'radar' ? 'h-full w-full flex-1 flex flex-col' : ''}>
            {!isOnline ? (
              <NoInternetScreen onRetry={() => window.location.reload()} />
            ) : userRole === 'driver' ? (
              <DriverModePanel
                isOnline={isDriverOnline}
                onToggleOnline={handleToggleDriverOnline}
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
                radarRadiusKm={driverRadarRadiusKm}
                onChangeRadarRadiusKm={setDriverRadarRadiusKm}
                userLocation={userLocation}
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
                <div className="flex items-center justify-start">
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
                    <div>
                      <h1 className="font-display text-lg font-bold text-slate-900">
                        Choose your driver
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {getVehicleOption(effectiveVehicleId).name} · {pickup.name} →{' '}
                        {activeSection === 'intercity' ? selectedIntercity.name : drop.name}
                      </p>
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
              <CustomerHomeBooking
                activeSection={activeSection}
                onSelectSection={handleSelectSection}
                city={city}
                pickup={pickup}
                drop={drop}
                effectiveDrop={effectiveDrop}
                onSetPickup={setPickup}
                onSetDrop={setDrop}
                onSetSelectionTarget={setSelectionTarget}
                onSwapLocations={handleSwapLocations}
                onSyncPickupToDevice={handleSyncPickupToDevice}
                hasLiveDeviceLocation={Boolean(userLocationInfo)}
                onStartLiveGps={handleStartLiveGps}
                onOpenCitiesModal={(mode) => {
                  setCityMenuMode(mode);
                  setShowCityMenu(true);
                }}
                onSetCustomIntercityDrop={(loc) => {
                  setCustomIntercityDrop(loc);
                  setActivePresetId('pakistan');
                }}
                selectedIntercity={selectedIntercity}
                vehicleOptions={effectiveVehicleOptions}
                rideTypes={cloudRideTypes}
                effectiveVehicleId={effectiveVehicleId}
                onSelectVehicleId={setVehicleId}
                offeredFare={offeredFare}
                onChangeOfferedFare={setOfferedFare}
                fareStep={fareStep}
                distanceKm={distanceKm}
                durationMin={durationMin}
                paymentMethod={paymentMethod}
                onChangePaymentMethod={setPaymentMethod}
                paymentMethods={cloudPaymentMethods}
                campaigns={cloudCampaigns}
                savedPlaces={savedPlaces}
                onUseSavedPlace={handleUseSavedPlace}
                rideTier={rideTier}
                isRoundTrip={isRoundTrip}
                onChangeRoundTrip={setIsRoundTrip}
                travelDate={travelDate}
                onChangeTravelDate={setTravelDate}
                passengers={passengers}
                onChangePassengers={setPassengers}
                cargoType={cargoType}
                onChangeCargoType={setCargoType}
                cargoWeightKg={cargoWeightKg}
                onChangeCargoWeightKg={setCargoWeightKg}
                helpersCount={helpersCount}
                onChangeHelpersCount={setHelpersCount}
                rideNote={rideNote}
                onChangeRideNote={setRideNote}
                onStartBidding={handleStartBidding}
                onNotify={showNotice}
              />
            )}
            </div>
          </section>
        </main>
        {userRole === 'driver' && !driverHubOpen && !driverPaymentOpen && (
          <DriverBottomNav
            activeView={driverSubView}
            hasIntercityAlert={driverRequests.some(
              (r) => r.vehicleId === 'intercity' && r.status === 'open'
            )}
            onSelectView={(view) => {
              setDriverHubOpen(null);
              setDriverPaymentOpen(null);
              setDriverSubView(view);
            }}
          />
        )}
      </>
    )}
        <OfflineIndicator />
        {needsCustomerGmailGate && (
          <CustomerGmailGate
            currentEmail={customerProfile.email || firebaseUser?.email || ''}
            userName={customerProfile.fullName || firebaseUser?.displayName || ''}
            onSaveGmail={handleSaveRequiredGmail}
            onSignOut={handleSignOut}
          />
        )}
      </div>
      </ProtectedRoute>
    </>
  );
}
