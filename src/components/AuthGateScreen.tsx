import { FormEvent, useCallback, useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Car,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { CustomerProfile, DriverRegistrationData, UserRole, VehicleId } from '../types/ride';
import { auth, signInWithGoogle, signOutFirebase } from '../lib/firebase';
import {
  type IdentityDocType,
  type IdentityDocumentRecord,
  checkIsAdminUser,
  fetchMyCustomerProfile,
  fetchMyDriverProfile,
  fetchMyIdentityDocuments,
  syncCustomerProfileToCloud,
  syncDriverProfileToCloud,
  syncUserToCloud,
  uploadIdentityDocument,
} from '../lib/firestoreService';
import {
  CustomerSignupValidationErrors,
  formatCnicInput,
  hasValidationErrors,
  isValidCnic,
  isValidGmail,
  isValidPakistanMobile,
  normalizeCnic,
  normalizePakistanMobile,
} from '../utils/customerPolicy';
import {
  VehicleOrigin,
  findApprovedVehicleByMakeModel,
  formatApprovedVehicleName,
} from '../data/approvedVehicles';
import { ApprovedVehiclePicker } from './ApprovedVehiclePicker';
import { CustomerLivePhotoCapture } from './CustomerLivePhotoCapture';
import { CustomerCnicImagesCapture } from './CustomerCnicImagesCapture';
import { ServerStatusBadge } from './ServerStatusBadge';

export type AuthGateMode = 'login' | 'register';
export type AuthGateStep = 'role' | 'choice' | 'login' | 'register';

export interface RegistrationDraft {
  role: UserRole;
  fullName: string;
  phone: string;
  city: string;
  cnicNumber?: string;
  email?: string;
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  cnicFrontDocId?: string;
  cnicBackDocId?: string;
  livePhotoDocId?: string;
  vehicleType?: VehicleId;
  vehicleModel?: string;
  approvedVehicleId?: string;
  vehicleMake?: string;
  vehicleOrigin?: VehicleOrigin;
  licenseNumber?: string;
  plateNumber?: string;
  submitted?: boolean;
  isAdmin?: boolean;
  outcome?: 'admin' | 'home' | 'registered';
  customerCloud?: Partial<CustomerProfile> | null;
  driverCloud?: Partial<DriverRegistrationData> | null;
}

interface AuthGateScreenProps {
  step: AuthGateStep;
  onChangeStep: (step: AuthGateStep) => void;
  selectedRole: UserRole | null;
  onSelectRole: (role: UserRole | null) => void;
  firebaseUser?: FirebaseUser | null;
  redirectNotice?: string | null;
  initialRejectionReason?: string | null;
  onAuthenticated: (result?: RegistrationDraft) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

interface RoleMismatchState {
  chosenRole: UserRole;
  existingRole: UserRole;
  existingStatus: string;
  customerCloud: Partial<CustomerProfile> | null;
  driverCloud: Partial<DriverRegistrationData> | null;
}

const POPULAR_CITIES = [
  'Arifwala',
  'Pakpattan',
  'Sahiwal',
  'Lahore',
  'Islamabad',
  'Karachi',
  'Multan',
  'Faisalabad',
];

function formatRoleLabel(role: UserRole): string {
  return role === 'driver' ? 'Driver' : 'Passenger';
}

function getAuthErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Google Sign-In could not be completed.';
  if (msg.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing. Please try again.';
  }
  if (msg.includes('popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Please allow popups and retry.';
  }
  if (msg.includes('network-request-failed')) {
    return 'Network error during sign-in. Check your internet connection and retry.';
  }
  if (msg.includes('unauthorized-domain')) {
    return 'This domain is not authorized in Firebase Authentication settings.';
  }
  return msg;
}

function isCustomerProfileRegistered(p: Partial<CustomerProfile> | null): boolean {
  if (!p) return false;
  return Boolean(p.status && p.status !== 'unregistered');
}

function isDriverProfileRegistered(p: Partial<DriverRegistrationData> | null): boolean {
  if (!p) return false;
  if (p.registrationStatus === 'verified' || p.registrationStatus === 'submitted') return true;
  return Boolean(p.fullName && p.phone);
}

function isCustomerRegistrationComplete(
  p: Partial<CustomerProfile> | null,
  hasAllDocs: boolean
): boolean {
  if (!p) return false;
  if (p.status === 'verified') return true;
  if (p.status === 'rejected' || p.status === 'unregistered') return false;
  const fieldsOk =
    Boolean(p.fullName && p.fullName.trim().length >= 3) &&
    Boolean(p.phone && isValidPakistanMobile(p.phone)) &&
    Boolean(p.email && isValidGmail(p.email)) &&
    Boolean(p.cnicNumber && isValidCnic(p.cnicNumber));
  const docsOk =
    hasAllDocs || Boolean(p.hasPhoto && p.hasCnicFront && p.hasCnicBack);
  return fieldsOk && docsOk;
}

function isDriverRegistrationComplete(
  p: Partial<DriverRegistrationData> | null,
  hasAllDocs: boolean
): boolean {
  if (!p) return false;
  if (p.registrationStatus === 'verified') return true;
  if (p.registrationStatus === 'rejected' || p.registrationStatus === 'draft') return false;
  const fieldsOk =
    Boolean(p.fullName && p.fullName.trim().length >= 3) &&
    Boolean(p.phone && isValidPakistanMobile(p.phone)) &&
    Boolean(p.cnicNumber && isValidCnic(p.cnicNumber));
  const docsOk =
    hasAllDocs || Boolean(p.hasPhoto && p.hasCnicFront && p.hasCnicBack);
  return fieldsOk && docsOk;
}

export function AuthGateScreen({
  step,
  onChangeStep,
  selectedRole,
  onSelectRole,
  firebaseUser,
  redirectNotice,
  initialRejectionReason,
  onAuthenticated,
  onNotify,
}: AuthGateScreenProps) {
  const [busy, setBusy] = useState(false);
  const [loadingResume, setLoadingResume] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rejectionBanner, setRejectionBanner] = useState<string | null>(
    initialRejectionReason || null
  );
  const [mismatch, setMismatch] = useState<RoleMismatchState | null>(null);

  // Registration form fields (shared for Driver & Passenger)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [cnicNumber, setCnicNumber] = useState('');
  const [gmail, setGmail] = useState('');
  const [livePhotoDataUrl, setLivePhotoDataUrl] = useState<string | undefined>(undefined);
  const [livePhotoConfirmed, setLivePhotoConfirmed] = useState(false);
  const [cnicFrontDataUrl, setCnicFrontDataUrl] = useState<string | undefined>(undefined);
  const [cnicBackDataUrl, setCnicBackDataUrl] = useState<string | undefined>(undefined);
  const [savedDocIds, setSavedDocIds] = useState<{
    cnicFrontDocId?: string;
    cnicBackDocId?: string;
    livePhotoDocId?: string;
  }>({});
  const [fieldErrors, setFieldErrors] = useState<
    CustomerSignupValidationErrors & { vehicleModel?: string }
  >({});

  // Driver-specific onboarding fields
  const [city, setCity] = useState('Arifwala');
  const [vehicleType, setVehicleType] = useState<VehicleId>('mini');
  const [vehicleModel, setVehicleModel] = useState('');
  const [approvedVehicleId, setApprovedVehicleId] = useState<string | undefined>(undefined);
  const [vehicleMake, setVehicleMake] = useState<string | undefined>(undefined);
  const [vehicleOrigin, setVehicleOrigin] = useState<VehicleOrigin | undefined>(undefined);
  const [plateNumber, setPlateNumber] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const [resumeLoadedForUid, setResumeLoadedForUid] = useState<string | null>(null);

  const activeUser = firebaseUser ?? auth.currentUser;
  const boundEmail = (activeUser?.email || '').trim().toLowerCase();

  // Keep bound Gmail synced into form
  useEffect(() => {
    if (boundEmail) {
      setGmail(boundEmail);
    }
  }, [boundEmail]);

  useEffect(() => {
    if (initialRejectionReason) {
      setRejectionBanner(initialRejectionReason);
    }
  }, [initialRejectionReason]);

  const hydrateFormFromCloud = useCallback(
    async (
      role: UserRole,
      opts?: {
        user?: FirebaseUser | null;
        customerCloud?: Partial<CustomerProfile> | null;
        driverCloud?: Partial<DriverRegistrationData> | null;
      }
    ) => {
      const targetUser = opts?.user ?? firebaseUser ?? auth.currentUser;
      if (!targetUser) return;
      setLoadingResume(true);
      try {
        const [custRes, drvRes, idDocs] = await Promise.all([
          opts?.customerCloud !== undefined
            ? Promise.resolve(opts.customerCloud)
            : fetchMyCustomerProfile().catch(() => null),
          opts?.driverCloud !== undefined
            ? Promise.resolve(opts.driverCloud)
            : fetchMyDriverProfile().catch(() => null),
          fetchMyIdentityDocuments().catch(
            (): Partial<Record<IdentityDocType, IdentityDocumentRecord>> => ({})
          ),
        ]);

        const source = role === 'driver' ? drvRes : custRes;
        const other = role === 'driver' ? custRes : drvRes;

        setFullName(
          source?.fullName || other?.fullName || targetUser.displayName || ''
        );
        setPhone(source?.phone || other?.phone || '');
        setCnicNumber(
          formatCnicInput(source?.cnicNumber || other?.cnicNumber || '')
        );
        setGmail((targetUser.email || source?.email || '').toLowerCase());

        if (role === 'driver' && drvRes) {
          if (drvRes.city) setCity(drvRes.city);
          if (drvRes.vehicleType) setVehicleType(drvRes.vehicleType);
          if (drvRes.vehicleModel) setVehicleModel(drvRes.vehicleModel);
          if (drvRes.approvedVehicleId) setApprovedVehicleId(drvRes.approvedVehicleId);
          if (drvRes.vehicleMake) setVehicleMake(drvRes.vehicleMake);
          if (drvRes.vehicleOrigin) setVehicleOrigin(drvRes.vehicleOrigin);
          if (drvRes.plateNumber) setPlateNumber(drvRes.plateNumber);
          if (drvRes.licenseNumber) setLicenseNumber(drvRes.licenseNumber);
          if (drvRes.registrationStatus === 'rejected' && drvRes.rejectionReason) {
            setRejectionBanner(drvRes.rejectionReason);
          } else {
            setRejectionBanner(null);
          }
        } else if (role === 'customer' && custRes) {
          if (custRes.status === 'rejected' && custRes.rejectionReason) {
            setRejectionBanner(custRes.rejectionReason);
          } else {
            setRejectionBanner(null);
          }
        }

        if (idDocs.cnicFront?.dataUrl) {
          setCnicFrontDataUrl(idDocs.cnicFront.dataUrl);
        }
        if (idDocs.cnicBack?.dataUrl) {
          setCnicBackDataUrl(idDocs.cnicBack.dataUrl);
        }
        if (idDocs.livePhoto?.dataUrl) {
          setLivePhotoDataUrl(idDocs.livePhoto.dataUrl);
          setLivePhotoConfirmed(true);
        }
        setSavedDocIds({
          cnicFrontDocId: idDocs.cnicFront?.docId || source?.cnicFrontDocId,
          cnicBackDocId: idDocs.cnicBack?.docId || source?.cnicBackDocId,
          livePhotoDocId: idDocs.livePhoto?.docId || source?.livePhotoDocId,
        });
        setResumeLoadedForUid(`${targetUser.uid}:${role}`);
      } finally {
        setLoadingResume(false);
      }
    },
    [firebaseUser]
  );

  // If user arrives already signed in on register step (e.g., page reload mid-registration or resubmit)
  useEffect(() => {
    if (
      step === 'register' &&
      selectedRole &&
      activeUser &&
      resumeLoadedForUid !== `${activeUser.uid}:${selectedRole}`
    ) {
      void hydrateFormFromCloud(selectedRole, { user: activeUser });
    }
  }, [step, selectedRole, activeUser, resumeLoadedForUid, hydrateFormFromCloud]);

  const handleResetToRoleStep = () => {
    setErrorMsg(null);
    setMismatch(null);
    setFieldErrors({});
    onChangeStep('role');
  };

  const handleChooseRole = (role: UserRole) => {
    setErrorMsg(null);
    setMismatch(null);
    setFieldErrors({});
    setRejectionBanner(null);
    onSelectRole(role);
    onChangeStep('choice');
  };

  const evaluateSignedInAccountForRole = async (
    user: FirebaseUser,
    role: UserRole
  ) => {
    // 1. Admin Gmail always passes through without blocking
    const isAdmin = await checkIsAdminUser(user.uid, user.email, user.emailVerified);
    if (isAdmin) {
      await onAuthenticated({
        role,
        fullName: user.displayName || 'Admin',
        phone: '',
        city: 'Arifwala',
        email: user.email || '',
        isAdmin: true,
        outcome: 'admin',
      });
      onNotify('Admin access verified.');
      return;
    }

    // 2. Load both role profiles & any saved identity docs in parallel
    const [custCloud, drvCloud, idDocs] = await Promise.all([
      fetchMyCustomerProfile().catch(() => null),
      fetchMyDriverProfile().catch(() => null),
      fetchMyIdentityDocuments().catch(
        (): Partial<Record<IdentityDocType, IdentityDocumentRecord>> => ({})
      ),
    ]);

    const hasAllDocs = Boolean(
      idDocs.cnicFront?.dataUrl && idDocs.cnicBack?.dataUrl && idDocs.livePhoto?.dataUrl
    );

    const chosenComplete =
      role === 'driver'
        ? isDriverRegistrationComplete(drvCloud, hasAllDocs)
        : isCustomerRegistrationComplete(custCloud, hasAllDocs);

    const chosenRejected =
      role === 'driver'
        ? drvCloud?.registrationStatus === 'rejected'
        : custCloud?.status === 'rejected';

    const chosenHasPartial =
      role === 'driver'
        ? Boolean(drvCloud && (drvCloud.fullName || drvCloud.phone || drvCloud.cnicNumber))
        : Boolean(
            custCloud &&
              (custCloud.status !== 'unregistered' ||
                Boolean(
                  custCloud.cnicNumber ||
                    custCloud.phone ||
                    custCloud.hasPhoto ||
                    custCloud.hasCnicFront ||
                    custCloud.hasCnicBack
                ))
          );

    // 3. Complete profile for chosen role (verified OR submitted/pending) -> go straight to role home
    if (chosenComplete) {
      await onAuthenticated({
        role,
        fullName:
          (role === 'driver' ? drvCloud?.fullName : custCloud?.fullName) ||
          user.displayName ||
          '',
        phone: (role === 'driver' ? drvCloud?.phone : custCloud?.phone) || '',
        city: (role === 'driver' ? drvCloud?.city : 'Arifwala') || 'Arifwala',
        email: user.email || '',
        outcome: 'home',
        customerCloud: custCloud,
        driverCloud: drvCloud,
      });
      onNotify(`Signed in as ${formatRoleLabel(role)}.`);
      return;
    }

    // 4. Rejected for chosen role -> open Register/Resubmit form with reason & saved fields/images
    if (chosenRejected) {
      await hydrateFormFromCloud(role, {
        user,
        customerCloud: custCloud,
        driverCloud: drvCloud,
      });
      onChangeStep('register');
      onNotify('Your previous registration needs updates. Please review and resubmit.');
      return;
    }

    // 5. Registered only for the OTHER role -> show clear mismatch choice
    const otherRole: UserRole = role === 'driver' ? 'customer' : 'driver';
    const otherRegistered =
      otherRole === 'driver'
        ? isDriverProfileRegistered(drvCloud)
        : isCustomerProfileRegistered(custCloud);

    if (otherRegistered && !chosenHasPartial) {
      const existingStatus =
        otherRole === 'driver'
          ? String(drvCloud?.registrationStatus ?? 'draft')
          : String(custCloud?.status ?? 'pending_approval');
      setMismatch({
        chosenRole: role,
        existingRole: otherRole,
        existingStatus,
        customerCloud: custCloud,
        driverCloud: drvCloud,
      });
      return;
    }

    // 6. Missing or incomplete -> route to Complete Registration with saved fields/images resumed
    await hydrateFormFromCloud(role, {
      user,
      customerCloud: custCloud,
      driverCloud: drvCloud,
    });
    onChangeStep('register');
    onNotify(
      chosenHasPartial
        ? 'Welcome back — complete the missing registration details to continue.'
        : `Please complete your ${formatRoleLabel(role)} registration.`
    );
  };

  const handleLoginWithGmail = async () => {
    if (!selectedRole) return;
    setBusy(true);
    setErrorMsg(null);
    setMismatch(null);
    try {
      const cred = await signInWithGoogle();
      await evaluateSignedInAccountForRole(cred.user, selectedRole);
    } catch (err) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBindGmailForRegistration = async () => {
    if (!selectedRole) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithGoogle();
      setGmail((cred.user.email || '').toLowerCase());
      await hydrateFormFromCloud(selectedRole, { user: cred.user });
      onNotify(`Gmail verified: ${cred.user.email}`);
    } catch (err) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchToOtherRole = async () => {
    if (!mismatch) return;
    const targetRole = mismatch.existingRole;
    setMismatch(null);
    onSelectRole(targetRole);
    await onAuthenticated({
      role: targetRole,
      fullName:
        (targetRole === 'driver'
          ? mismatch.driverCloud?.fullName
          : mismatch.customerCloud?.fullName) ||
        activeUser?.displayName ||
        '',
      phone:
        (targetRole === 'driver'
          ? mismatch.driverCloud?.phone
          : mismatch.customerCloud?.phone) || '',
      city:
        (targetRole === 'driver' ? mismatch.driverCloud?.city : 'Arifwala') ||
        'Arifwala',
      email: activeUser?.email || '',
      outcome: 'home',
      customerCloud: mismatch.customerCloud,
      driverCloud: mismatch.driverCloud,
    });
    onNotify(`Switched to ${formatRoleLabel(targetRole)} mode.`);
  };

  const handleRegisterChosenRoleFromMismatch = async () => {
    if (!mismatch) return;
    const targetRole = mismatch.chosenRole;
    setMismatch(null);
    await hydrateFormFromCloud(targetRole, {
      user: activeUser,
      customerCloud: mismatch.customerCloud,
      driverCloud: mismatch.driverCloud,
    });
    onChangeStep('register');
  };

  const handleSubmitRegistration = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    setErrorMsg(null);

    const user = firebaseUser ?? auth.currentUser;
    if (!user || !user.email) {
      setErrorMsg(
        'Please tap "Continue with Gmail" above first so your email is securely verified and linked.'
      );
      return;
    }

    const lockedEmail = user.email.trim().toLowerCase();
    const errs: CustomerSignupValidationErrors & { vehicleModel?: string } = {};

    const cleanName = fullName.trim();
    if (!cleanName) {
      errs.fullName = 'Full name is required.';
    } else if (cleanName.length < 3) {
      errs.fullName = 'Please enter your full name (at least 3 characters).';
    }

    const cleanPhone = phone.trim();
    if (!cleanPhone) {
      errs.phone = 'Mobile number is required.';
    } else if (!isValidPakistanMobile(cleanPhone)) {
      errs.phone = 'Enter a valid Pakistani mobile number (03xxxxxxxxx or +92 3xxxxxxxxx).';
    }

    if (!isValidGmail(lockedEmail)) {
      errs.email = 'Please sign in with a valid @gmail.com account.';
    }

    const cleanCnic = normalizeCnic(cnicNumber);
    if (!cnicNumber.trim()) {
      errs.cnicNumber = 'CNIC number is required.';
    } else if (!isValidCnic(cleanCnic)) {
      errs.cnicNumber = 'Enter a valid 13-digit CNIC number (with or without dashes).';
    }

    if (!cnicFrontDataUrl) {
      errs.cnicFront = 'Please upload or capture the front side of your CNIC.';
    }
    if (!cnicBackDataUrl) {
      errs.cnicBack = 'Please upload or capture the back side of your CNIC.';
    } else if (cnicFrontDataUrl && cnicFrontDataUrl === cnicBackDataUrl) {
      errs.cnicBack = 'CNIC Front and Back photos must be different images.';
    }

    if (!livePhotoDataUrl) {
      errs.livePhoto = 'Please capture a live camera photo to continue.';
    } else if (!livePhotoConfirmed) {
      errs.livePhoto = 'Please tap "Confirm Photo" after previewing your live selfie.';
    }

    if (selectedRole === 'driver' && !vehicleModel.trim()) {
      errs.vehicleModel = 'Please select your approved vehicle model.';
    }

    setFieldErrors(errs);
    if (hasValidationErrors(errs)) {
      setErrorMsg('Please fix the highlighted required fields before submitting.');
      return;
    }

    const normalizedPhone = normalizePakistanMobile(cleanPhone);

    setBusy(true);
    try {
      // Upload all 3 compressed identity images to restricted Firestore collection
      // identityDocuments/{uid}_{docType} (never stored inside profile docs).
      const [frontRes, backRes, liveRes] = await Promise.all([
        uploadIdentityDocument({
          role: selectedRole,
          docType: 'cnicFront',
          dataUrl: cnicFrontDataUrl!,
        }),
        uploadIdentityDocument({
          role: selectedRole,
          docType: 'cnicBack',
          dataUrl: cnicBackDataUrl!,
        }),
        uploadIdentityDocument({
          role: selectedRole,
          docType: 'livePhoto',
          dataUrl: livePhotoDataUrl!,
        }),
      ]);

      setSavedDocIds({
        cnicFrontDocId: frontRes.docId,
        cnicBackDocId: backRes.docId,
        livePhotoDocId: liveRes.docId,
      });

      if (selectedRole === 'driver') {
        const driverPayload: DriverRegistrationData = {
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          city: city.trim() || 'Arifwala',
          vehicleType,
          vehicleModel: vehicleModel.trim(),
          approvedVehicleId,
          vehicleMake,
          vehicleOrigin,
          plateNumber: plateNumber.trim(),
          cnicNumber: cleanCnic,
          licenseNumber: licenseNumber.trim(),
          documents: {},
          hasPhoto: true,
          hasCnicFront: true,
          hasCnicBack: true,
          cnicFrontDocId: frontRes.docId,
          cnicBackDocId: backRes.docId,
          livePhotoDocId: liveRes.docId,
          registrationStatus: 'submitted',
          rejectionReason: '',
        };
        await syncDriverProfileToCloud(driverPayload, { isOnline: false });
        await syncUserToCloud({
          role: 'driver',
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          city: driverPayload.city,
        }).catch(() => {});

        await onAuthenticated({
          role: 'driver',
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          city: driverPayload.city,
          cnicNumber: cleanCnic,
          cnicFrontDocId: frontRes.docId,
          cnicBackDocId: backRes.docId,
          livePhotoDocId: liveRes.docId,
          vehicleType,
          vehicleModel: vehicleModel.trim(),
          approvedVehicleId,
          vehicleMake,
          vehicleOrigin,
          licenseNumber: licenseNumber.trim(),
          plateNumber: plateNumber.trim(),
          submitted: true,
          outcome: 'registered',
          driverCloud: driverPayload,
        });
        onNotify('Driver registration submitted for Admin review.');
      } else {
        const customerPayload: CustomerProfile = {
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          cnicNumber: cleanCnic,
          hasPhoto: true,
          hasCnicFront: true,
          hasCnicBack: true,
          cnicFrontDocId: frontRes.docId,
          cnicBackDocId: backRes.docId,
          livePhotoDocId: liveRes.docId,
          livePhotoConfirmed: true,
          status: 'pending_approval',
          rejectionReason: '',
        };
        await syncCustomerProfileToCloud(customerPayload);
        await syncUserToCloud({
          role: 'passenger',
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          city: 'Arifwala',
        }).catch(() => {});

        await onAuthenticated({
          role: 'customer',
          fullName: cleanName,
          phone: normalizedPhone,
          email: lockedEmail,
          city: 'Arifwala',
          cnicNumber: cleanCnic,
          cnicFrontDocId: frontRes.docId,
          cnicBackDocId: backRes.docId,
          livePhotoDocId: liveRes.docId,
          submitted: true,
          outcome: 'registered',
          customerCloud: customerPayload,
        });
        onNotify('Passenger registration submitted for Admin review.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not submit registration.';
      if (msg.includes('permission-denied')) {
        setErrorMsg(
          'Permission denied while saving registration. Please verify your Gmail account and retry.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraftAndContinue = async () => {
    if (!selectedRole || !activeUser || !boundEmail) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      let nextFrontId = savedDocIds.cnicFrontDocId;
      let nextBackId = savedDocIds.cnicBackDocId;
      let nextLiveId = savedDocIds.livePhotoDocId;

      if (cnicFrontDataUrl) {
        const r = await uploadIdentityDocument({
          role: selectedRole,
          docType: 'cnicFront',
          dataUrl: cnicFrontDataUrl,
        });
        nextFrontId = r.docId;
      }
      if (cnicBackDataUrl && cnicBackDataUrl !== cnicFrontDataUrl) {
        const r = await uploadIdentityDocument({
          role: selectedRole,
          docType: 'cnicBack',
          dataUrl: cnicBackDataUrl,
        });
        nextBackId = r.docId;
      }
      if (livePhotoDataUrl && livePhotoConfirmed) {
        const r = await uploadIdentityDocument({
          role: selectedRole,
          docType: 'livePhoto',
          dataUrl: livePhotoDataUrl,
        });
        nextLiveId = r.docId;
      }

      if (selectedRole === 'driver') {
        await syncDriverProfileToCloud({
          fullName: fullName.trim() || activeUser.displayName || 'Driver',
          phone: phone.trim() ? normalizePakistanMobile(phone.trim()) : '',
          email: boundEmail,
          city: city.trim() || 'Arifwala',
          vehicleType,
          vehicleModel: vehicleModel.trim(),
          approvedVehicleId,
          vehicleMake,
          vehicleOrigin,
          plateNumber: plateNumber.trim(),
          cnicNumber: cnicNumber.trim() ? normalizeCnic(cnicNumber) : '',
          licenseNumber: licenseNumber.trim(),
          documents: {},
          hasPhoto: Boolean(nextLiveId),
          hasCnicFront: Boolean(nextFrontId),
          hasCnicBack: Boolean(nextBackId),
          cnicFrontDocId: nextFrontId,
          cnicBackDocId: nextBackId,
          livePhotoDocId: nextLiveId,
          registrationStatus: 'draft',
        });
      } else {
        await syncCustomerProfileToCloud({
          fullName: fullName.trim() || activeUser.displayName || 'Passenger',
          phone: phone.trim() ? normalizePakistanMobile(phone.trim()) : '',
          email: boundEmail,
          cnicNumber: cnicNumber.trim() ? normalizeCnic(cnicNumber) : '',
          hasPhoto: Boolean(nextLiveId),
          hasCnicFront: Boolean(nextFrontId),
          hasCnicBack: Boolean(nextBackId),
          cnicFrontDocId: nextFrontId,
          cnicBackDocId: nextBackId,
          livePhotoDocId: nextLiveId,
          livePhotoConfirmed: Boolean(livePhotoDataUrl && livePhotoConfirmed),
          status: 'unregistered',
        });
      }
      setSavedDocIds({
        cnicFrontDocId: nextFrontId,
        cnicBackDocId: nextBackId,
        livePhotoDocId: nextLiveId,
      });
      onNotify('Draft saved. You can sign in later to finish.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save draft.');
    } finally {
      setBusy(false);
    }
  };

  const roleTitle = selectedRole === 'driver' ? 'Driver' : 'Passenger';
  const inputBase =
    'flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:focus-within:border-[#A7F432]';

  // ---------------- STEP 1: ROLE FIRST (Driver / Passenger ONLY) ----------------
  if (step === 'role' || !selectedRole) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F4F6F8] px-4 py-10 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="w-full max-w-md space-y-6 rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-[#0F172A] shadow-lg ring-4 ring-[#A7F432]/30">
              <img
                src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
                alt="Arifwala PK"
                className="h-full w-full scale-110 object-cover"
              />
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-neutral-400">
              BidDrive Ride &amp; Fleet Platform
            </p>
            <div className="mt-3">
              <ServerStatusBadge />
            </div>
          </div>

          {redirectNotice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{redirectNotice}</span>
            </div>
          )}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => handleChooseRole('driver')}
              className="group flex min-h-[76px] w-full items-center justify-between rounded-2xl border-2 border-slate-900 bg-slate-900 px-5 py-4 text-left text-white shadow-md transition-all hover:border-[#A7F432] hover:bg-slate-800 active:scale-[0.99] cursor-pointer dark:border-[#A7F432]/70"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#A7F432] text-slate-950">
                  <Car className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-display text-xl font-extrabold tracking-tight">
                    Driver
                  </div>
                  <div className="text-xs font-medium text-slate-300">
                    Drive &amp; accept ride bids
                  </div>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 text-[#A7F432] transition-transform group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => handleChooseRole('customer')}
              className="group flex min-h-[76px] w-full items-center justify-between rounded-2xl border-2 border-[#01411C]/20 bg-[#A7F432] px-5 py-4 text-left text-slate-950 shadow-md transition-all hover:bg-[#95E31F] active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-[#A7F432]">
                  <User className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-display text-xl font-extrabold tracking-tight">
                    Passenger
                  </div>
                  <div className="text-xs font-semibold text-slate-800">
                    Book city, intercity &amp; courier rides
                  </div>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 text-slate-950 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- SHARED HEADER FOR STEPS 2+ ----------------
  const renderCardHeader = (heading: string, subtitle: string) => (
    <div className="space-y-3 border-b border-slate-200 pb-4 dark:border-neutral-800">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleResetToRoleStep}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Change role
        </button>
        <ServerStatusBadge compact />
      </div>
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
            selectedRole === 'driver'
              ? 'bg-slate-900 text-[#A7F432]'
              : 'bg-[#A7F432] text-slate-950'
          }`}
        >
          {selectedRole === 'driver' ? (
            <Car className="h-5 w-5" />
          ) : (
            <User className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            {heading}
          </h1>
          <p className="text-xs text-slate-500 dark:text-neutral-400">{subtitle}</p>
        </div>
      </div>
    </div>
  );

  // ---------------- STEP 2: LOGIN / REGISTER CHOICE ----------------
  if (step === 'choice') {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F4F6F8] px-4 py-10 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
          {renderCardHeader(
            `${roleTitle} Account`,
            `Choose whether to sign in or register as a ${roleTitle.toLowerCase()}.`
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMismatch(null);
                onChangeStep('login');
              }}
              className="flex min-h-[60px] w-full items-center justify-between rounded-2xl bg-slate-900 px-5 text-left text-white shadow-sm transition-colors hover:bg-slate-800 cursor-pointer dark:bg-neutral-800 dark:hover:bg-neutral-700"
            >
              <div className="flex items-center gap-3">
                <LogIn className="h-5 w-5 text-[#A7F432]" />
                <div>
                  <div className="text-base font-extrabold">Login</div>
                  <div className="text-[11px] text-slate-300">
                    Continue with your existing Gmail account
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#A7F432]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMismatch(null);
                onChangeStep('register');
              }}
              className="flex min-h-[60px] w-full items-center justify-between rounded-2xl bg-[#A7F432] px-5 text-left text-slate-950 shadow-sm transition-colors hover:bg-[#95E31F] cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <UserPlus className="h-5 w-5 text-slate-950" />
                <div>
                  <div className="text-base font-extrabold">Register</div>
                  <div className="text-[11px] font-medium text-slate-800">
                    New {roleTitle.toLowerCase()} account with CNIC &amp; live photo
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-950" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- STEP 3A: LOGIN WITH GMAIL ----------------
  if (step === 'login') {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F4F6F8] px-4 py-10 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
          {renderCardHeader(
            `${roleTitle} Login`,
            `Sign in with Gmail to open your ${roleTitle.toLowerCase()} account.`
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mismatch ? (
            <div className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1 text-xs text-amber-950 dark:text-amber-100">
                  <div className="font-extrabold">
                    Registered as {formatRoleLabel(mismatch.existingRole)}
                  </div>
                  <p>
                    This Gmail account is currently registered as a{' '}
                    <strong>{formatRoleLabel(mismatch.existingRole)}</strong> (status:{' '}
                    <span className="font-mono">{mismatch.existingStatus}</span>), not a{' '}
                    <strong>{formatRoleLabel(mismatch.chosenRole)}</strong>.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleSwitchToOtherRole()}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Switch to {formatRoleLabel(mismatch.existingRole)}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRegisterChosenRoleFromMismatch()}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                >
                  Register as {formatRoleLabel(mismatch.chosenRole)}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void handleLoginWithGmail()}
                disabled={busy}
                className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-2xl border border-slate-300 bg-white px-4 text-sm font-extrabold text-slate-900 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 cursor-pointer dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:hover:bg-neutral-700"
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                ) : (
                  <Mail className="h-5 w-5 text-emerald-700 dark:text-[#A7F432]" />
                )}
                <span>{busy ? 'Checking account…' : 'Continue with Gmail'}</span>
              </button>

              <p className="text-center text-[11px] leading-relaxed text-slate-500 dark:text-neutral-400">
                Existing approved accounts go straight to {roleTitle} home. Incomplete
                registrations will resume where you left off.
              </p>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  onChangeStep('register');
                }}
                className="w-full rounded-xl py-2 text-center text-xs font-bold text-[#01411C] hover:underline cursor-pointer dark:text-[#A7F432]"
              >
                New {roleTitle.toLowerCase()}? Go to {roleTitle} Register
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------- STEP 3B: REGISTER (BOTH DRIVER & PASSENGER) ----------------
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F4F6F8] px-4 py-8 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="w-full max-w-lg space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
        {renderCardHeader(
          rejectionBanner ? `${roleTitle} Resubmit` : `${roleTitle} Register`,
          'All fields, CNIC photos, and a live camera photo are required for verification.'
        )}

        {rejectionBanner && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="space-y-0.5">
              <div className="font-extrabold">Registration Rejected — Please Update</div>
              <p>{rejectionBanner}</p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: Bind Gmail first so email is verified & matches authenticated account */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-neutral-700 dark:bg-neutral-800/70">
          {boundEmail ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-[#A7F432]" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-[#A7F432]">
                    Gmail Connected
                  </div>
                  <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                    {boundEmail}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await signOutFirebase().catch(() => {});
                  setGmail('');
                  setResumeLoadedForUid(null);
                  onNotify('Signed out — connect another Gmail if needed.');
                }}
                className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Step 1: Verify your Gmail first
              </div>
              <p className="text-[11px] text-slate-600 dark:text-neutral-400">
                Sign in with Gmail so your email is securely linked to this{' '}
                {roleTitle.toLowerCase()} registration and cannot be spoofed.
              </p>
              <button
                type="button"
                onClick={() => void handleBindGmailForRegistration()}
                disabled={busy}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#A7F432]" />
                ) : (
                  <Mail className="h-4 w-4 text-[#A7F432]" />
                )}
                <span>Continue with Gmail</span>
              </button>
            </div>
          )}
        </div>

        {loadingResume ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Loading saved registration details…</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitRegistration(e)} className="space-y-3.5" noValidate>
            {/* Full Name */}
            <div className="space-y-1">
              <label
                htmlFor="reg-fullname"
                className="text-xs font-bold text-slate-700 dark:text-neutral-200"
              >
                Full Name *
              </label>
              <div className={inputBase}>
                <User className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name as on CNIC"
                  className="w-full bg-transparent text-sm text-slate-900 outline-none dark:text-white"
                />
              </div>
              {fieldErrors.fullName && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            {/* Pakistani Mobile Number */}
            <div className="space-y-1">
              <label
                htmlFor="reg-phone"
                className="text-xs font-bold text-slate-700 dark:text-neutral-200"
              >
                Pakistani Mobile Number *
              </label>
              <div className={inputBase}>
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567 or +92 300 1234567"
                  className="w-full bg-transparent text-sm text-slate-900 outline-none dark:text-white"
                />
              </div>
              {fieldErrors.phone && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            {/* Email (bound read-only to Gmail) */}
            <div className="space-y-1">
              <label
                htmlFor="reg-email"
                className="text-xs font-bold text-slate-700 dark:text-neutral-200"
              >
                Gmail Address (Linked) *
              </label>
              <div
                className={`${inputBase} ${
                  boundEmail ? 'opacity-90' : ''
                }`}
              >
                <Lock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#A7F432]" />
                <input
                  id="reg-email"
                  type="email"
                  readOnly
                  value={boundEmail || gmail}
                  placeholder="Tap 'Continue with Gmail' above"
                  className="w-full bg-transparent text-sm text-slate-700 outline-none dark:text-neutral-200"
                />
              </div>
              {fieldErrors.email && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* CNIC Number */}
            <div className="space-y-1">
              <label
                htmlFor="reg-cnic"
                className="text-xs font-bold text-slate-700 dark:text-neutral-200"
              >
                CNIC Number (13 digits) *
              </label>
              <div className={inputBase}>
                <CreditCard className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="reg-cnic"
                  type="text"
                  inputMode="numeric"
                  value={cnicNumber}
                  onChange={(e) => setCnicNumber(formatCnicInput(e.target.value))}
                  placeholder="35302-1234567-1"
                  className="w-full bg-transparent font-mono text-sm text-slate-900 outline-none dark:text-white"
                />
              </div>
              {fieldErrors.cnicNumber && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {fieldErrors.cnicNumber}
                </p>
              )}
            </div>

            {/* CNIC Front & Back Images */}
            <CustomerCnicImagesCapture
              frontDataUrl={cnicFrontDataUrl}
              backDataUrl={cnicBackDataUrl}
              onFrontChange={(url) => {
                setCnicFrontDataUrl(url);
                setFieldErrors((prev) => ({ ...prev, cnicFront: undefined }));
              }}
              onBackChange={(url) => {
                setCnicBackDataUrl(url);
                setFieldErrors((prev) => ({ ...prev, cnicBack: undefined }));
              }}
              frontError={fieldErrors.cnicFront}
              backError={fieldErrors.cnicBack}
              onNotify={onNotify}
            />

            {/* Live Camera Photo (getUserMedia ONLY) */}
            <CustomerLivePhotoCapture
              photoDataUrl={livePhotoDataUrl}
              confirmed={livePhotoConfirmed}
              roleLabel={roleTitle}
              onPhotoChange={(url, isConfirmed) => {
                setLivePhotoDataUrl(url);
                setLivePhotoConfirmed(Boolean(url && isConfirmed));
                setFieldErrors((prev) => ({ ...prev, livePhoto: undefined }));
              }}
              error={fieldErrors.livePhoto}
            />

            {/* Driver-specific onboarding fields */}
            {selectedRole === 'driver' && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-neutral-700 dark:bg-neutral-800/50">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Car className="h-4 w-4 text-[#01411C] dark:text-[#A7F432]" />
                  Driver Vehicle Details
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-city"
                    className="text-[11px] font-bold text-slate-700 dark:text-neutral-200"
                  >
                    City
                  </label>
                  <div className={inputBase}>
                    <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                    <select
                      id="reg-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full bg-transparent text-sm text-slate-900 outline-none dark:text-white"
                    >
                      {POPULAR_CITIES.map((c) => (
                        <option key={c} value={c} className="bg-white text-slate-900">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ApprovedVehiclePicker
                  selectedVehicleId={approvedVehicleId}
                  vehicleModel={vehicleModel}
                  vehicleType={vehicleType}
                  onSelectApprovedVehicle={(veh) => {
                    setApprovedVehicleId(veh.id);
                    setVehicleMake(veh.make);
                    setVehicleOrigin(veh.origin);
                    setVehicleModel(formatApprovedVehicleName(veh));
                    setVehicleType(veh.storageVehicleId);
                    setFieldErrors((prev) => ({ ...prev, vehicleModel: undefined }));
                  }}
                  onCustomVehicleChange={(val) => {
                    setVehicleModel(val);
                    const match = findApprovedVehicleByMakeModel(undefined, val);
                    if (match) {
                      setApprovedVehicleId(match.id);
                      setVehicleMake(match.make);
                      setVehicleOrigin(match.origin);
                      setVehicleType(match.storageVehicleId);
                    } else {
                      setApprovedVehicleId(undefined);
                      setVehicleMake(undefined);
                      setVehicleOrigin(undefined);
                    }
                    setFieldErrors((prev) => ({ ...prev, vehicleModel: undefined }));
                  }}
                />

                {fieldErrors.vehicleModel && (
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {fieldErrors.vehicleModel}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-plate"
                      className="text-[11px] font-bold text-slate-700 dark:text-neutral-200"
                    >
                      Number Plate
                    </label>
                    <input
                      id="reg-plate"
                      type="text"
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                      placeholder="Optional now"
                      className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-license"
                      className="text-[11px] font-bold text-slate-700 dark:text-neutral-200"
                    >
                      Driving License
                    </label>
                    <input
                      id="reg-license"
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="Optional now"
                      className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 text-sm font-extrabold text-slate-950 shadow-md transition-colors hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Uploading &amp; Submitting…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {rejectionBanner
                        ? `Resubmit ${roleTitle} Registration`
                        : `Submit ${roleTitle} Registration`}
                    </span>
                  </>
                )}
              </button>

              {boundEmail && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveDraftAndContinue()}
                  className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                >
                  Save Draft &amp; Finish Later
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  onChangeStep('login');
                }}
                className="w-full py-1.5 text-center text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer dark:text-neutral-400 dark:hover:text-white"
              >
                Already registered? Go to {roleTitle} Login
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
