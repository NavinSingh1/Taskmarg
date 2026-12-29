import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { env } from '../config/env.js';

interface Store { put(key: string, body: Buffer, type: string): Promise<void>; open(key: string): Promise<Readable>; remove(key: string): Promise<void> }

class DiskStore implements Store {
  private readonly root = resolve('.uploads');
  private path(key: string) {
    const path = resolve(join(this.root, key));
    if (!path.startsWith(this.root + sep)) throw new Error('Invalid storage key');
    return path;
  }
  async put(key: string, body: Buffer) {
    await mkdir(dirname(this.path(key)), { recursive: true });
    await writeFile(this.path(key), body);
  }
  async open(key: string) {
    await stat(this.path(key));
    return createReadStream(this.path(key));
  }
  remove(key: string) { return rm(this.path(key), { force: true }); }
}

class S3Store implements Store {
  private readonly client = new S3Client({
    region: env.files.region, endpoint: env.files.endpoint, forcePathStyle: !!env.files.endpoint,
    ...(env.files.accessKeyId && env.files.secretAccessKey ? { credentials: { accessKeyId: env.files.accessKeyId, secretAccessKey: env.files.secretAccessKey } } : {}),
  });
  constructor(private readonly bucket: string) {}
  async put(key: string, body: Buffer, type: string) { await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: type })); }
  async open(key: string) { return (await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))).Body as Readable; }
  async remove(key: string) { await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })); }
}

/** Keeps files on S3 (or a compatible service) when S3_BUCKET is set, otherwise on disk in .uploads. */
@Injectable()
export class StorageService implements Store {
  private readonly store: Store = env.files.bucket ? new S3Store(env.files.bucket) : new DiskStore();
  put(key: string, body: Buffer, type: string) { return this.store.put(key, body, type); }
  open(key: string) { return this.store.open(key); }
  remove(key: string) { return this.store.remove(key); }
}
