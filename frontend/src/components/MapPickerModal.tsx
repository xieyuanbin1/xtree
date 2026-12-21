import { useCallback, useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatLatLng, isValidLatLng, parseLatLngInputs } from '../utils/map'
import Modal from './Modal'

interface Props {
  initialLat: number | null
  initialLng: number | null
  address?: string
  readOnly?: boolean
  onSelect: (lat: number, lng: number) => void
  onClose: () => void
}

const DEFAULT_CENTER: [number, number] = [35.8617, 104.1954]

export default function MapPickerModal({
  initialLat,
  initialLng,
  address = '',
  readOnly = false,
  onSelect,
  onClose,
}: Props) {
  const hasInitial =
    initialLat !== null &&
    initialLng !== null &&
    isValidLatLng(initialLat, initialLng)

  const [latInput, setLatInput] = useState(
    hasInitial ? String(Number(initialLat.toFixed(6))) : '',
  )
  const [lngInput, setLngInput] = useState(
    hasInitial ? String(Number(initialLng.toFixed(6))) : '',
  )
  const [searchText, setSearchText] = useState(address)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.CircleMarker | null>(null)

  const placeMarker = useCallback((lat: number, lng: number, recenter: boolean) => {
    const map = mapRef.current
    if (!map) return
    const point: [number, number] = [lat, lng]
    if (!markerRef.current) {
      markerRef.current = L.circleMarker(point, {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#2f6fed',
        fillOpacity: 1,
      }).addTo(map)
    } else {
      markerRef.current.setLatLng(point)
    }
    if (recenter) {
      map.setView(point, Math.max(map.getZoom(), 13))
    }
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const initialCenter: [number, number] = hasInitial
      ? [initialLat as number, initialLng as number]
      : DEFAULT_CENTER
    const map = L.map(container, {
      center: initialCenter,
      zoom: hasInitial ? 13 : 4,
      zoomControl: true,
      attributionControl: true,
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)
    if (!readOnly) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const lat = Number(event.latlng.lat.toFixed(6))
        const lng = Number(event.latlng.lng.toFixed(6))
        setLatInput(String(lat))
        setLngInput(String(lng))
        setError(null)
        placeMarker(lat, lng, false)
      })
    }
    mapRef.current = map
    if (hasInitial) {
      placeMarker(initialLat as number, initialLng as number, false)
    }
    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // Initial coordinates are only read when creating the map instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const applyManualCoords = (recenter: boolean): { lat: number; lng: number } | null => {
    const parsed = parseLatLngInputs(latInput, lngInput)
    if (parsed.lat === null || parsed.lng === null) {
      setError(parsed.error)
      return null
    }
    setError(null)
    placeMarker(parsed.lat, parsed.lng, recenter)
    return { lat: parsed.lat, lng: parsed.lng }
  }

  const handleLocate = () => {
    const result = applyManualCoords(true)
    if (result) {
      setLatInput(String(Number(result.lat.toFixed(6))))
      setLngInput(String(Number(result.lng.toFixed(6))))
    }
  }

  const handleConfirm = () => {
    const result = applyManualCoords(false)
    if (!result) return
    onSelect(
      Number(result.lat.toFixed(6)),
      Number(result.lng.toFixed(6)),
    )
    onClose()
  }

  const handleSearch = async () => {
    const query = searchText.trim()
    if (!query) {
      setError('请输入要搜索的地址或地名')
      return
    }
    if (searching) return
    setSearching(true)
    setError(null)
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error('search failed')
      const data: unknown = await res.json()
      const first = Array.isArray(data) ? data[0] : null
      const lat = first && typeof first === 'object' ? Number((first as { lat?: unknown }).lat) : NaN
      const lng = first && typeof first === 'object' ? Number((first as { lon?: unknown }).lon) : NaN
      if (!isValidLatLng(lat, lng)) {
        setError('未找到匹配地点，请尝试更具体的地址或直接在地图上选点')
        return
      }
      setLatInput(String(Number(lat.toFixed(6))))
      setLngInput(String(Number(lng.toFixed(6))))
      placeMarker(lat, lng, true)
    } catch {
      setError('地址搜索失败，请检查网络或直接点击地图选点')
    } finally {
      setSearching(false)
    }
  }

  const hasPendingCoords = latInput.trim() !== '' && lngInput.trim() !== ''

  return (
    <Modal title={readOnly ? '住址地图' : '住址地图定位'} onClose={onClose} className="map-picker-modal">
      <div className="modal-body map-picker-body">
        {!readOnly && (
          <div className="map-search">
            <label className="form-label" htmlFor="map-search-input">
              搜索地址（可选）
            </label>
            <div className="map-search-row">
              <input
                id="map-search-input"
                type="text"
                maxLength={200}
                placeholder="输入省市区、街道或地名"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleSearch()
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                disabled={searching}
                onClick={() => void handleSearch()}
              >
                {searching ? '搜索中…' : '搜索'}
              </button>
            </div>
            <span className="form-hint">
              搜索会向 OpenStreetMap 服务发送查询；也可以直接点击地图选点
            </span>
          </div>
        )}
        {readOnly && address.trim() && (
          <div className="map-address-note">{address}</div>
        )}
        <div
          ref={containerRef}
          className="map-picker-canvas"
          data-testid="map-picker-canvas"
          aria-label="住址地图"
        />
        {!readOnly ? (
          <>
            <div className="map-coord-row">
              <div className="form-field">
                <label className="form-label" htmlFor="map-lat-input">
                  纬度
                </label>
                <input
                  id="map-lat-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="-90 ~ 90"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="map-lng-input">
                  经度
                </label>
                <input
                  id="map-lng-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="-180 ~ 180"
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                />
              </div>
              <button type="button" className="btn map-locate-btn" onClick={handleLocate}>
                定位到坐标
              </button>
            </div>
            {hasPendingCoords && !error && (
              <div className="map-coord-preview">
                当前坐标：{formatLatLng(Number(latInput) || 0, Number(lngInput) || 0)}
              </div>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
          </>
        ) : (
          <div className="map-coord-preview">
            坐标：{formatLatLng(initialLat as number, initialLng as number)}
          </div>
        )}
      </div>
      <div className="modal-footer">
        {readOnly ? (
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn primary" onClick={handleConfirm}>
              使用此坐标
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
