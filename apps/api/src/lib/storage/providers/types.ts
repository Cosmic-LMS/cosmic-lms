export interface UploadOptions {
  key: string
  body: Buffer | ReadableStream
  contentType: string
  contentLength: number
  metadata?: Record<string, string>
}

export interface UploadResult {
  success: boolean
  key?: string
  url?: string
  size?: number
  error?: string
}

export interface DeleteResult {
  success: boolean
  error?: string
}

export interface GetSignedUrlOptions {
  key: string
  expiresIn?: number // seconds, default 3600
  operation: 'getObject' | 'putObject'
}

export interface StorageProvider {
  name: string

  // Core operations
  upload(options: UploadOptions): Promise<UploadResult>
  delete(key: string): Promise<DeleteResult>
  deleteMany(keys: string[]): Promise<DeleteResult>
  exists(key: string): Promise<boolean>

  // URL generation
  getSignedUrl(options: GetSignedUrlOptions): Promise<string>
  getPublicUrl(key: string): string

  // Metadata
  getObjectSize(key: string): Promise<number>
  listObjects(prefix: string): Promise<{ key: string; size: number }[]>

  // Verification
  verify(): Promise<{ success: boolean; error?: string }>
}
