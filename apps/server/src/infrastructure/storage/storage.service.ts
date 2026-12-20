import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

/**
 * S3-compatible Object Storage integration (Neon Object Storage).
 *
 * Rules:
 * - Private buckets by default
 * - Never expose S3 credentials to the frontend
 * - Store only metadata + storage keys in PostgreSQL
 * - Use pre-signed URLs for upload/download
 * - Randomized object keys
 * - MIME and size validation performed before upload confirmation
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client: S3Client | null = null;
  private bucket: string;
  private available = false;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>('S3_BUCKET', 'gitchat-media');
  }

  onModuleInit() {
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const region = this.config.get<string>('S3_REGION', 'auto');
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY');

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      this.logger.warn(
        'S3_ENDPOINT, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY not set — Storage features unavailable',
      );
      return;
    }

    try {
      this.client = new S3Client({
        endpoint,
        region,
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: true,
      });
      this.available = true;
      this.logger.log(`S3 Storage client initialized (bucket: ${this.bucket})`);
    } catch (error) {
      this.logger.warn(`Failed to initialize S3 Storage: ${(error as Error).message}`);
    }
  }

  get isAvailable(): boolean {
    return this.available && this.client !== null;
  }

  /**
   * Generate a randomized storage key for an object.
   */
  generateObjectKey(folder: string, originalFileName: string): string {
    const ext = originalFileName.includes('.')
      ? originalFileName.slice(originalFileName.lastIndexOf('.'))
      : '';
    return `${folder}/${randomUUID()}${ext}`;
  }

  /**
   * Create a pre-signed upload URL (server-side authorization required before calling).
   */
  async createSignedUploadUrl(
    storageKey: string,
    expiresInSeconds = 300,
  ): Promise<{ signedUrl: string; token: string; path: string } | null> {
    if (!this.client) return null;

    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      });
      const signedUrl = await getSignedUrl(this.client, command, {
        expiresIn: expiresInSeconds,
      });
      return { signedUrl, token: '', path: storageKey };
    } catch (error) {
      this.logger.error(`Signed upload URL error: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Create a pre-signed download URL.
   */
  async createSignedDownloadUrl(
    storageKey: string,
    expiresInSeconds = 3600,
  ): Promise<string | null> {
    if (!this.client) return null;

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      });
      return await getSignedUrl(this.client, command, {
        expiresIn: expiresInSeconds,
      });
    } catch (error) {
      this.logger.error(`Signed download URL error: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Health probe — checks whether the client is configured.
   * A full bucket list call is avoided in the critical path.
   */
  async isHealthy(): Promise<{ status: 'up' | 'down' | 'unknown'; message?: string }> {
    if (!this.client) {
      return { status: 'unknown', message: 'S3 Storage not configured' };
    }
    return { status: 'up', message: `Bucket: ${this.bucket}` };
  }
}
