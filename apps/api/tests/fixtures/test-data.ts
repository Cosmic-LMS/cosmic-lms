export const TEST_TENANT_ID = 'test-tenant-storage'
export const TEST_USER_ID = 'test-user-storage'
export const TEST_EMAIL = 'test-storage@example.com'
export const TEST_FILE_PREFIX = 'test-upload/' // Prefix для тестовых файлов, упрощает очистку

// Используем обычные env переменные (те же что для dev)
export function getStorageConfigFromEnv() {
  return {
    region: process.env.AWS_REGION,
    bucket: process.env.S3_BUCKET,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    cloudfrontUrl: process.env.CLOUDFRONT_URL,
  }
}

// Проверка что storage сконфигурирован
export function isStorageConfigured(): boolean {
  const config = getStorageConfigFromEnv()
  return !!(config.region && config.bucket && config.accessKeyId && config.secretAccessKey)
}

// Генерация тестового изображения (простой PNG)
export function generateTestImage(width: number = 100, height: number = 100): Buffer {
  // PNG header + simple image data
  const png = Buffer.alloc(width * height * 4 + 100)
  // PNG signature
  png.write('\x89PNG\r\n\x1a\n', 0)
  return png
}

// Генерация большого изображения для тестов resize
export function generateLargeTestImage(): Buffer {
  return generateTestImage(3000, 3000)
}
