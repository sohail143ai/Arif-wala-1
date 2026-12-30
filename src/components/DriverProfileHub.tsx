import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileCheck2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DriverDocumentKey, DriverRegistrationData, VehicleId } from '../types/ride';
import {
  fetchMyIdentityDocuments,
  IdentityDocType,
  uploadIdentityDocument,
} from '../lib/firestoreService';
import { captureVideoFrame, compressImageFile } from '../utils/imageCompress';
import {
  formatCnicInput,
  isValidCnic,
  isValidPakistanMobile,
  normalizeCnic,
  normalizePakistanMobile,
} from '../utils/customerPolicy';
import {
  findApprovedVehicleByMakeModel,
  formatApprovedVehicleName,
} from '../data/approvedVehicles';
import { ApprovedVehiclePicker } from './ApprovedVehiclePicker';
import { VehicleImage } from './VehicleImage';

export type DriverHubTab = 'register';

interface DriverProfileHubProps {
  profile: DriverRegistrationData;
  initialTab: DriverHubTab;
  onUpdateProfile: (next: DriverRegistrationData) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

interface DocSlotConfig {
  key: DriverDocumentKey;
  label: string;
  hint: string;
  capture?: 'user' | 'environment';
}

const CNIC_SLOTS: DocSlotConfig[] = [
  { key: 'cnicFront', label: 'CNIC Front', hint: 'Clear front side', capture: 'environment' },
  { key: 'cnicBack', label: 'CNIC Back', hint: 'Clear back side', capture: 'environment' },
];

const LICENSE_SLOTS: DocSlotConfig[] = [
  { key: 'licenseFront', label: 'License Front', hint: 'Valid driving license', capture: 'environment' },
  { key: 'licenseBack', label: 'License Back', hint: 'Back side details', capture: 'environment' },
];

const VEHICLE_PHOTO_SLOTS: DocSlotConfig[] = [
  { key: 'vehiclePhotoFront', label: 'Vehicle Front', hint: 'Number plate visible', capture: 'environment' },
  { key: 'vehiclePhotoSide', label: 'Vehicle Side', hint: 'Clean side angle', capture: 'environment' },
];

function toIdentityDocType(key: DriverDocumentKey): IdentityDocType {
  return key === 'liveSelfie' ? 'livePhoto' : key;
}

function applyDocFields(
  base: DriverRegistrationData,
  nextDocs: Partial<Record<DriverDocumentKey, string>>,
  overrides?: Partial<DriverRegistrationData>
): DriverRegistrationData {
  const merged: DriverRegistrationData = {
    ...base,
    ...overrides,
    documents: nextDocs,
  };
  const hasCnicFront = Boolean(nextDocs.cnicFront || merged.hasCnicFront || merged.cnicFrontDocId);
  const hasCnicBack = Boolean(nextDocs.cnicBack || merged.hasCnicBack || merged.cnicBackDocId);
  const hasPhoto = Boolean(nextDocs.liveSelfie || merged.hasPhoto || merged.livePhotoDocId);
  const hasLicenseFront = Boolean(nextDocs.licenseFront || merged.hasLicenseFront);
  const hasLicenseBack = Boolean(nextDocs.licenseBack || merged.hasLicenseBack);
  const hasVehiclePhotoFront = Boolean(nextDocs.vehiclePhotoFront || merged.hasVehiclePhotoFront);
  const hasVehiclePhotoSide = Boolean(nextDocs.vehiclePhotoSide || merged.hasVehiclePhotoSide);
  const hasVehicleDocument = Boolean(nextDocs.vehicleDocument || merged.hasVehicleDocument);
  const docsCount = [
    hasCnicFront && hasCnicBack,
    hasLicenseFront && hasLicenseBack,
    hasVehiclePhotoFront && hasVehiclePhotoSide,
    hasVehicleDocument,
    hasPhoto,
  ].filter(Boolean).length;

  return {
    ...merged,
    hasCnicFront,
    hasCnicBack,
    hasPhoto,
    hasLicenseFront,
    hasLicenseBack,
    hasVehiclePhotoFront,
    hasVehiclePhotoSide,
    hasVehicleDocument,
    docsCount,
  };
}

export function DriverProfileHub({
  profile,
  onUpdateProfile,
  onBack,
  onNotify,
}: DriverProfileHubProps) {
  const [draft, setDraft] = useState<DriverRegistrationData>(profile);
  const [uploadingKey, setUploadingKey] = useState<DriverDocumentKey | null>(null);

  // Live front-camera selfie state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setDraft((prev) => ({
      ...profile,
      documents: { ...prev.documents, ...(profile.documents || {}) },
    }));
  }, [profile]);

  useEffect(() => {
    let active = true;
    fetchMyIdentityDocuments()
      .then((records) => {
        if (!active) return;
        const hydratedDocs: Partial<Record<DriverDocumentKey, string>> = {};
        if (records.cnicFront?.dataUrl) hydratedDocs.cnicFront = records.cnicFront.dataUrl;
        if (records.cnicBack?.dataUrl) hydratedDocs.cnicBack = records.cnicBack.dataUrl;
        if (records.livePhoto?.dataUrl) hydratedDocs.liveSelfie = records.livePhoto.dataUrl;
        if (records.licenseFront?.dataUrl) hydratedDocs.licenseFront = records.licenseFront.dataUrl;
        if (records.licenseBack?.dataUrl) hydratedDocs.licenseBack = records.licenseBack.dataUrl;
        if (records.vehiclePhotoFront?.dataUrl) hydratedDocs.vehiclePhotoFront = records.vehiclePhotoFront.dataUrl;
        if (records.vehiclePhotoSide?.dataUrl) hydratedDocs.vehiclePhotoSide = records.vehiclePhotoSide.dataUrl;
        if (records.vehicleDocument?.dataUrl) hydratedDocs.vehicleDocument = records.vehicleDocument.dataUrl;
        if (Object.keys(hydratedDocs).length === 0) return;
        setDraft((prev) =>
          applyDocFields(prev, { ...hydratedDocs, ...(prev.documents || {}) })
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleOpenLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera not available in this browser — use Upload Selfie below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission blocked — please allow camera or tap Take / Upload Selfie.');
    }
  };

  const handleCaptureSelfie = async () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, 480, 0.78);
    if (!dataUrl) {
      onNotify('Could not capture selfie — please try again');
      return;
    }
    stopCamera();
    setUploadingKey('liveSelfie');
    const localNext = applyDocFields(draft, { ...draft.documents, liveSelfie: dataUrl });
    setDraft(localNext);
    try {
      const uploaded = await uploadIdentityDocument({
        role: 'driver',
        docType: 'livePhoto',
        dataUrl,
      });
      const syncedNext = applyDocFields(
        draft,
        { ...draft.documents, liveSelfie: uploaded.dataUrl },
        { hasPhoto: true, livePhotoDocId: uploaded.docId }
      );
      setDraft(syncedNext);
      onUpdateProfile(syncedNext);
      onNotify('Live driver selfie captured and saved to Firestore');
    } catch (err) {
      onUpdateProfile(localNext);
      onNotify(
        err instanceof Error && err.message
          ? `Selfie upload failed: ${err.message}`
          : 'Could not upload live selfie — please try again'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleFileChange = async (key: DriverDocumentKey, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please choose a valid image file');
      return;
    }

    setUploadingKey(key);
    try {
      const compressed = await compressImageFile(file, 960, 0.74);
      const docType = toIdentityDocType(key);
      const uploaded = await uploadIdentityDocument({
        role: 'driver',
        docType,
        dataUrl: compressed,
      });
      const flagUpdates: Partial<DriverRegistrationData> = {};
      if (key === 'cnicFront') {
        flagUpdates.hasCnicFront = true;
        flagUpdates.cnicFrontDocId = uploaded.docId;
      } else if (key === 'cnicBack') {
        flagUpdates.hasCnicBack = true;
        flagUpdates.cnicBackDocId = uploaded.docId;
      } else if (key === 'liveSelfie') {
        flagUpdates.hasPhoto = true;
        flagUpdates.livePhotoDocId = uploaded.docId;
      } else if (key === 'licenseFront') {
        flagUpdates.hasLicenseFront = true;
      } else if (key === 'licenseBack') {
        flagUpdates.hasLicenseBack = true;
      } else if (key === 'vehiclePhotoFront') {
        flagUpdates.hasVehiclePhotoFront = true;
      } else if (key === 'vehiclePhotoSide') {
        flagUpdates.hasVehiclePhotoSide = true;
      } else if (key === 'vehicleDocument') {
        flagUpdates.hasVehicleDocument = true;
      }

      const next = applyDocFields(
        draft,
        { ...draft.documents, [key]: uploaded.dataUrl },
        flagUpdates
      );
      setDraft(next);
      onUpdateProfile(next);
      onNotify('Document photo uploaded & saved to Firestore');
    } catch (err) {
      onNotify(
        err instanceof Error && err.message
          ? err.message
          : 'Could not upload photo — try a smaller image'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveDoc = (key: DriverDocumentKey) => {
    const nextDocs = { ...draft.documents };
    delete nextDocs[key];
    const clears: Partial<DriverRegistrationData> = {
      registrationStatus: draft.registrationStatus === 'verified' ? 'verified' : 'draft',
    };
    if (key === 'cnicFront') {
      clears.hasCnicFront = false;
      clears.cnicFrontDocId = undefined;
    } else if (key === 'cnicBack') {
      clears.hasCnicBack = false;
      clears.cnicBackDocId = undefined;
    } else if (key === 'liveSelfie') {
      clears.hasPhoto = false;
      clears.livePhotoDocId = undefined;
    } else if (key === 'licenseFront') {
      clears.hasLicenseFront = false;
    } else if (key === 'licenseBack') {
      clears.hasLicenseBack = false;
    } else if (key === 'vehiclePhotoFront') {
      clears.hasVehiclePhotoFront = false;
    } else if (key === 'vehiclePhotoSide') {
      clears.hasVehiclePhotoSide = false;
    } else if (key === 'vehicleDocument') {
      clears.hasVehicleDocument = false;
    }
    const next = applyDocFields(draft, nextDocs, clears);
    setDraft(next);
    onUpdateProfile(next);
  };

  const handleFieldChange = <K extends keyof DriverRegistrationData>(
    key: K,
    value: DriverRegistrationData[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  // Mandatory 5-section verification checklist (reflects uploaded docs OR persisted cloud flags)
  const hasCnic = Boolean(
    (draft.documents.cnicFront || draft.hasCnicFront || draft.cnicFrontDocId) &&
      (draft.documents.cnicBack || draft.hasCnicBack || draft.cnicBackDocId)
  );
  const hasLicense = Boolean(
    (draft.documents.licenseFront || draft.hasLicenseFront) &&
      (draft.documents.licenseBack || draft.hasLicenseBack)
  );
  const hasVehiclePhotos = Boolean(
    (draft.documents.vehiclePhotoFront || draft.hasVehiclePhotoFront) &&
      (draft.documents.vehiclePhotoSide || draft.hasVehiclePhotoSide)
  );
  const hasVehicleDoc = Boolean(draft.documents.vehicleDocument || draft.hasVehicleDocument);
  const hasLiveSelfie = Boolean(
    draft.documents.liveSelfie || draft.hasPhoto || draft.livePhotoDocId
  );

  const checklist = [
    { id: 'cnic', label: 'Shanakhti Card (CNIC Front & Back)', done: hasCnic },
    { id: 'license', label: 'Driving License (Front & Back)', done: hasLicense },
    { id: 'vehiclePhotos', label: 'Gadi ki Tasveerein (Front & Side)', done: hasVehiclePhotos },
    { id: 'vehicleDoc', label: 'Gadi ke Documents (Registration)', done: hasVehicleDoc },
    { id: 'selfie', label: 'Live Driver Selfie (Lazmi)', done: hasLiveSelfie },
  ];
  const completedCount = checklist.filter((c) => c.done).length;
  const allDocsComplete = completedCount === checklist.length;

  const handleSubmitRegistration = () => {
    if (!draft.fullName.trim()) {
      onNotify('Please enter your Full Name');
      return;
    }
    if (!isValidPakistanMobile(draft.phone)) {
      onNotify('Enter a valid Pakistani mobile number (e.g. 03001234567)');
      return;
    }
    if (!isValidCnic(draft.cnicNumber)) {
      onNotify('Enter a valid 13-digit CNIC number (e.g. 36401-1234567-1)');
      return;
    }
    if (!draft.vehicleModel.trim() || !draft.plateNumber.trim() || !draft.licenseNumber.trim()) {
      onNotify('Please enter Vehicle Model, Number Plate, and Driving License Number');
      return;
    }
    if (!allDocsComplete) {
      onNotify(`Please complete all 5 required document groups (${completedCount}/5 done)`);
      return;
    }
    const next = applyDocFields(draft, draft.documents, {
      phone: normalizePakistanMobile(draft.phone),
      cnicNumber: normalizeCnic(draft.cnicNumber),
      plateNumber: draft.plateNumber.trim().toUpperCase(),
      licenseNumber: draft.licenseNumber.trim(),
      registrationStatus:
        draft.registrationStatus === 'verified' ? 'verified' : 'submitted',
      rejectionReason: '',
      submittedAt: Date.now(),
    });
    setDraft(next);
    onUpdateProfile(next);
    onNotify(
      next.registrationStatus === 'verified'
        ? 'Vehicle & document details updated.'
        : 'Registration submitted for Admin review! All 5 document groups saved.'
    );
  };

  const renderUploadSlot = (slot: DocSlotConfig) => {
    const src = draft.documents[slot.key];
    const isBusy = uploadingKey === slot.key;

    return (
      <div
        key={slot.key}
        className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-2.5"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-slate-800">{slot.label}</span>
          {src && (
            <button
              type="button"
              onClick={() => handleRemoveDoc(slot.key)}
              aria-label={`Remove ${slot.label}`}
              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {src ? (
          <div className="relative mt-2 h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
            <img
              src={src}
              alt={slot.label}
              className="h-full w-full object-cover"
            />
          </div>
        ) : (
          <div className="mt-2 flex h-24 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-2 text-center">
            <Upload className="h-4 w-4 text-slate-400" />
            <span className="mt-1 text-[10px] text-slate-500">{slot.hint}</span>
          </div>
        )}

        <label className="mt-2 flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-900 hover:text-[#A7F432]">
          <Camera className="h-3 w-3" />
          {isBusy ? 'Saving…' : src ? 'Replace' : 'Upload Photo'}
          <input
            type="file"
            accept="image/*"
            capture={slot.capture}
            onChange={(e) => handleFileChange(slot.key, e)}
            className="sr-only"
          />
        </label>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Requests
        </button>

        <span className="text-xs font-bold text-slate-600">
          Registration, Vehicle &amp; Docs
        </span>
      </div>

      <div className="space-y-4">
        {/* Legal & Security Warning Notice */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <strong>⚠️ Qanooni Intibah:</strong> Fake registrations ya jhuthi documents par sakht qanooni karvayi ho sakti hai.
        </div>

        {/* Admin Rejection Reason Banner (shown when rejected) */}
        {draft.registrationStatus === 'rejected' && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-900">
            <p className="font-bold">Registration Rejected — Update &amp; Resubmit Required</p>
            <p className="mt-0.5 text-[11px]">
              {draft.rejectionReason
                ? `Reason: ${draft.rejectionReason}`
                : 'Admin requested updated CNIC or live photo before going online.'}
            </p>
          </div>
        )}

          {/* Status Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-emerald-700">
                  Welcome to Arifwala
                </p>
                <h2 className="mt-0.5 font-display text-base font-bold text-slate-900">
                  Driver Registration &amp; Vehicle
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  CNIC, Driving License, Vehicle photos, Vehicle documents &amp; Live Selfie are mandatory.
                </p>
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  draft.registrationStatus === 'submitted' ||
                  draft.registrationStatus === 'verified'
                    ? 'bg-[#ECFCCB] text-emerald-900'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {draft.registrationStatus === 'verified'
                  ? 'Verified'
                  : draft.registrationStatus === 'submitted'
                  ? 'Submitted'
                  : `${completedCount}/5 Ready`}
              </span>
            </div>

            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      item.done ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                  <span className={item.done ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Driver Personal & Vehicle Info */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Driver &amp; Vehicle Details
              </h3>
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Model 2005+ Required
              </span>
            </div>

            {/* Vehicle Model, Class & Cancellation Policy Notice */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900 space-y-1">
              <p className="font-bold">🚗 Vehicle Policy (Model 2005 ya is se latest / Nayi Gadi):</p>
              <p>Tamam registered gadiyan Model 2005 ya is se oopar (latest model) ki honi chahiyein. Purani ya kharab halat ki gadi accept nahi ki jayegi.</p>
              <p className="pt-1 font-bold">Class Policy (Comfort / Business):</p>
              <p><strong>Comfort:</strong> Model 2016+ zaroori hai (neeche wale models Economy mein lagenge). <strong>Business:</strong> Badi Toyota/Honda sedans/SUVs (Corolla, Camry, Civic, Accord, BR-V, HR-V, CR-V, Fortuner, Prado) Model 2016+ zaroori hai.</p>
              <p className="pt-1 font-bold">⚠️ Ride Cancellation Warning &amp; Jurmana (Penalty Policy):</p>
              <p>Ride accept karne ke baad be-waja cancel karne par <strong>Rs. 200 jurmana (penalty)</strong> wallet balance se deduct hoga aur baar-baar cancel karne par driver account block ho sakta hai.</p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="drv-name" className="block text-[11px] font-medium text-slate-500">
                  Full Name *
                </label>
                <input
                  id="drv-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder="e.g. Bilal Ahmed"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-phone" className="block text-[11px] font-medium text-slate-500">
                  Mobile Number *
                </label>
                <input
                  id="drv-phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="+92 300 1234567"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-cnic" className="block text-[11px] font-medium text-slate-500">
                  CNIC Number
                </label>
                <input
                  id="drv-cnic"
                  type="text"
                  value={draft.cnicNumber}
                  onChange={(e) => handleFieldChange('cnicNumber', formatCnicInput(e.target.value))}
                  placeholder="36401-1234567-1"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-lic" className="block text-[11px] font-medium text-slate-500">
                  License Number
                </label>
                <input
                  id="drv-lic"
                  type="text"
                  value={draft.licenseNumber}
                  onChange={(e) => handleFieldChange('licenseNumber', e.target.value)}
                  placeholder="PK-SWL-2026-441"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-veh-type" className="block text-[11px] font-medium text-slate-500">
                  Service Type
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <VehicleImage
                    vehicleId={draft.vehicleType}
                    approvedVehicleId={draft.approvedVehicleId}
                    vehicleMake={draft.vehicleMake}
                    vehicleModel={draft.vehicleModel}
                    label={draft.vehicleModel}
                    className="h-10 w-14 shrink-0 rounded-xl border border-slate-200 bg-[#161920]"
                  />
                  <select
                    id="drv-veh-type"
                    value={draft.vehicleType}
                    onChange={(e) => handleFieldChange('vehicleType', e.target.value as VehicleId)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                  >
                    <option value="mini">Ride Economy (Car)</option>
                    <option value="sedan">Ride Comfort (Car)</option>
                    <option value="auto">Rickshaw</option>
                    <option value="moto">Moto Bike</option>
                    <option value="freight">Loader / Courier</option>
                    <option value="intercity">City to City AC</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="drv-plate" className="block text-[11px] font-medium text-slate-500">
                  Number Plate *
                </label>
                <input
                  id="drv-plate"
                  type="text"
                  value={draft.plateNumber}
                  onChange={(e) => handleFieldChange('plateNumber', e.target.value)}
                  placeholder="ARF 24 8812"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold uppercase text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="drv-city" className="block text-[11px] font-medium text-slate-500">
                  City
                </label>
                <input
                  id="drv-city"
                  type="text"
                  value={draft.city || ''}
                  onChange={(e) => handleFieldChange('city', e.target.value)}
                  placeholder="e.g. Arifwala"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <ApprovedVehiclePicker
                  label="Approved Pakistani / JDM Vehicle & Model (Model 2005+)"
                  selectedVehicleId={draft.approvedVehicleId}
                  vehicleModel={draft.vehicleModel}
                  vehicleType={draft.vehicleType}
                  onSelectApprovedVehicle={(v) => {
                    const next: DriverRegistrationData = {
                      ...draft,
                      vehicleType: v.storageVehicleId,
                      vehicleModel: formatApprovedVehicleName(v),
                      approvedVehicleId: v.id,
                      vehicleMake: v.make,
                      vehicleOrigin: v.origin,
                    };
                    setDraft(next);
                  }}
                  onCustomVehicleChange={(customModel) => {
                    const matched = findApprovedVehicleByMakeModel(undefined, customModel);
                    setDraft((prev) => ({
                      ...prev,
                      vehicleModel: customModel,
                      approvedVehicleId: matched?.id,
                      vehicleMake: matched?.make,
                      vehicleOrigin: matched?.origin,
                    }));
                  }}
                />
              </div>
            </div>
          </div>

          {/* 1. Mandatory Live Driver Selfie */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Driver Live Selfie (Lazmi)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Clear face photo taken live for verification &amp; profile icon.
                </p>
              </div>
              {hasLiveSelfie && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
            </div>

            {cameraOpen ? (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-xl border border-slate-900 bg-slate-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-52 w-full -scale-x-100 object-cover"
                  />
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Close camera"
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureSelfie}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Capture Live Photo
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100">
                  {draft.documents.liveSelfie ? (
                    <img
                      src={draft.documents.liveSelfie}
                      alt="Driver live selfie"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Camera className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleOpenLiveCamera}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Open Live Camera
                  </button>

                  <label className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Selfie
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={(e) => handleFileChange('liveSelfie', e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}

            {cameraError && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                {cameraError}
              </p>
            )}
          </div>

          {/* 2. Shanakhti Card (CNIC) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Shanakhti Card (CNIC) *
              </h3>
              {hasCnic && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CNIC_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 3. Driving License */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Driving License *
              </h3>
              {hasLicense && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {LICENSE_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 4. Vehicle Photos */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Gadi ki Tasveerein (Vehicle Photos) *
              </h3>
              {hasVehiclePhotos && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {VEHICLE_PHOTO_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 5. Vehicle Documents */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Gadi ke Documents (Smart Card / Copy) *
              </h3>
              {hasVehicleDoc && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            {renderUploadSlot({
              key: 'vehicleDocument',
              label: 'Registration Document',
              hint: 'Smart card or registration book',
              capture: 'environment',
            })}
          </div>

          {/* Submit CTA */}
          <button
            type="button"
            onClick={handleSubmitRegistration}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4" />
            {draft.registrationStatus === 'submitted'
              ? 'Update Registration'
              : `Submit Registration (${completedCount}/5)`}
          </button>
      </div>
    </div>
  );
}
