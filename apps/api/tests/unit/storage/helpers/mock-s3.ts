import { mock } from 'bun:test'

// Mock responses for S3 operations
export const mockS3Responses = {
  putObject: { $metadata: { httpStatusCode: 200 } },
  deleteObject: { $metadata: { httpStatusCode: 204 } },
  deleteObjects: { $metadata: { httpStatusCode: 200 }, Deleted: [] },
  headObject: {
    $metadata: { httpStatusCode: 200 },
    ContentLength: 1024,
    ContentType: 'image/png'
  },
  listObjectsV2: {
    $metadata: { httpStatusCode: 200 },
    Contents: [
      { Key: 'test/file1.png', Size: 1024 },
      { Key: 'test/file2.png', Size: 2048 },
    ]
  },
  notFound: {
    name: 'NotFound',
    $metadata: { httpStatusCode: 404 }
  }
}

// Create a mock S3 client
export function createMockS3Client() {
  const sendMock = mock(() => Promise.resolve(mockS3Responses.putObject))

  return {
    send: sendMock,
    mockResponses: mockS3Responses,
    // Helper to set next response
    setNextResponse: (response: any) => {
      sendMock.mockImplementationOnce(() => Promise.resolve(response))
    },
    // Helper to set error
    setNextError: (error: Error) => {
      sendMock.mockImplementationOnce(() => Promise.reject(error))
    }
  }
}

// Mock AWS SDK modules
export function mockAwsSdk() {
  const mockClient = createMockS3Client()

  return mock.module('@aws-sdk/client-s3', () => ({
    S3Client: class MockS3Client {
      send = mockClient.send
    },
    PutObjectCommand: class MockPutObjectCommand {
      constructor(public input: any) {}
    },
    DeleteObjectCommand: class MockDeleteObjectCommand {
      constructor(public input: any) {}
    },
    DeleteObjectsCommand: class MockDeleteObjectsCommand {
      constructor(public input: any) {}
    },
    GetObjectCommand: class MockGetObjectCommand {
      constructor(public input: any) {}
    },
    HeadObjectCommand: class MockHeadObjectCommand {
      constructor(public input: any) {}
    },
    ListObjectsV2Command: class MockListObjectsV2Command {
      constructor(public input: any) {}
    }
  }))
}

// Mock s3-request-presigner
export function mockS3Presigner() {
  return mock.module('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: mock(() => Promise.resolve('https://signed-url.example.com'))
  }))
}
