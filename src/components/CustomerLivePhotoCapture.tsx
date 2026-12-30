import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { captureVideoFrame } from '../utils/imageCompress';

interface CustomerLivePhotoCaptureProps {
  photoDataUrl?: string;
  confirmed?: boolean;
  onPhotoChange: (dataUrl: string | undefined, confirmed?: boolean) => void;
  error?: string;
  darkSurface?: boolean;
  roleLabel?: string;
}

/**
 * Mandatory live camera selfie capture for driver & passenger registration.
 * Strictly uses `getUserMedia` device camera (no gallery file upload).
 * Requires explicit preview, retake, and user confirmation before progress is allowed.
 */
export function CustomerLivePhotoCapture({
  photoDataUrl,
  confirmed = false,
  onPhotoChange,
  error,
  darkSurface = false,
  roleLabel = 'Identity',
}: CustomerLivePhotoCaptureProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(confirmed || Boolean(photoDataUrl));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setIsConfirmed(Boolean(photoDataUrl && confirmed));
  }, [confirmed, photoDataUrl]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraBusy(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const openCamera = useCallback(async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera is not supported in this browser. Please open the app on a mobile phone or HTTPS browser with camera support.'
      );
      return;
    }

    setCameraBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setCameraBusy(false);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      setCameraBusy(false);
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. Please allow camera access in your browser/device permissions and tap Retry.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError(
          'No camera device found. Connect or enable a camera device and tap Retry.'
        );
      } else {
        setCameraError(
          'Could not open device camera. Close any other camera apps, allow camera permissions, and tap Retry.'
        );
      }
    }
  }, []);

  const handleCapture = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, 480, 0.78);
    if (!dataUrl) {
      setCameraError('Could not capture frame from camera. Please try again.');
      return;
    }
    // Captured: user can preview and must tap Confirm
    setIsConfirmed(false);
    onPhotoChange(dataUrl, false);
    stopCamera();
  };

  const handleConfirmPhoto = () => {
    setIsConfirmed(true);
    onPhotoChange(photoDataUrl, true);
  };

  const handleRetake = () => {
    setIsConfirmed(false);
    onPhotoChange(undefined, false);
    void openCamera();
  };

  const surfaceCls = darkSurface
    ? 'border-neutral-700 bg-neutral-800/80 text-white'
    : 'border-slate-200 bg-slate-50 text-slate-900';

  return (
    <div className={`rounded-2xl border p-3.5 space-y-2.5 ${surfaceCls}`}>
      {/* Header & Status */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold">
            Live {roleLabel} Photo (Camera Only) *
          </div>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-neutral-400">
            Real-time selfie captured via your device camera. Gallery and file uploads are disabled.
          </p>
        </div>
        {photoDataUrl && isConfirmed ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
            <CheckCircle2 className="h-3 w-3" />
            Confirmed
          </span>
        ) : photoDataUrl ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            Preview (Tap Confirm)
          </span>
        ) : null}
      </div>

      {/* Privacy Notice */}
      <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[10px] text-slate-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
        <strong className="text-slate-900 dark:text-white">Privacy Notice:</strong> Stored securely in restricted Firestore identity records — readable only by you and Admin for verification, never shared with other users or public screens.
      </div>

      {cameraOpen ? (
        <div className="space-y-2">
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
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/85 text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleCapture}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            Capture Live Photo
          </button>
        </div>
      ) : photoDataUrl ? (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900">
          <div className="flex items-center gap-3">
            <img
              src={photoDataUrl}
              alt="Live customer selfie preview"
              className={`h-22 w-22 shrink-0 rounded-2xl border-2 object-cover ${
                isConfirmed ? 'border-emerald-600' : 'border-amber-500'
              }`}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-bold text-slate-900 dark:text-white">
                {isConfirmed ? 'Live photo confirmed & ready.' : 'Preview captured photo.'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-neutral-400">
                {isConfirmed
                  ? 'Your real-time camera photo meets verification requirements.'
                  : 'Please review and tap Confirm Photo below to proceed.'}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            {!isConfirmed && (
              <button
                type="button"
                onClick={handleConfirmPhoto}
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-3 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm Photo
              </button>
            )}
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-100 cursor-pointer dark:border-neutral-600 dark:bg-neutral-800 dark:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void openCamera()}
          disabled={cameraBusy}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-extrabold text-[#A7F432] transition-colors hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          <Camera className="h-4 w-4" />
          <span>{cameraBusy ? 'Opening Camera…' : 'Open Camera & Take Live Photo'}</span>
        </button>
      )}

      {cameraError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{cameraError}</span>
          </div>
          <button
            type="button"
            onClick={() => void openCamera()}
            className="inline-flex min-h-[34px] w-fit items-center gap-1.5 rounded-lg bg-amber-900 px-3 text-[11px] font-bold text-white hover:bg-amber-800 cursor-pointer dark:bg-amber-500 dark:text-slate-950"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Camera
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
