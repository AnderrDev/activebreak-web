import { VideoMimeType } from './enums';

export interface BreakVideo {
  id: number;
  breakId: number;
  mimeType: VideoMimeType;
  /** Max 52 428 800 (50 MB). */
  sizeBytes: number;
  /** Always true in API responses. */
  active: boolean;
  /** ISO 8601 UTC. */
  uploadedAt: string;
  /** Signed URL of the private bucket, used as the `src` of the video. */
  url: string;
  /** ISO 8601 UTC: the URL stops working at this time (1 h after it was issued). */
  expiresAt: string;
}
