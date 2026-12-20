import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { MediaService } from './media.service';

describe('MediaService', () => {
  const mockStorage = {
    isAvailable: true,
    generateObjectKey: vi.fn().mockReturnValue('attachments/u1/uuid.png'),
    createSignedUploadUrl: vi.fn().mockResolvedValue({
      signedUrl: 'https://s3.example.com/upload',
      token: '',
      path: 'attachments/u1/uuid.png',
    }),
    createSignedDownloadUrl: vi.fn().mockResolvedValue('https://s3.example.com/download'),
  };

  let service: MediaService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStorage.isAvailable = true;
    service = new MediaService(mockStorage as any);
  });

  it('issues a signed upload URL for a valid image', async () => {
    const res = await service.requestUpload('u1', {
      fileName: 'photo.png',
      mimeType: 'image/png',
      sizeBytes: 1024,
      purpose: 'attachment',
    });
    expect(res.uploadUrl).toBe('https://s3.example.com/upload');
    expect(res.storageKey).toBe('attachments/u1/uuid.png');
  });

  it('rejects disallowed MIME types for avatars', async () => {
    await expect(
      service.requestUpload('u1', {
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
        purpose: 'avatar',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects when storage is unavailable', async () => {
    mockStorage.isAvailable = false;
    await expect(
      service.requestUpload('u1', {
        fileName: 'photo.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        purpose: 'attachment',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
