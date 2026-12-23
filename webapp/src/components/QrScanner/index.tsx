import React, { useEffect, useRef } from 'react';

interface QrScannerProps {
  delay?: number;
  onError?: (err: any) => void;
  onScan?: (data: string | null) => void;
  showViewFinder?: boolean;
  className?: string;
}

const QrScanner: React.FC<QrScannerProps> = ({
  delay = 1000,
  onError,
  onScan,
  className,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError?.(new Error('Camera access is not supported in this environment.'));
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }

        const BarcodeDetectorCtor = (window as any).BarcodeDetector;
        if (BarcodeDetectorCtor && video) {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          timer = setInterval(async () => {
            if (cancelled || !video || video.readyState < 2) return;
            try {
              const codes = await detector.detect(video);
              if (codes.length > 0 && codes[0].rawValue) {
                onScan?.(codes[0].rawValue);
              }
            } catch {
              // ignore transient decode errors
            }
          }, delay);
        }
      } catch (err) {
        if (!cancelled) {
          onError?.(err);
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [delay]);

  return (
    <video
      ref={videoRef}
      muted
      playsInline
      className={className}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    />
  );
};

export default QrScanner;
