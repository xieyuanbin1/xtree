export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

export function parseLatLngInputs(
  latText: string,
  lngText: string,
): { lat: number; lng: number; error: null } | { lat: null; lng: null; error: string } {
  const latTrim = latText.trim()
  const lngTrim = lngText.trim()
  if (!latTrim || !lngTrim) {
    return { lat: null, lng: null, error: '请填写完整的纬度和经度' }
  }
  const lat = Number(latTrim)
  const lng = Number(lngTrim)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { lat: null, lng: null, error: '经纬度格式不正确' }
  }
  if (lat < -90 || lat > 90) {
    return { lat: null, lng: null, error: '纬度范围应为 -90 到 90' }
  }
  if (lng < -180 || lng > 180) {
    return { lat: null, lng: null, error: '经度范围应为 -180 到 180' }
  }
  return { lat, lng, error: null }
}

export function formatLatLng(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
}
