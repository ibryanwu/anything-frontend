const mockVideoUrls: Record<string, string> = {}
const mockVideoMimes: Record<string, string> = {}

export function rememberMockVideoAsset(objectKey: string, assetUrl: string, mimeType?: string) {
  mockVideoUrls[objectKey] = assetUrl
  if (mimeType) mockVideoMimes[objectKey] = mimeType
}

export function mockVideoAssetUrl(objectKey: string): string | null {
  return mockVideoUrls[objectKey] || null
}

export function mockVideoMimeType(objectKey: string): string | undefined {
  return mockVideoMimes[objectKey]
}
