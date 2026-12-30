import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import {
  CITIES,
  INITIAL_SAVED_PLACES,
  WORLD_PRESETS,
} from './data/mockData';
import {
  ActiveRide,
  ActiveTripStep,
  AdminSettings,
  AppSection,
  BankTopUpConfig,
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
  FareBreakdownSnapshot,
  FareRuleItem,
  GovTaxLedgerEntry,
  GpsTrailPoint,
  LocationStatus,
  PaymentMethod,
  PaymentMethodItem,
  PlatformSettings,
  RideTypeItem,
  SavedPlace,
  UserRole,
  VehicleId,
  VehicleOption,
  WalletTransaction,
  WorldRegionPreset,
} from './types/ride';
import {
  ADMIN_FALLBACK_PLATFORM_SETTINGS,
  calculateAdminFareEstimate,
  getCategoryFareFloor,
  getDefaultCategoryKeyForVehicleId,
  getFallbackRideCategory,
  resolveEffectiveRideCategories,
  RideCategoryKey,
  toVehicleOptions,
} from './utils/adminFareEngine';
import {
  calculateDurationMin,
  calculateRouteDistanceKm,
  formatINR,
  generateOtp,
  haversineDistanceKm,
} from './utils/fare';
import {
  fetchOnlineIpLocation,
  findNearestCity,
  formatDevicePlaceLabel,
  getBrowserGpsPosition,
  isInPakistanBounds,
  resolveNearestPakistanLocation,
  reverseGeocodeDeviceCoords,
  sanitizeLocationLabel,
} from './utils/deviceLocation';
import { evaluateDriverReadiness } from './utils/driverReadiness';
import { TopBar } from './components/TopBar';
import {
  GeoWatchErrorCode,
  LiveGpsFixPayload,
  WorldLeafletMap,
} from './components/WorldLeafletMap';
import { CustomerHomeBooking } from './components/CustomerHomeBooking';
import { DriverOfferCard } from './components/DriverOfferCard';
import { VehicleImage } from './components/VehicleImage';
import { ActiveRidePanel } from './components/ActiveRidePanel';
import { DriverModePanel } from './components/DriverModePanel';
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
import { getCategoryVehicleDisplay } from './utils/vehicleImages';
import { AppTafseelModal } from './components/AppTafseelModal';
import { SupportChatModal } from './components/SupportChatModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthGateScreen, AuthGateStep, RegistrationDraft } from './components/AuthGateScreen';
import { CustomerGmailGate } from './components/CustomerGmailGate';
import { isValidCnic, isValidGmail, isValidPakistanMobile } from './utils/customerPolicy';
import { auth, signOutFirebase, testConnection } from './lib/firebase';
import {
  type DriverTopUpRequestInput,
  type IdentityDocType,
  type IdentityDocumentRecord,
  type WalletProviderDetailsMap,
  checkIsAdminUser,
  createCloudBooking,
  fetchMyCustomerProfile,
  fetchMyDriverProfile,
  fetchMyIdentityDocuments,
  recordCloudWalletTransaction,
  settleDriverRideCommissionAndTax,
  submitDriverRideOffer,
  submitWalletTopUpRequest,
  subscribeCampaigns,
  subscribeDriverBankConfig,
  subscribeDriverWalletBalance,
  subscribeFareRules,
  subscribeMyDriverActiveRides,
  subscribeMyDriverProfile,
  subscribeMyPassengerRideHistory,
  subscribeMyUserRecord,
  subscribeMyWalletTransactions,
  subscribeOpenRidesForDrivers,
  subscribePlatformSettings,
  subscribePublicPaymentMethods,
  subscribeRideOffers,
  subscribeRideTypes,
  subscribeWalletProviderDetails,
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
  completedFareBreakdowns?: Record<string, FareBreakdownSnapshot>;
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
  city: 'Arifwala',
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

export default function App() {
  const initialPersisted = useMemo(() => loadPersisted(), []);

  // Firebase Auth readiness state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [customerProfileHydrated, setCustomerProfileHydrated] = useState(false);

  const syncedUserUidRef = useRef<string | null>(null);
  const coldAutoEvaluatedUidRef = useRef<string | null>(null);

  // Active user role ('customer' | 'driver') & navigation / route-protection state
  const initialRequestedSection = useMemo(() => getSectionFromLocation(), []);
  const [userRole, setUserRole] = useState<UserRole>(
    initialRequestedSection === 'driver' ? 'driver' : 'customer'
  );
  const [activeSection, setActiveSection] = useState<AppSection>(initialRequestedSection);
  const [previousSection, setPreviousSection] = useState<AppSection>('ride');
  const [authSelectedRole, setAuthSelectedRole] = useState<UserRole | null>(null);
  const [authGateStep, setAuthGateStep] = useState<AuthGateStep>('role');
  const [gateCleared, setGateCleared] = useState<boolean>(false);
  const [isAdminSession, setIsAdminSession] = useState<boolean>(false);
  const [initialGateRejectionReason, setInitialGateRejectionReason] = useState<string | null>(null);
  const [authRedirectNotice, setAuthRedirectNotice] = useState<string | null>(null);
  const intendedSectionRef = useRef<AppSection>(initialRequestedSection);
  const authGateStepRef = useRef<AuthGateStep>(authGateStep);
  const authSelectedRoleRef = useRef<UserRole | null>(authSelectedRole);
  authGateStepRef.current = authGateStep;
  authSelectedRoleRef.current = authSelectedRole;

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        syncedUserUidRef.current = null;
        coldAutoEvaluatedUidRef.current = null;
        setCustomerProfileHydrated(false);
        setGateCleared(false);
        setIsAdminSession(false);
        setAuthSelectedRole(null);
        setAuthGateStep('role');
        setInitialGateRejectionReason(null);
        setCustomerProfile(DEFAULT_CUSTOMER_PROFILE);
        setDriverProfile(DEFAULT_DRIVER_PROFILE);
        setIsDriverOnline(false);
      }
    });
    return () => unsub();
  }, []);

  // Automatic route protection & redirect synchronization
  useEffect(() => {
    if (!authReady) return;

    const enforceRouteProtection = () => {
      const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const requested = getSectionFromLocation();

      if (!firebaseUser || !gateCleared) {
        const isExplicitAuthRoute =
          isAuthPathname(currentPath) ||
          hash === '#/login' ||
          hash === '#/register' ||
          hash === '#/auth';

        if (!firebaseUser && !isExplicitAuthRoute) {
          intendedSectionRef.current = requested;
          setAuthRedirectNotice(null);
          window.history.replaceState(null, '', '/login');
        } else if (!firebaseUser && (hash === '#admin' || params.get('admin') === 'true')) {
          intendedSectionRef.current = 'admin';
        }
        return;
      }

      // User IS authenticated & cleared the role gate
      setAuthRedirectNotice(null);
      if (isAuthPathname(currentPath) || hash === '#/login' || hash === '#/register' || hash === '#/auth') {
        const target = intendedSectionRef.current || 'ride';
        setActiveSection(target);
        if (target === 'driver') {
          setUserRole('driver');
        } else if (target !== 'admin') {
          setUserRole('customer');
        }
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
  }, [authReady, firebaseUser, gateCleared]);

  // Hydrate cloud customer/driver metadata and resolve cold-boot gate state once signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let active = true;
    const isColdEvaluation =
      coldAutoEvaluatedUidRef.current !== firebaseUser.uid &&
      authGateStepRef.current === 'role' &&
      authSelectedRoleRef.current === null;

    if (coldAutoEvaluatedUidRef.current !== firebaseUser.uid) {
      coldAutoEvaluatedUidRef.current = firebaseUser.uid;
      setCustomerProfile(DEFAULT_CUSTOMER_PROFILE);
      setDriverProfile(DEFAULT_DRIVER_PROFILE);
      setIsDriverOnline(false);
    }

    Promise.all([
      checkIsAdminUser(firebaseUser.uid, firebaseUser.email, firebaseUser.emailVerified).catch(
        () => false
      ),
      fetchMyCustomerProfile().catch(() => null),
      fetchMyDriverProfile().catch(() => null),
      fetchMyIdentityDocuments().catch(
        (): Partial<Record<IdentityDocType, IdentityDocumentRecord>> => ({})
      ),
    ])
      .then(([isAdmin, cloudCust, cloudDrv, idDocs]) => {
        if (!active) return;
        setIsAdminSession(isAdmin);

        const nextCustomer: CustomerProfile = {
          ...DEFAULT_CUSTOMER_PROFILE,
          fullName: cloudCust?.fullName || firebaseUser.displayName || '',
          email: cloudCust?.email || firebaseUser.email || '',
          phone: cloudCust?.phone || '',
          cnicNumber: cloudCust?.cnicNumber || '',
          status: cloudCust?.status || 'unregistered',
          rejectionReason: cloudCust?.rejectionReason,
          cnicFrontDocId: cloudCust?.cnicFrontDocId,
          cnicBackDocId: cloudCust?.cnicBackDocId,
          livePhotoDocId: cloudCust?.livePhotoDocId,
          hasPhoto: Boolean(cloudCust?.hasPhoto || idDocs.livePhoto?.dataUrl),
          hasCnicFront: Boolean(cloudCust?.hasCnicFront || idDocs.cnicFront?.dataUrl),
          hasCnicBack: Boolean(cloudCust?.hasCnicBack || idDocs.cnicBack?.dataUrl),
        };
        setCustomerProfile(nextCustomer);

        const sanitizedDriverCity =
          sanitizeLocationLabel(cloudDrv?.city, {
            lat: cloudDrv?.lat,
            lng: cloudDrv?.lng,
          }) || DEFAULT_DRIVER_PROFILE.city;

        const nextDriver: DriverRegistrationData = {
          ...DEFAULT_DRIVER_PROFILE,
          fullName: cloudDrv?.fullName || firebaseUser.displayName || '',
          email: cloudDrv?.email || firebaseUser.email || '',
          phone: cloudDrv?.phone || '',
          city: sanitizedDriverCity,
          vehicleType: cloudDrv?.vehicleType || DEFAULT_DRIVER_PROFILE.vehicleType,
          vehicleModel: cloudDrv?.vehicleModel || '',
          approvedVehicleId: cloudDrv?.approvedVehicleId,
          vehicleMake: cloudDrv?.vehicleMake,
          vehicleOrigin: cloudDrv?.vehicleOrigin,
          plateNumber: cloudDrv?.plateNumber || '',
          cnicNumber: cloudDrv?.cnicNumber || '',
          licenseNumber: cloudDrv?.licenseNumber || '',
          cnicFrontDocId: cloudDrv?.cnicFrontDocId,
          cnicBackDocId: cloudDrv?.cnicBackDocId,
          livePhotoDocId: cloudDrv?.livePhotoDocId,
          hasPhoto: Boolean(cloudDrv?.hasPhoto || idDocs.livePhoto?.dataUrl),
          hasCnicFront: Boolean(cloudDrv?.hasCnicFront || idDocs.cnicFront?.dataUrl),
          hasCnicBack: Boolean(cloudDrv?.hasCnicBack || idDocs.cnicBack?.dataUrl),
          hasLicenseFront: Boolean(cloudDrv?.hasLicenseFront || idDocs.licenseFront?.dataUrl),
          hasLicenseBack: Boolean(cloudDrv?.hasLicenseBack || idDocs.licenseBack?.dataUrl),
          hasVehiclePhotoFront: Boolean(
            cloudDrv?.hasVehiclePhotoFront || idDocs.vehiclePhotoFront?.dataUrl
          ),
          hasVehiclePhotoSide: Boolean(
            cloudDrv?.hasVehiclePhotoSide || idDocs.vehiclePhotoSide?.dataUrl
          ),
          hasVehicleDocument: Boolean(
            cloudDrv?.hasVehicleDocument || idDocs.vehicleDocument?.dataUrl
          ),
          docsCount: cloudDrv?.docsCount,
          lat: cloudDrv?.lat,
          lng: cloudDrv?.lng,
          documents: {
            cnicFront: idDocs.cnicFront?.dataUrl,
            cnicBack: idDocs.cnicBack?.dataUrl,
            licenseFront: idDocs.licenseFront?.dataUrl,
            licenseBack: idDocs.licenseBack?.dataUrl,
            vehiclePhotoFront: idDocs.vehiclePhotoFront?.dataUrl,
            vehiclePhotoSide: idDocs.vehiclePhotoSide?.dataUrl,
            vehicleDocument: idDocs.vehicleDocument?.dataUrl,
            liveSelfie: idDocs.livePhoto?.dataUrl,
          },
          registrationStatus: cloudDrv?.registrationStatus || 'draft',
          rejectionReason: cloudDrv?.rejectionReason,
          intercityCities: cloudDrv?.intercityCities || DEFAULT_DRIVER_PROFILE.intercityCities,
        };
        if (cloudDrv) {
          setDriverProfile(nextDriver);
          if (typeof cloudDrv.isOnline === 'boolean') {
            setIsDriverOnline(cloudDrv.isOnline);
          }
        }

        if (isColdEvaluation) {
          if (isAdmin) {
            setGateCleared(true);
            return;
          }
          const hasDocs = Boolean(
            idDocs.cnicFront?.dataUrl && idDocs.cnicBack?.dataUrl && idDocs.livePhoto?.dataUrl
          );
          const custComplete = Boolean(
            cloudCust &&
              (cloudCust.status === 'verified' ||
                (cloudCust.status === 'pending_approval' &&
                  Boolean(cloudCust.fullName?.trim()) &&
                  Boolean(cloudCust.phone && isValidPakistanMobile(cloudCust.phone)) &&
                  Boolean(cloudCust.email && isValidGmail(cloudCust.email)) &&
                  Boolean(cloudCust.cnicNumber && isValidCnic(cloudCust.cnicNumber)) &&
                  (hasDocs ||
                    Boolean(
                      cloudCust.hasPhoto && cloudCust.hasCnicFront && cloudCust.hasCnicBack
                    ))))
          );
          const drvComplete = Boolean(
            cloudDrv &&
              (cloudDrv.registrationStatus === 'verified' ||
                (cloudDrv.registrationStatus === 'submitted' &&
                  Boolean(cloudDrv.fullName?.trim()) &&
                  Boolean(cloudDrv.phone && isValidPakistanMobile(cloudDrv.phone)) &&
                  Boolean(cloudDrv.cnicNumber && isValidCnic(cloudDrv.cnicNumber)) &&
                  (hasDocs ||
                    Boolean(
                      cloudDrv.hasPhoto && cloudDrv.hasCnicFront && cloudDrv.hasCnicBack
                    ))))
          );

          if (intendedSectionRef.current === 'driver' && drvComplete) {
            setUserRole('driver');
            setGateCleared(true);
          } else if (custComplete) {
            setUserRole('customer');
            setGateCleared(true);
          } else if (drvComplete) {
            setUserRole('driver');
            setGateCleared(true);
          } else if (cloudDrv?.registrationStatus === 'rejected') {
            setAuthSelectedRole('driver');
            setAuthGateStep('register');
            setInitialGateRejectionReason(cloudDrv.rejectionReason || null);
          } else if (cloudCust?.status === 'rejected') {
            setAuthSelectedRole('customer');
            setAuthGateStep('register');
            setInitialGateRejectionReason(cloudCust.rejectionReason || null);
          } else if (cloudDrv && (cloudDrv.fullName || cloudDrv.phone || cloudDrv.cnicNumber)) {
            setAuthSelectedRole('driver');
            setAuthGateStep('register');
          } else if (
            cloudCust &&
            (cloudCust.status !== 'unregistered' ||
              Boolean(
                cloudCust.cnicNumber ||
                  cloudCust.phone ||
                  cloudCust.hasPhoto ||
                  cloudCust.hasCnicFront ||
                  cloudCust.hasCnicBack
              ))
          ) {
            setAuthSelectedRole('customer');
            setAuthGateStep('register');
          }
        }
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
  const [selectedRideTypeKey, setSelectedRideTypeKey] = useState<RideCategoryKey>('economy');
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
  // Client-only map of completed ride breakdowns persisted in localStorage across reloads (never written to Firestore)
  const [completedFareBreakdowns, setCompletedFareBreakdowns] = useState<
    Record<string, FareBreakdownSnapshot>
  >(initialPersisted.completedFareBreakdowns ?? {});
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const offerTimersRef = useRef<number[]>([]);
  const customerMainRef = useRef<HTMLElement | null>(null);

  // Shared live Firestore collections (Admin single source of truth for fares)
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    ADMIN_FALLBACK_PLATFORM_SETTINGS
  );
  const [rideTypesLoaded, setRideTypesLoaded] = useState(false);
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
  const [manualDriverCity, setManualDriverCity] = useState<string | null>(null);
  const [checklistHighlightNonce, setChecklistHighlightNonce] = useState(0);
  const [rideTier, setRideTier] = useState<CustomerRideTier>('economy');
  const [driverSubView, setDriverSubView] = useState<DriverPageView>('home');
  const [driverTopUpNonce, setDriverTopUpNonce] = useState(0);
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
  const [supportChatOpen, setSupportChatOpen] = useState(false);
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
  const [isDriverOnline, setIsDriverOnline] = useState(false);
  const [driverWalletBalance, setDriverWalletBalance] = useState<number>(0);
  const [driverWalletLoaded, setDriverWalletLoaded] = useState<boolean>(false);
  const [driverBankConfig, setDriverBankConfig] = useState<BankTopUpConfig | null>(null);
  const [driverBankConfigLoaded, setDriverBankConfigLoaded] = useState<boolean>(false);
  const [driverBankConfigError, setDriverBankConfigError] = useState<string | null>(null);
  const [walletProviderDetails, setWalletProviderDetails] = useState<WalletProviderDetailsMap>({
    easypaisa: null,
    jazzcash: null,
  });
  const [walletProviderDetailsLoaded, setWalletProviderDetailsLoaded] = useState<boolean>(false);
  const settlingRideIdsRef = useRef<Set<string>>(new Set());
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
  const driverReadiness = useMemo(
    () =>
      evaluateDriverReadiness({
        driverProfile,
        walletBalance: driverWalletBalance,
        walletLoaded: driverWalletLoaded,
        locationStatus,
        locationStatusMessage,
        userLocationInfo,
        manualDriverCity,
      }),
    [
      driverProfile,
      driverWalletBalance,
      driverWalletLoaded,
      locationStatus,
      locationStatusMessage,
      userLocationInfo,
      manualDriverCity,
    ]
  );
  const userRoleRef = useRef<UserRole>(userRole);
  const activePresetIdRef = useRef<string>(activePresetId);
  userRoleRef.current = userRole;
  activePresetIdRef.current = activePresetId;
  // Legacy AdminLedgerPanel state only — NEVER used for customer/driver fares or commission
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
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
        completedFareBreakdowns,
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
    completedFareBreakdowns,
  ]);

  const showNotice = useCallback((text: string) => {
    setBannerNotice(text);
    window.setTimeout(() => {
      setBannerNotice((curr) => (curr === text ? null : curr));
    }, 3600);
  }, []);

  // Helper to apply a detected device location (GPS or IP) onto the map & route
  const applyDetectedLocation = useCallback(
    (info: DeviceLocationInfo, moveCamera: boolean, updateRoute: boolean): boolean => {
      const coords = { lat: info.lat, lng: info.lng };
      const inPk = isInPakistanBounds(info.lat, info.lng);

      // Ignore foreign IP geolocation (e.g. cloud proxy returning New York) while in Driver/Pakistan mode
      if (
        info.source === 'ip' &&
        !inPk &&
        (userRoleRef.current === 'driver' ||
          activePresetIdRef.current === 'pakistan' ||
          activePresetIdRef.current === 'device')
      ) {
        setLocationStatus('blocked');
        setLocationStatusMessage(
          'GPS permission needed · Enable Location or select your Punjab city'
        );
        return false;
      }

      const safeCityName = sanitizeLocationLabel(info.city, coords);
      const safeInfo: DeviceLocationInfo = {
        ...info,
        city:
          safeCityName ||
          (inPk ? resolveNearestPakistanLocation(coords.lat, coords.lng).entry.name : info.city),
        region: sanitizeLocationLabel(info.region, coords) || info.region,
      };

      setUserLocationInfo(safeInfo);
      const { cityId: nearestCityId, distanceKm: nearestDist } = findNearestCity(coords, CITIES);
      const accuracyMeters =
        info.accuracyMeters != null ? Math.round(info.accuracyMeters) : undefined;

      if (info.source === 'gps') {
        setLocationStatus('gps_live');
        const cityLabel = `${CITIES[nearestCityId].name}, Pakistan`;
        const placeText = safeInfo.city
          ? formatDevicePlaceLabel(safeInfo)
          : nearestDist < 55
          ? cityLabel
          : `${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E`;
        setLocationStatusMessage(
          `Live GPS · ${placeText}${accuracyMeters != null ? ` (±${accuracyMeters}m)` : ''}`
        );
      } else {
        setLocationStatus('ip_online');
        const placeText = formatDevicePlaceLabel(safeInfo);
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
      return true;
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
    async (isInitialAuto = false): Promise<'gps' | 'ip_pk' | 'blocked'> => {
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
        if (reqId !== locateReqIdRef.current) return 'ip_pk';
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
        return 'gps';
      } catch (err) {
        if (reqId !== locateReqIdRef.current) return 'ip_pk';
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
        return 'blocked';
      }

      // Step 3: Automatic online IP location fallback (works even if GPS is blocked in iframe!)
      const ipLoc = await fetchOnlineIpLocation();
      if (reqId !== locateReqIdRef.current) return 'ip_pk';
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
        const applied = applyDetectedLocation(ipInfo, true, true);
        setLiveTracking(false);
        if (applied) {
          const placeLabel = formatDevicePlaceLabel(ipInfo);
          showNotice(`Online device check: ${placeLabel}`);
          return 'ip_pk';
        } else if (!isInitialAuto) {
          showNotice('Please allow Location permission or select your Punjab city');
        }
        return 'blocked';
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
      return 'blocked';
    },
    [applyDetectedLocation, appendTrailPoint, startDirectGpsWatch, showNotice]
  );

  const handleDriverLiveLocator = useCallback(async () => {
    const res = await locateDevice(false);
    if (res === 'blocked') {
      setCityMenuMode('city');
      setShowCityMenu(true);
    }
  }, [locateDevice]);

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

  // Live Admin categories & tariff options (settings/platform + rideTypes + fareRules)
  const effectiveCategories = useMemo(
    () => resolveEffectiveRideCategories(cloudRideTypes),
    [cloudRideTypes]
  );

  const effectiveVehicleOptions = useMemo<VehicleOption[]>(
    () => toVehicleOptions(effectiveCategories),
    [effectiveCategories]
  );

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
      const intercityCat =
        effectiveCategories.find((c) => c.key === 'intercity') ??
        getFallbackRideCategory('intercity');
      const est = calculateAdminFareEstimate({
        category: intercityCat,
        distanceKm: dKm,
        durationMin: mins,
        fareRules: cloudFareRules,
        platformSettings,
      });
      return {
        id: customIntercityDrop.id,
        name: customIntercityDrop.name,
        state: customIntercityDrop.area || 'Pakistan',
        lat: customIntercityDrop.lat,
        lng: customIntercityDrop.lng,
        distanceKm: dKm,
        durationHrs: `${hrs}h ${String(rem).padStart(2, '0')}m`,
        baseFare: est.total,
      };
    }
    return (
      city.intercityDestinations.find((d) => d.id === intercityDestId) ??
      { id: '', name: '', state: 'Punjab', lat: originRef.lat, lng: originRef.lng, distanceKm: 0, durationHrs: '0h 00m', baseFare: 0 }
    );
  }, [
    city,
    intercityDestId,
    customIntercityDrop,
    pickup,
    userLocation,
    effectiveCategories,
    cloudFareRules,
    platformSettings,
  ]);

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

  const effectiveCategory = useMemo(() => {
    if (activeSection === 'intercity') {
      return (
        effectiveCategories.find((c) => c.key === 'intercity') ??
        getFallbackRideCategory('intercity')
      );
    }
    if (activeSection === 'freight') {
      if (selectedRideTypeKey === 'courier') {
        const courierCat = effectiveCategories.find((c) => c.key === 'courier');
        if (courierCat) return courierCat;
      }
      return (
        effectiveCategories.find((c) => c.key === 'freight') ??
        getFallbackRideCategory('freight')
      );
    }
    const cityCats = effectiveCategories.filter((c) => c.category === 'city');
    return (
      cityCats.find((c) => c.key === selectedRideTypeKey) ??
      cityCats.find((c) => c.storageVehicleId === vehicleId) ??
      cityCats[0] ??
      effectiveCategories[0] ??
      getFallbackRideCategory('economy')
    );
  }, [activeSection, effectiveCategories, selectedRideTypeKey, vehicleId]);

  const effectiveVehicleId: VehicleId = effectiveCategory.storageVehicleId;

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

  const fareEstimate = useMemo(() => {
    return calculateAdminFareEstimate({
      category: effectiveCategory,
      distanceKm,
      durationMin,
      fareRules: cloudFareRules,
      platformSettings,
      cargoWeightKg:
        effectiveCategory.key === 'freight' || effectiveCategory.key === 'courier'
          ? cargoWeightKg
          : 0,
      helpersCount:
        effectiveCategory.key === 'freight' || effectiveCategory.key === 'courier'
          ? helpersCount
          : 0,
      isRoundTrip,
    });
  }, [
    effectiveCategory,
    distanceKm,
    durationMin,
    cloudFareRules,
    platformSettings,
    cargoWeightKg,
    helpersCount,
    isRoundTrip,
  ]);

  const categoryEstimatedTotals = useMemo<Partial<Record<RideCategoryKey, number>>>(() => {
    const totals: Partial<Record<RideCategoryKey, number>> = {};
    for (const cat of effectiveCategories) {
      const catEst = calculateAdminFareEstimate({
        category: cat,
        distanceKm,
        durationMin,
        fareRules: cloudFareRules,
        platformSettings,
        cargoWeightKg:
          cat.key === 'freight' || cat.key === 'courier' ? cargoWeightKg : 0,
        helpersCount:
          cat.key === 'freight' || cat.key === 'courier' ? helpersCount : 0,
        isRoundTrip,
      });
      totals[cat.key] = catEst.total;
    }
    return totals;
  }, [
    effectiveCategories,
    distanceKm,
    durationMin,
    cloudFareRules,
    platformSettings,
    cargoWeightKg,
    helpersCount,
    isRoundTrip,
  ]);

  const recommendedFare = fareEstimate.total;
  const currentCategoryFloor =
    getCategoryFareFloor(effectiveCategory) ||
    getCategoryFareFloor(getFallbackRideCategory(effectiveCategory.key)) ||
    250;

  const [offeredFare, setOfferedFare] = useState<number>(recommendedFare);

  // Sync offeredFare on category switch or distance change; clamp to live Admin floor on updates
  const prevCategoryKeyRef = useRef(effectiveCategory.key);
  const prevRecFareRef = useRef(recommendedFare);
  useEffect(() => {
    const categoryChanged = prevCategoryKeyRef.current !== effectiveCategory.key;
    const recChanged = prevRecFareRef.current !== recommendedFare;
    prevCategoryKeyRef.current = effectiveCategory.key;
    prevRecFareRef.current = recommendedFare;

    if (categoryChanged || recChanged) {
      setOfferedFare(recommendedFare);
    } else {
      setOfferedFare((prev) => (prev < currentCategoryFloor ? currentCategoryFloor : prev));
    }
  }, [effectiveCategory.key, currentCategoryFloor, recommendedFare]);

  useEffect(() => {
    setOfferedFare((prev) => (prev < currentCategoryFloor ? currentCategoryFloor : prev));
  }, [currentCategoryFloor]);

  const fareStep =
    effectiveVehicleId === 'intercity'
      ? 250
      : effectiveVehicleId === 'freight'
      ? 100
      : 30;

  // Live Admin settings/platform listener (public `get` allowed in firestore.rules)
  useEffect(() => {
    const unsub = subscribePlatformSettings(
      (cfg) => setPlatformSettings(cfg),
      () => {
        // Keep verified Admin fallback silently on error; deduplicated inside listener
      }
    );
    return () => unsub();
  }, []);

  // Live Admin rideTypes & fareRules listeners for any signed-in user
  // (firestore.rules allows `list` for isSignedIn(), not emailVerified)
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudRideTypes([]);
      setCloudFareRules([]);
      setRideTypesLoaded(false);
      return;
    }

    const unsubs = [
      subscribeFareRules(
        (rules) => setCloudFareRules(rules),
        () => {}
      ),
      subscribeRideTypes(
        (types) => {
          setCloudRideTypes(types);
          setRideTypesLoaded(true);
        },
        () => {
          setRideTypesLoaded(true);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser]);

  // Real-time Firestore onSnapshot listeners once email-verified
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setDriverWalletBalance(0);
      setDriverWalletLoaded(false);
      return;
    }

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
      subscribeMyUserRecord(firebaseUser.uid, (u) => {
        if (u) {
          setWalletBalance(u.walletBalance);
        }
      }),
      subscribeDriverWalletBalance(
        firebaseUser.uid,
        ({ balance }) => {
          setDriverWalletBalance(balance);
          setDriverWalletLoaded(true);
        },
        () => {
          setDriverWalletLoaded(true);
        }
      ),
      subscribeCampaigns(setCloudCampaigns),
      subscribePublicPaymentMethods(setCloudPaymentMethods),
      subscribeMyWalletTransactions(firebaseUser.uid, setTransactions),
      subscribeMyPassengerRideHistory(firebaseUser.uid, setRideHistory),
      subscribeOpenRidesForDrivers(setOpenDriverRequests),
      subscribeMyDriverActiveRides(firebaseUser.uid, setMyDriverActiveRequests),
      subscribeMyDriverProfile(firebaseUser.uid, (cloudDrv) => {
        if (!cloudDrv) return;
        setDriverProfile((prev) => ({
          ...prev,
          ...cloudDrv,
          city:
            sanitizeLocationLabel(cloudDrv.city, {
              lat: cloudDrv.lat,
              lng: cloudDrv.lng,
            }) ||
            prev.city ||
            DEFAULT_DRIVER_PROFILE.city,
          documents: prev.documents,
        }));
        if (typeof cloudDrv.isOnline === 'boolean') {
          setIsDriverOnline(cloudDrv.isOnline);
        }
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser]);

  // Subscribe to protected Meezan Bank & EasyPaisa/JazzCash wallet details ONLY for verified signed-in users.
  // Public/unauthenticated users never read /paymentMethods.
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setDriverBankConfig(null);
      setDriverBankConfigLoaded(false);
      setDriverBankConfigError(null);
      setWalletProviderDetails({ easypaisa: null, jazzcash: null });
      setWalletProviderDetailsLoaded(false);
      return;
    }
    setDriverBankConfigLoaded(false);
    setDriverBankConfigError(null);
    setWalletProviderDetailsLoaded(false);
    const unsubBank = subscribeDriverBankConfig(
      (cfg) => {
        setDriverBankConfig(cfg);
        setDriverBankConfigLoaded(true);
        setDriverBankConfigError(null);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : 'Unable to load bank details.';
        setDriverBankConfig(null);
        setDriverBankConfigLoaded(true);
        setDriverBankConfigError(msg);
      }
    );
    const unsubProviders = subscribeWalletProviderDetails(
      (details) => {
        setWalletProviderDetails(details);
        setWalletProviderDetailsLoaded(true);
      },
      () => {
        setWalletProviderDetails({ easypaisa: null, jazzcash: null });
        setWalletProviderDetailsLoaded(true);
      }
    );
    return () => {
      unsubBank();
      unsubProviders();
    };
  }, [authReady, firebaseUser]);

  // Note: Per final wallet rule, zero or negative wallet balance NEVER forces a driver offline.
  // Ride acceptance is gated by walletBalance > 0 inside checkDriverCanAcceptRide.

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

  const handleChangeAuthGateStep = useCallback((nextStep: AuthGateStep) => {
    setAuthGateStep(nextStep);
    if (nextStep === 'register') {
      if (window.location.pathname !== '/register') {
        window.history.replaceState(null, '', '/register');
      }
    } else if (nextStep === 'login') {
      if (window.location.pathname !== '/login') {
        window.history.replaceState(null, '', '/login');
      }
    }
  }, []);

  const openRegistrationGate = useCallback(
    (role: UserRole, rejectionReason?: string | null) => {
      setIsDrawerOpen(false);
      setShowCustomerSignUp(false);
      setAccountTabOpen(null);
      setAuthSelectedRole(role);
      setAuthGateStep('register');
      setInitialGateRejectionReason(rejectionReason || null);
      setGateCleared(false);
    },
    []
  );

  const handleAuthenticatedFromGate = useCallback(
    async (draft?: RegistrationDraft) => {
      setAuthRedirectNotice(null);
      setInitialGateRejectionReason(null);
      setGateCleared(true);
      if (draft) {
        if (draft.isAdmin) {
          setIsAdminSession(true);
          const targetSection: AppSection =
            intendedSectionRef.current === 'admin'
              ? 'admin'
              : draft.role === 'driver'
              ? 'driver'
              : 'ride';
          setUserRole(draft.role);
          setActiveSection(targetSection);
          window.history.replaceState(null, '', getRoutePathForSection(targetSection));
          return;
        }

        if (draft.customerCloud) {
          setCustomerProfile((prev) => ({
            ...prev,
            ...draft.customerCloud,
            fullName: draft.customerCloud?.fullName || prev.fullName,
            phone: draft.customerCloud?.phone || prev.phone,
            email: draft.customerCloud?.email || prev.email || auth.currentUser?.email || '',
          }));
          setCustomerProfileHydrated(true);
        }
        if (draft.driverCloud) {
          setDriverProfile((prev) => ({
            ...prev,
            ...draft.driverCloud,
            fullName: draft.driverCloud?.fullName || prev.fullName,
            phone: draft.driverCloud?.phone || prev.phone,
          }));
        }

        if (draft.role === 'driver') {
          if (!draft.driverCloud) {
            setDriverProfile((prev) => ({
              ...prev,
              fullName: draft.fullName || prev.fullName,
              phone: draft.phone || prev.phone,
              email: draft.email || prev.email,
              city: draft.city || prev.city,
              cnicNumber: draft.cnicNumber || prev.cnicNumber,
              cnicFrontDocId: draft.cnicFrontDocId || prev.cnicFrontDocId,
              cnicBackDocId: draft.cnicBackDocId || prev.cnicBackDocId,
              livePhotoDocId: draft.livePhotoDocId || prev.livePhotoDocId,
              vehicleType: draft.vehicleType || prev.vehicleType,
              vehicleModel: draft.vehicleModel || prev.vehicleModel,
              approvedVehicleId: draft.approvedVehicleId || prev.approvedVehicleId,
              vehicleMake: draft.vehicleMake || prev.vehicleMake,
              vehicleOrigin: draft.vehicleOrigin || prev.vehicleOrigin,
              licenseNumber: draft.licenseNumber || prev.licenseNumber,
              plateNumber: draft.plateNumber || prev.plateNumber,
              registrationStatus: draft.submitted ? 'submitted' : prev.registrationStatus,
            }));
          }
          setUserRole('driver');
          setActiveSection('driver');
          intendedSectionRef.current = 'driver';
          window.history.replaceState(null, '', '/driver');
        } else {
          if (!draft.customerCloud) {
            setCustomerProfile((prev) => ({
              ...prev,
              fullName: draft.fullName || prev.fullName,
              phone: draft.phone || prev.phone,
              email: draft.email || prev.email || auth.currentUser?.email || '',
              cnicNumber: draft.cnicNumber || prev.cnicNumber,
              cnicFrontDocId: draft.cnicFrontDocId || prev.cnicFrontDocId,
              cnicBackDocId: draft.cnicBackDocId || prev.cnicBackDocId,
              livePhotoDocId: draft.livePhotoDocId || prev.livePhotoDocId,
              hasPhoto: Boolean(draft.livePhotoDocId || prev.hasPhoto),
              hasCnicFront: Boolean(draft.cnicFrontDocId || prev.hasCnicFront),
              hasCnicBack: Boolean(draft.cnicBackDocId || prev.hasCnicBack),
              status: draft.submitted ? 'pending_approval' : prev.status,
            }));
            setCustomerProfileHydrated(true);
          }
          setUserRole('customer');
          setActiveSection('ride');
          intendedSectionRef.current = 'ride';
          window.history.replaceState(null, '', '/ride');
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
    [userRole]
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
    setIsDriverOnline(false);
    setUserRole('customer');
    setActiveSection('ride');
    intendedSectionRef.current = 'ride';
    coldAutoEvaluatedUidRef.current = null;
    setGateCleared(false);
    setIsAdminSession(false);
    setAuthSelectedRole(null);
    setAuthGateStep('role');
    setInitialGateRejectionReason(null);
    setCustomerProfile(DEFAULT_CUSTOMER_PROFILE);
    setDriverProfile(DEFAULT_DRIVER_PROFILE);
    await signOutFirebase().catch(() => {});
    window.history.replaceState(null, '', '/login');
    setAuthRedirectNotice('You have been signed out.');
    showNotice('Signed out');
  }, [showNotice, stopWatcher]);

  const handleSelectSection = (section: AppSection) => {
    if (!firebaseUser) {
      intendedSectionRef.current = section;
      setAuthRedirectNotice(`Please choose Driver or Passenger to access ${SECTION_LABELS[section]}.`);
      window.history.replaceState(null, '', '/login');
      setAuthSelectedRole(section === 'driver' ? 'driver' : null);
      setAuthGateStep(section === 'driver' ? 'choice' : 'role');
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
      setSelectedRideTypeKey('economy');
    }
    if (section === 'freight') {
      setVehicleId('freight');
      if (selectedRideTypeKey !== 'courier') {
        setSelectedRideTypeKey('freight');
      }
    }
    if (section === 'intercity') {
      setVehicleId('intercity');
      setSelectedRideTypeKey('intercity');
    }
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
        fareBreakdown: {
          currency: fareEstimate.currency,
          distanceKm: fareEstimate.distanceKm,
          durationMin: fareEstimate.durationMin,
          baseFare: fareEstimate.baseFare,
          perKmRate: fareEstimate.perKmRate,
          perMinRate: fareEstimate.perMinRate,
          minFare: fareEstimate.minFare,
          distanceCharge: fareEstimate.distanceCharge,
          timeCharge: fareEstimate.timeCharge,
          extrasCharge: fareEstimate.extrasCharge,
          rawMeteredFare: fareEstimate.rawMeteredFare,
          minFareApplied: fareEstimate.minFareApplied,
          baseSubtotal: fareEstimate.baseSubtotal,
          surgeMultiplierApplied: fareEstimate.surgeMultiplierApplied,
          surgeFlatApplied: fareEstimate.surgeFlatApplied,
          zoneFlatApplied: fareEstimate.zoneFlatApplied,
          promoDiscountApplied: fareEstimate.promoDiscountApplied,
          subtotal: fareEstimate.subtotal,
          taxPercent: fareEstimate.taxPercent,
          tax: fareEstimate.tax,
        companyCutPercent: fareEstimate.commissionPercent,
          total: fareEstimate.total,
        },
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
      fareEstimate,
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
    if (!firebaseUser || !gateCleared) {
      intendedSectionRef.current = activeSection;
      setAuthRedirectNotice('Please sign in or register before booking a ride.');
      window.history.replaceState(null, '', '/login');
      setAuthSelectedRole('customer');
      setAuthGateStep('choice');
      return;
    }
    if (!isAdminSession && customerProfile.status !== 'verified') {
      if (customerProfile.status === 'pending_approval') {
        showNotice(
          'Your Passenger account is pending Admin approval. You can browse the app, and ride booking unlocks once approved.'
        );
        return;
      }
      if (customerProfile.status === 'rejected') {
        showNotice(
          customerProfile.rejectionReason
            ? `Registration rejected: ${customerProfile.rejectionReason}`
            : 'Your Passenger registration needs updates before booking a ride.'
        );
        openRegistrationGate('customer', customerProfile.rejectionReason || null);
        return;
      }
      showNotice('Please complete Passenger registration (CNIC & live photo) before booking a ride.');
      openRegistrationGate('customer');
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

    const minFloor =
      getCategoryFareFloor(effectiveCategory) ||
      getCategoryFareFloor(getFallbackRideCategory(effectiveCategory.key)) ||
      250;
    const validatedOfferedFare = Math.max(minFloor, Math.round(Number(offeredFare) || 0));
    if (offeredFare < minFloor) {
      setOfferedFare(minFloor);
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
        offeredFare: validatedOfferedFare,
        agreedFare: validatedOfferedFare,
        paymentMethod,
        status: 'bidding',
        note:
          effectiveVehicleId === 'freight'
            ? `${cargoType} · ${cargoWeightKg} kg · ${helpersCount} helper${rideNote.trim() ? ` · ${rideNote.trim()}` : ''}`
            : rideNote.trim() || undefined,
      });
      setCurrentBookingId(bookingId);
      showNotice(`Live request sent (${formatINR(validatedOfferedFare)}) — visible to drivers & Admin`);
    } catch {
      showNotice('Could not reach live Firestore — please retry');
    }
  };

  const handleBoostOffer = (delta: number) => {
    const minFloor =
      getCategoryFareFloor(effectiveCategory) ||
      getCategoryFareFloor(getFallbackRideCategory(effectiveCategory.key)) ||
      250;
    const nextFare = Math.max(minFloor, offeredFare + delta);
    setOfferedFare(nextFare);
    if (currentBookingId) {
      updateCloudBooking(currentBookingId, { offeredFare: nextFare }).catch(() => {});
    }
    showNotice(`Offer raised to ${formatINR(nextFare)}`);
  };

  const handleCounterDriverOffer = (offerId: string, counterFare: number) => {
    const minFloor =
      getCategoryFareFloor(effectiveCategory) ||
      getCategoryFareFloor(getFallbackRideCategory(effectiveCategory.key)) ||
      250;
    const safeCounterFare = Math.max(minFloor, counterFare);
    setDriverOffers((prev) =>
      prev.map((o) =>
        o.id === offerId ? { ...o, status: 'countered', userCounterFare: safeCounterFare } : o
      )
    );
    if (currentBookingId) {
      updateRideOfferStatus(currentBookingId, offerId, {
        status: 'countered',
        userCounterFare: safeCounterFare,
      }).catch(() => {});
    }
    showNotice(`Counter-offer of ${formatINR(safeCounterFare)} sent to driver.`);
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

    if (activeRide.fareBreakdown) {
      const snapshot = activeRide.fareBreakdown;
      setCompletedFareBreakdowns((prev) => ({
        ...prev,
        [rideId]: snapshot,
      }));
    }

    setCurrentBookingId(null);
    setActiveRide(null);
    setBookingStage('draft');
    setRideNote('');
    showNotice('Trip saved to live Firestore history');
  };

  const checkDriverCanAcceptRide = (): boolean => {
    if (!driverReadiness.canGoOnline) {
      setDriverSubView('home');
      setChecklistHighlightNonce((n) => n + 1);
      if (driverProfile.registrationStatus === 'submitted') {
        showNotice('Driver verification pending review — accepting rides unlocks after Admin approval.');
      } else if (driverProfile.registrationStatus === 'rejected') {
        showNotice('Driver registration rejected — update & resubmit your KYC documents first.');
      } else if (driverProfile.registrationStatus !== 'verified') {
        showNotice('Complete driver registration (CNIC & live photo) before accepting rides.');
      } else {
        showNotice('Complete your Driver Readiness checklist (Vehicle & Location) before accepting rides.');
      }
      return false;
    }
    if (!driverWalletLoaded) {
      showNotice('Loading live wallet balance — please wait a moment.');
      return false;
    }
    if (driverWalletBalance <= 0) {
      showNotice(
        driverWalletBalance < 0
          ? `Pending commission due (${formatINR(Math.abs(driverWalletBalance))}) — top up your wallet to accept rides.`
          : 'Top up your wallet to accept rides.'
      );
      setDriverSubView('wallet');
      return false;
    }
    return true;
  };

  const handleAcceptIntercityLead = (_title: string, _fare: number): boolean => {
    return checkDriverCanAcceptRide();
  };

  const handleDriverClaimFare = async (reqId: string, fare: number) => {
    if (!firebaseUser || !gateCleared) {
      intendedSectionRef.current = 'driver';
      setAuthRedirectNotice('Please sign in or register to accept ride requests.');
      window.history.replaceState(null, '', '/login');
      setAuthSelectedRole('driver');
      setAuthGateStep('choice');
      return;
    }
    if (!checkDriverCanAcceptRide()) return;

    const req = driverRequests.find((r) => r.id === reqId);
    if (
      req &&
      req.status === 'open' &&
      req.vehicleId !== 'intercity' &&
      req.pickupAwayKm > 3
    ) {
      showNotice(`Ye City Ride ${req.pickupAwayKm} km door hai — 3 km range se bahar hai.`);
      return;
    }

    const driverDisplayName = driverProfile.fullName || firebaseUser.displayName || 'Driver';
    setLocalDriverOverrides((prev) => ({
      ...prev,
      [reqId]: {
        status: 'accepted',
        tripPhase: 'to_pickup',
        myBidFare: fare,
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
      showNotice(`Ride accepted for ${formatINR(fare)}`);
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

  const handleCompleteDriverTrip = async (reqId: string) => {
    // NEVER block completing a ride already in progress due to low wallet balance.
    if (settlingRideIdsRef.current.has(reqId)) return;
    const trip = driverRequests.find((r) => r.id === reqId);
    if (!trip) return;

    settlingRideIdsRef.current.add(reqId);
    try {
      const nowTs = Date.now();
      const grossFare = trip.myBidFare ?? trip.offeredFare;
      const autoOn = adminSettings.autoDeductCommission !== false;
      const commissionPct = Math.max(0, Math.min(50, platformSettings.commissionPercent));
      const praPct = Math.max(0, Math.min(50, platformSettings.taxPercent));
      const whtPct = 0;
      const fedPct = 0;
      const routeTitle = `${trip.pickupName} → ${trip.dropName}`;
      const ledgerSource: CompanyLedgerEntry['source'] =
        trip.vehicleId === 'intercity' ? 'intercity' : 'city_ride';

      // Idempotent Firestore transaction keyed by rideId + driver uid
      const settlement = await settleDriverRideCommissionAndTax({
        rideId: trip.id,
        fare: grossFare,
        commissionPct,
        taxPct: praPct,
        autoCommission: autoOn,
        routeTitle,
        driverName: driverProfile.fullName || 'Driver',
        source: ledgerSource,
      });

      updateCloudBooking(reqId, { status: 'completed', tripPhase: 'done' }).catch(() => {});

      if (settlement.alreadySettled) {
        showNotice('Ride already settled — no duplicate deduction made.');
        return;
      }

      const companyCommission = settlement.commissionAmount;
      const praTaxAmount = settlement.taxAmount;
      const totalGovtTax = settlement.taxAmount;
      const driverNetEarning = Math.max(0, grossFare - companyCommission - totalGovtTax);

      const nextCompanyTotal = companyBalance + companyCommission;
      const nextGovTaxTotal = govTaxBalance + totalGovtTax;

      if (companyCommission > 0) {
        setCompanyBalance(nextCompanyTotal);
        setCompanyLedger((prev) => [
          {
            id: settlement.commTxId,
            title: routeTitle,
            driverName: driverProfile.fullName || 'Driver',
            grossFare,
            commissionPct,
            commissionAmount: companyCommission,
            source: ledgerSource,
            date: 'Today',
            timestamp: nowTs,
          },
          ...prev,
        ]);
      }

      if (totalGovtTax > 0) {
        setGovTaxBalance(nextGovTaxTotal);
        setGovTaxLedger((prev) => [
          {
            id: settlement.taxTxId,
            title: routeTitle,
            driverName: driverProfile.fullName || 'Driver',
            grossFare,
            praTaxPct: praPct,
            praTaxAmount,
            whtTaxPct: whtPct,
            whtTaxAmount: 0,
            fedTaxPct: fedPct,
            fedTaxAmount: 0,
            totalTaxAmount: totalGovtTax,
            source: ledgerSource,
            date: 'Today',
            timestamp: nowTs,
          },
          ...prev,
        ]);
      }

      setDriverWalletBalance(settlement.balanceAfter);
      setDriverEarnings((e) => e + driverNetEarning);
      setDriverTrips((t) => t + 1);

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
        whtTaxAmount: 0,
        fedTaxPct: fedPct,
        fedTaxAmount: 0,
        totalGovtTax,
        driverNetEarning,
        companyKhataTotal: nextCompanyTotal,
        govTaxKhataTotal: nextGovTaxTotal,
        completedAt: nowTs,
      });

      const shortfallMsg =
        settlement.balanceAfter < 0
          ? ` Pending commission due: ${formatINR(Math.abs(settlement.balanceAfter))} (settles first on top-up).`
          : ` Balance: ${formatINR(settlement.balanceAfter)}.`;
      showNotice(
        `Ride complete! Deducted commission ${formatINR(companyCommission)} & tax ${formatINR(totalGovtTax)}.${shortfallMsg}`
      );
    } catch {
      showNotice('Could not settle ride deductions on Firestore — please check connection and retry.');
    } finally {
      settlingRideIdsRef.current.delete(reqId);
    }
  };

  const handleRefreshDriverRequests = () => {
    setDeclinedRequestIds([]);
    showNotice('Live requests refreshed from Firestore');
  };

  const handleToggleDriverOnline = useCallback(() => {
    const next = !isDriverOnline;
    if (next) {
      if (!driverReadiness.canGoOnline) {
        showNotice(
          'Online is blocked until documents clear. Please complete documents via menu > Online Register.'
        );
        return;
      }
    }
    setIsDriverOnline(next);
    if (auth.currentUser) {
      const nextCity =
        sanitizeLocationLabel(
          driverReadiness.resolvedCityLabel.replace(/,\s*Punjab$/i, ''),
          userLocation ?? driverProfile
        ) ||
        driverProfile.city ||
        'Arifwala';
      // Omit walletBalance so toggling online never overwrites live Firestore balance
      syncDriverProfileToCloud(
        { ...driverProfile, city: nextCity },
        {
          isOnline: next,
          lat: userLocation?.lat ?? driverProfile.lat,
          lng: userLocation?.lng ?? driverProfile.lng,
        }
      ).catch(() => {});
    }
  }, [
    isDriverOnline,
    driverReadiness.canGoOnline,
    driverReadiness.resolvedCityLabel,
    driverProfile,
    userLocation,
    showNotice,
  ]);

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

    const nextVid = ride.vehicleId === 'intercity' ? 'mini' : ride.vehicleId;
    setVehicleId(nextVid);
    setSelectedRideTypeKey(getDefaultCategoryKeyForVehicleId(nextVid));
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

  const handleSubmitWalletTopUpRequest = async (input: DriverTopUpRequestInput) => {
    await submitWalletTopUpRequest(input);
    showNotice('Request recorded — pending verification, balance unchanged.');
  };

  const handleWithdrawDriverWallet = (amount: number, methodLabel: string) => {
    if (amount > driverWalletBalance) {
      showNotice('Insufficient wallet balance for this payout request.');
      return;
    }
    if (auth.currentUser) {
      recordCloudWalletTransaction({
        title: `Payout Request · ${methodLabel} (Pending verification)`,
        amount: -amount,
        type: 'payout',
        status: 'pending_verification',
      }).catch(() => {});
    }
    showNotice(`Payout request of ${formatINR(amount)} recorded for ${methodLabel} — pending verification.`);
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
        isAuthenticated={Boolean(firebaseUser) && gateCleared}
        fallback={
          <AuthGateScreen
            step={authGateStep}
            onChangeStep={handleChangeAuthGateStep}
            selectedRole={authSelectedRole}
            onSelectRole={(role) => {
              setAuthSelectedRole(role);
              if (role) {
                setUserRole(role);
                intendedSectionRef.current = role === 'driver' ? 'driver' : 'ride';
              }
            }}
            firebaseUser={firebaseUser}
            redirectNotice={authRedirectNotice}
            initialRejectionReason={initialGateRejectionReason}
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
            {(userRole !== 'driver' && activeSection !== 'ride' && activeSection !== 'intercity' && activeSection !== 'freight' && activeSection !== 'driver') && (<div className="sticky top-0 z-[90] bg-white/95 px-3 py-2 shadow-sm backdrop-blur"><button type="button" onClick={() => { setAccountTabOpen(null); handleSelectSection('ride'); }} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-lg font-black text-white shadow-lg active:scale-95">← Wapas / Back</button></div>)} <TopBar
              userRole={userRole}
              activeSection={activeSection}
              onSelectSection={handleSelectSection}
              onOpenDrawer={() => setIsDrawerOpen(true)}
              onPrimaryAction={handlePrimaryHeaderAction}
              onOpenTafseel={() => setShowTafseelModal(true)}
              hasActiveRide={userRole === 'customer' && Boolean(activeRide)}
              isDriverOnline={isDriverOnline} logoUrl={platformSettings?.logoUrl} appVersion={platformSettings?.appVersion}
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
                onOpenLiveLocator={handleDriverLiveLocator}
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
                driverProfile={driverProfile}
                themeMode={driverThemeMode}
                resolvedDark={isDriverDarkActive}
                onChangeThemeMode={setDriverThemeMode}
                onOpenDriverSettings={() => setShowDriverSettingsModal(true)}
                authEmail={firebaseUser?.email}
                onSignOut={handleSignOut}
                onNotify={showNotice}
                onOpenSupport={() => setSupportChatOpen(true)}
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
                  openRegistrationGate('customer', customerProfile.rejectionReason || null);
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
                    setSelectedRideTypeKey(tier === 'economy' ? 'economy' : 'comfort');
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
                effectiveCategories={effectiveCategories}
                onOpenSupport={() => setSupportChatOpen(true)}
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
          currentCityLabel={
            sanitizeLocationLabel(
              selectedAreaLabel ||
                (userRole === 'driver'
                  ? driverReadiness.resolvedCityLabel.replace(/,\s*Punjab$/i, '') || driverProfile.city
                  : city.name),
              userLocation ?? driverProfile
            ) || 'Arifwala'
          }
          isDriverMode={userRole === 'driver'}
          onViewAllPakistan={() => {
            setActivePresetId('pakistan');
            setSelectedAreaLabel('Punjab');
            setFollowDevice(false);
            setFocusCamera({
              center: { lat: 31.1704, lng: 72.7097 },
              zoom: 7,
              key: `all_punjab_${Date.now()}`,
            });
            showNotice('Punjab Map View (Drivers & Passengers)');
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
              setManualDriverCity(entry.name);
              const nextDrv = {
                ...driverProfile,
                city: entry.name,
                lat: entry.lat,
                lng: entry.lng,
              };
              setDriverProfile(nextDrv);
              if (auth.currentUser) {
                syncDriverProfileToCloud(nextDrv, { lat: entry.lat, lng: entry.lng }).catch(() => {});
              }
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
              setManualDriverCity(place.name);
              const nextDrv = {
                ...driverProfile,
                city: place.name,
                lat: place.lat,
                lng: place.lng,
              };
              setDriverProfile(nextDrv);
              if (auth.currentUser) {
                syncDriverProfileToCloud(nextDrv, { lat: place.lat, lng: place.lng }).catch(() => {});
              }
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
          onOpenSupport={userRole === 'driver' ? undefined : () => setSupportChatOpen(true)}
        />

        <DriverSettingsModal
          open={showDriverSettingsModal}
          onClose={() => setShowDriverSettingsModal(false)}
          themeMode={driverThemeMode}
          onChangeThemeMode={setDriverThemeMode}
          onNotify={showNotice}
          effectiveCategories={effectiveCategories}
        />

        <main
          ref={customerMainRef}
          className={
            userRole === 'customer'
              ? 'flex flex-1 flex-col overflow-y-auto bg-[#F4F6F8] dark:bg-black lg:grid lg:grid-cols-[minmax(0,600px)_360px] lg:justify-center lg:gap-6 lg:overflow-hidden lg:px-6 lg:py-5'
              : userRole === 'driver' && driverSubView === 'demand'
              ? 'flex flex-1 flex-col overflow-hidden bg-[#161816]'
              : 'flex flex-1 flex-col overflow-y-auto bg-[#F4F6F8] dark:bg-black lg:px-6 lg:py-5'
          }
        >
          {userRole === 'customer' && (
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
          )}

          <section
            aria-label={userRole === 'driver' ? 'Driver workspace' : 'Booking controls'}
            className={
              userRole === 'customer'
                ? isCustomerHomeSheetView
                  ? 'panel-scroll order-2 relative z-10 -mt-4 flex-1 bg-transparent px-0 pb-6 lg:mt-0 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
                  : 'panel-scroll order-2 flex-1 bg-[#F4F6F8] px-4 pt-3 pb-6 transition-colors dark:bg-black lg:order-1 lg:h-full lg:overflow-y-auto lg:p-0 lg:pr-1'
                : userRole === 'driver' && driverSubView === 'demand'
                ? 'order-2 flex-1 flex flex-col p-0 pb-14 h-[calc(100vh-56px)] overflow-hidden bg-[#161816]'
                : 'panel-scroll order-2 flex-1 bg-[#F4F6F8] px-4 pt-3 pb-24 transition-colors dark:bg-black lg:h-full lg:overflow-y-auto lg:p-0'
            }
          >
            <div className={userRole === 'customer' ? 'mx-auto w-full max-w-xl' : userRole === 'driver' && driverSubView === 'demand' ? 'h-full w-full flex-1 flex flex-col' : 'mx-auto w-full max-w-2xl'}>
            {!isOnline ? (
              <NoInternetScreen onRetry={() => window.location.reload()} />
            ) : userRole === 'driver' ? (
              <DriverModePanel
                isOnline={isDriverOnline}
                onToggleOnline={handleToggleDriverOnline}
                requests={driverRequests}
                cityName={
                  sanitizeLocationLabel(
                    driverReadiness.resolvedCityLabel.replace(/,\s*Punjab$/i, ''),
                    userLocation ?? driverProfile
                  ) || 'Arifwala'
                }
                todayEarnings={driverEarnings}
                todayTrips={driverTrips}
                walletBalance={driverWalletBalance}
                walletLoaded={driverWalletLoaded}
                readiness={driverReadiness}
                highlightChecklistNonce={checklistHighlightNonce}
                onRequestLocation={handleDriverLiveLocator}
                companyBalance={companyBalance}
                govTaxBalance={govTaxBalance}
                commissionPct={platformSettings.commissionPercent}
                totalTaxPct={Math.max(0, platformSettings.taxPercent)}
                autoDeductCommission={adminSettings.autoDeductCommission !== false}
                transactions={transactions}
                bankConfig={driverBankConfig}
                bankConfigLoaded={driverBankConfigLoaded}
                bankConfigError={driverBankConfigError}
                walletProviderDetails={walletProviderDetails}
                walletProviderDetailsLoaded={walletProviderDetailsLoaded}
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
                onSubmitTopUpRequest={handleSubmitWalletTopUpRequest}
                onWithdrawWallet={handleWithdrawDriverWallet}
                onNotify={showNotice}
                activeView={driverSubView}
                onChangeView={setDriverSubView}
                hubOpen={driverHubOpen}
                onChangeHubOpen={setDriverHubOpen}
                paymentOpen={driverPaymentOpen}
                onChangePaymentOpen={setDriverPaymentOpen}
                onOpenDriverMenu={() => setIsDrawerOpen(true)}
                userLocation={userLocation}
                effectiveCategories={effectiveCategories}
                openTopUpNonce={driverTopUpNonce}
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
                onOpenSupport={() => setSupportChatOpen(true)}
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
                  rides={rideHistory.map((r) =>
                    r.fareBreakdown || !completedFareBreakdowns[r.id]
                      ? r
                      : { ...r, fareBreakdown: completedFareBreakdowns[r.id] }
                  )}
                  savedPlaces={savedPlaces}
                  city={city}
                  walletBalance={walletBalance}
                  transactions={transactions}
                  initialTab={historyTab}
                  isAuthenticated={Boolean(authReady && firebaseUser && firebaseUser.emailVerified)}
                  bankConfig={driverBankConfig}
                  bankConfigLoaded={driverBankConfigLoaded}
                  bankConfigError={driverBankConfigError}
                  walletProviderDetails={walletProviderDetails}
                  walletProviderDetailsLoaded={walletProviderDetailsLoaded}
                  onRebookRide={handleRebookRide}
                  onUseSavedPlace={handleUseSavedPlace}
                  onAddSavedPlace={handleAddSavedPlace}
                  onRemoveSavedPlace={handleRemoveSavedPlace}
                  onSubmitTopUpRequest={handleSubmitWalletTopUpRequest}
                  onNotify={showNotice}
                  effectiveCategories={effectiveCategories}
                />
              </div>
            ) : activeRide && bookingStage === 'active' ? (
              <ActiveRidePanel
                ride={activeRide}
                categoryMeta={
                  effectiveCategories.find(
                    (c) =>
                      c.storageVehicleId === activeRide.vehicleId &&
                      (activeRide.vehicleId !== 'sedan' || c.key === effectiveCategory.key)
                  ) ?? effectiveCategories.find((c) => c.storageVehicleId === activeRide.vehicleId)
                }
                onAdvanceStep={handleAdvanceStep}
                onSendMessage={handleSendMessage}
                onCancelRide={handleCancelActiveRide}
                onCompleteWithRating={handleCompleteWithRating}
                cancellationFee={platformSettings.cancellationFee}
              />
            ) : bookingStage === 'bidding' ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <VehicleImage
                        categoryKey={effectiveCategory.key}
                        vehicleId={effectiveVehicleId}
                        label={effectiveCategory.nameEn}
                        imageKey={effectiveCategory.imageKey}
                        approvedVehicleId={effectiveCategory.approvedVehicleId}
                        vehicleMake={effectiveCategory.vehicleMake}
                        vehicleModel={effectiveCategory.vehicleModel}
                        vehicleImage={effectiveCategory.vehicleImage}
                        className="h-11 w-16 shrink-0 rounded-xl border border-slate-200 bg-[#161920]"
                      />
                      <div className="min-w-0">
                        <h1 className="font-display text-lg font-bold text-slate-900">
                          Choose your driver
                        </h1>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {effectiveCategory.nameEn}
                          {(() => {
                            const bidDisplay = getCategoryVehicleDisplay({
                              categoryKey: effectiveCategory.key,
                              vehicleId: effectiveVehicleId,
                              label: effectiveCategory.nameEn,
                              imageKey: effectiveCategory.imageKey,
                              approvedVehicleId: effectiveCategory.approvedVehicleId,
                              vehicleMake: effectiveCategory.vehicleMake,
                              vehicleModel: effectiveCategory.vehicleModel,
                              vehicleImage: effectiveCategory.vehicleImage,
                            });
                            return bidDisplay.isCustomAdminVehicle
                              ? ` (${bidDisplay.vehicleName})`
                              : '';
                          })()}{' '}
                          · {pickup.name} →{' '}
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
                        minFareFloor={currentCategoryFloor}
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
              <div className="space-y-3">
                {!isAdminSession && customerProfileHydrated && customerProfile.status !== 'verified' && (
                  <div
                    role="status"
                    className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-3 shadow-sm ${
                      customerProfile.status === 'rejected'
                        ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100'
                        : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          customerProfile.status === 'rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      />
                      <div className="min-w-0 text-xs">
                        <div className="font-bold">
                          {customerProfile.status === 'rejected'
                            ? 'Passenger Verification Rejected'
                            : customerProfile.status === 'pending_approval'
                            ? 'Verification Pending Admin Review'
                            : 'Complete Passenger Registration to Book Rides'}
                        </div>
                        <div className="mt-0.5 text-[11px] opacity-85">
                          {customerProfile.status === 'rejected'
                            ? customerProfile.rejectionReason
                              ? `Reason: ${customerProfile.rejectionReason}`
                              : 'Please update your CNIC and live photo to book rides.'
                            : customerProfile.status === 'pending_approval'
                            ? 'You can browse routes & fares now. Booking rides unlocks once Admin approves your CNIC & live photo.'
                            : 'Upload CNIC front/back and live camera photo to unlock ride booking.'}
                        </div>
                      </div>
                    </div>
                    {customerProfile.status !== 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() =>
                          openRegistrationGate('customer', customerProfile.rejectionReason || null)
                        }
                        className={`min-h-[34px] shrink-0 rounded-xl px-3 text-[11px] font-bold cursor-pointer ${
                          customerProfile.status === 'rejected'
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        {customerProfile.status === 'rejected'
                          ? 'Update & Resubmit'
                          : 'Complete Registration'}
                      </button>
                    )}
                  </div>
                )}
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
                selectedCategoryKey={effectiveCategory.key}
                onSelectCategoryKey={setSelectedRideTypeKey}
                fareEstimate={fareEstimate}
                categoryEstimatedTotals={categoryEstimatedTotals}
                platformSettings={platformSettings}
                faresLoading={Boolean(authReady && firebaseUser && !rideTypesLoaded)}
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
              </div>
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
            onTopUp={() => {
              setDriverHubOpen(null);
              setDriverPaymentOpen(null);
              setDriverTopUpNonce((n) => n + 1);
              setDriverSubView('wallet');
            }}
          />
        )}
      </>
    )}
    <SupportChatModal
          open={supportChatOpen}
          onClose={() => setSupportChatOpen(false)}
          userRole={userRole}
          userName={
            userRole === 'driver'
              ? driverProfile.fullName || firebaseUser?.displayName || 'Driver'
              : customerProfile.fullName || firebaseUser?.displayName || 'Customer'
          }
          userEmail={
            userRole === 'driver'
              ? firebaseUser?.email || ''
              : customerProfile.email || firebaseUser?.email || ''
          }
          firebaseUid={firebaseUser?.uid}
          emailVerified={firebaseUser?.emailVerified}
          onNotify={showNotice}
        />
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
