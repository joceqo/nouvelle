/**
 * Media Capture Utilities
 *
 * Provides BeReal-style dual capture (screen + webcam) functionality.
 * Captures both sources simultaneously and returns base64 data URLs.
 */

export interface CaptureOptions {
  /** JPEG quality (0-1) */
  quality?: number;
  /** Max width for captured images */
  maxWidth?: number;
}

export interface CaptureResult {
  /** Screen capture as base64 data URL */
  screen: string | null;
  /** Webcam capture as base64 data URL */
  webcam: string | null;
  /** Timestamp when captures were taken */
  timestamp: number;
}

/**
 * Check if browser supports media capture APIs
 */
export function isMediaCaptureSupported(): boolean {
  if (typeof window === "undefined") return false;

  return !!(
    navigator.mediaDevices?.getDisplayMedia ||
    navigator.mediaDevices?.getUserMedia
  );
}

/**
 * Capture a frame from a MediaStream
 */
function captureFrame(
  stream: MediaStream,
  options: CaptureOptions = {}
): Promise<string | null> {
  const { quality = 0.8, maxWidth = 1920 } = options;

  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;

    video.onloadedmetadata = async () => {
      try {
        await video.play();

        // Calculate dimensions maintaining aspect ratio
        let width = video.videoWidth;
        let height = video.videoHeight;

        if (width > maxWidth) {
          const ratio = maxWidth / width;
          width = maxWidth;
          height = Math.round(height * ratio);
        }

        // Create canvas and draw frame
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.drawImage(video, 0, 0, width, height);

        // Convert to base64
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      } catch (err) {
        console.error("[media-capture] Frame capture error:", err);
        resolve(null);
      } finally {
        video.srcObject = null;
      }
    };

    video.onerror = () => {
      console.error("[media-capture] Video error");
      resolve(null);
    };
  });
}

/**
 * Capture screen (requires user permission)
 */
export async function captureScreen(
  options: CaptureOptions = {}
): Promise<string | null> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    console.warn("[media-capture] getDisplayMedia not supported");
    return null;
  }

  let stream: MediaStream | null = null;

  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: options.maxWidth || 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    });

    const result = await captureFrame(stream, options);
    return result;
  } catch (err) {
    if (err instanceof Error && err.name === "NotAllowedError") {
      console.log("[media-capture] Screen capture permission denied");
    } else {
      console.error("[media-capture] Screen capture error:", err);
    }
    return null;
  } finally {
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  }
}

/**
 * Capture webcam frame
 */
export async function captureWebcam(
  options: CaptureOptions = {}
): Promise<string | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    console.warn("[media-capture] getUserMedia not supported");
    return null;
  }

  let stream: MediaStream | null = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    const result = await captureFrame(stream, options);
    return result;
  } catch (err) {
    if (err instanceof Error && err.name === "NotAllowedError") {
      console.log("[media-capture] Webcam permission denied");
    } else {
      console.error("[media-capture] Webcam capture error:", err);
    }
    return null;
  } finally {
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  }
}

/**
 * BeReal-style dual capture (screen + webcam simultaneously)
 */
export async function captureBeReal(
  options: CaptureOptions = {}
): Promise<CaptureResult> {
  const timestamp = Date.now();

  // Capture both in parallel
  const [screen, webcam] = await Promise.all([
    captureScreen(options),
    captureWebcam(options),
  ]);

  return {
    screen,
    webcam,
    timestamp,
  };
}

/**
 * Capture from an existing MediaStream (e.g., during recording)
 */
export async function captureFromStream(
  stream: MediaStream,
  options: CaptureOptions = {}
): Promise<string | null> {
  if (!stream.active) {
    console.warn("[media-capture] Stream is not active");
    return null;
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack) {
    console.warn("[media-capture] No video track in stream");
    return null;
  }

  // Create a new stream with just the video track
  const videoStream = new MediaStream([videoTrack]);
  return captureFrame(videoStream, options);
}

/**
 * Convert a canvas element to base64 data URL
 */
export function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  quality = 0.8
): string {
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Convert base64 data URL to Blob
 */
export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length !== 2) return null;

    const match = parts[0]?.match(/:(.*?);/);
    if (!match?.[1]) return null;

    const mimeType = match[1];
    const base64Data = parts[1];
    if (!base64Data) return null;
    const byteString = atob(base64Data);
    const bytes = new Uint8Array(byteString.length);

    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }

    return new Blob([bytes], { type: mimeType });
  } catch (err) {
    console.error("[media-capture] dataUrlToBlob error:", err);
    return null;
  }
}

/**
 * Convert Blob to base64 data URL
 */
export function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}
