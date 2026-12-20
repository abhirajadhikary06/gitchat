import { Injectable, BadRequestException } from '@nestjs/common';
import { StorageService } from '../../infrastructure/storage/storage.service';
import {
  MAX_IMAGE_SIZE,
  MAX_VIDEO_SIZE,
  MAX_AUDIO_SIZE,
  MAX_DOCUMENT_SIZE,
  MAX_AVATAR_SIZE,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_AUDIO_TYPES,
  ALLOWED_DOCUMENT_TYPES,
} from '@gitchat/shared';

@Injectable()
export class MediaService {
  constructor(private readonly storage: StorageService) {}

  async requestUpload(
    userId: string,
    data: {
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      purpose: 'avatar' | 'attachment' | 'sticker';
    },
  ) {
    this.validateFile(data);

    if (!this.storage.isAvailable) {
      throw new BadRequestException('Storage is not configured');
    }

    const folder =
      data.purpose === 'avatar'
        ? `avatars/${userId}`
        : data.purpose === 'sticker'
          ? `stickers/${userId}`
          : `attachments/${userId}`;

    const storageKey = this.storage.generateObjectKey(folder, data.fileName);
    const signed = await this.storage.createSignedUploadUrl(storageKey);

    if (!signed) {
      throw new BadRequestException('Failed to create upload URL');
    }

    return {
      storageKey,
      uploadUrl: signed.signedUrl,
      token: signed.token,
      path: signed.path,
      expiresIn: 300,
    };
  }

  async getDownloadUrl(storageKey: string, _userId: string) {
    // Authorization for specific attachments is enforced at the message layer.
    // This endpoint issues a short-lived signed URL after the caller has been authenticated.
    if (!this.storage.isAvailable) {
      throw new BadRequestException('Storage is not configured');
    }

    const url = await this.storage.createSignedDownloadUrl(storageKey, 3600);
    if (!url) throw new BadRequestException('Failed to create download URL');
    return { url, expiresIn: 3600 };
  }

  private validateFile(data: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    purpose: string;
  }) {
    if (!data.fileName || data.fileName.length > 255) {
      throw new BadRequestException('Invalid file name');
    }

    const isImage = (ALLOWED_IMAGE_TYPES as readonly string[]).includes(data.mimeType);
    const isVideo = (ALLOWED_VIDEO_TYPES as readonly string[]).includes(data.mimeType);
    const isAudio = (ALLOWED_AUDIO_TYPES as readonly string[]).includes(data.mimeType);
    const isDoc = (ALLOWED_DOCUMENT_TYPES as readonly string[]).includes(data.mimeType);

    // Generic attachments allow any MIME type under 9 MB
    if (data.purpose === 'attachment') {
      const MAX = 9 * 1024 * 1024;
      if (data.sizeBytes <= 0 || data.sizeBytes > MAX) {
        throw new BadRequestException(`Attachment must be between 1 and ${MAX} bytes (9 MB)`);
      }
      return; // no MIME restriction for general attachments
    }

    if (!isImage && !isVideo && !isAudio && !isDoc) {
      throw new BadRequestException(`MIME type not allowed: ${data.mimeType}`);
    }

    let maxSize = MAX_DOCUMENT_SIZE;
    if (data.purpose === 'avatar') maxSize = MAX_AVATAR_SIZE;
    else if (isImage) maxSize = MAX_IMAGE_SIZE;
    else if (isVideo) maxSize = MAX_VIDEO_SIZE;
    else if (isAudio) maxSize = MAX_AUDIO_SIZE;

    if (data.sizeBytes <= 0 || data.sizeBytes > maxSize) {
      throw new BadRequestException(
        `File size must be between 1 and ${maxSize} bytes`,
      );
    }
  }
}
