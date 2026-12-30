import { useEffect, useState } from 'react';
import { Bike, Car, Navigation, Truck } from 'lucide-react';
import { VehicleId } from '../types/ride';
import { resolveVehicleMedia } from '../utils/vehicleImages';

interface VehicleImageProps {
  categoryKey?: string | null;
  vehicleId?: VehicleId | string | null;
  label?: string | null;
  imageKey?: string | null;
  approvedVehicleId?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleImage?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
  iconClassName?: string;
}

function FallbackVehicleIcon({
  vehicleId,
  className = 'h-4 w-4',
}: {
  vehicleId?: VehicleId | string | null;
  className?: string;
}) {
  switch (vehicleId) {
    case 'moto':
      return <Bike className={className} />;
    case 'auto':
      return <Navigation className={className} />;
    case 'freight':
      return <Truck className={className} />;
    default:
      return <Car className={className} />;
  }
}

export function VehicleImage({
  categoryKey,
  vehicleId,
  label,
  imageKey,
  approvedVehicleId,
  vehicleMake,
  vehicleModel,
  vehicleImage,
  alt,
  className = 'h-10 w-14 rounded-lg bg-[#161920]',
  imgClassName = 'h-full w-full object-cover',
  iconClassName = 'h-4 w-4 text-slate-400',
}: VehicleImageProps) {
  const media = resolveVehicleMedia({
    categoryKey,
    vehicleId,
    label,
    imageKey,
    approvedVehicleId,
    vehicleMake,
    vehicleModel,
    vehicleImage,
  });

  const [useFallbackAsset, setUseFallbackAsset] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setUseFallbackAsset(false);
    setFailedSrc(null);
  }, [media?.src, media?.fallbackSrc]);

  const activeSrc = media
    ? useFallbackAsset
      ? media.fallbackSrc
      : media.src
    : null;

  const failed = Boolean(!activeSrc || failedSrc === activeSrc);

  if (!media || failed || !activeSrc) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}
        aria-label={alt || label || 'Vehicle'}
      >
        <FallbackVehicleIcon vehicleId={vehicleId} className={iconClassName} />
      </span>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
      <img
        src={activeSrc}
        alt={alt || media.alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (!useFallbackAsset && media.fallbackSrc && media.fallbackSrc !== activeSrc) {
            setUseFallbackAsset(true);
          } else {
            setFailedSrc(activeSrc);
          }
        }}
        className={imgClassName}
      />
    </span>
  );
}
