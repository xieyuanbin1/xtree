import { useState } from 'react'
import { formatLatLng, isValidLatLng } from '../utils/map'
import MapPickerModal from './MapPickerModal'

interface Props {
  address: string
  lat: number | null
  lng: number | null
  onAddressChange: (value: string) => void
  onCoordsChange: (lat: number | null, lng: number | null) => void
  id?: string
  label?: string
  disabled?: boolean
}

export default function AddressMapField({
  address,
  lat,
  lng,
  onAddressChange,
  onCoordsChange,
  id = 'person-address',
  label = '家庭住址',
  disabled = false,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const hasCoords = lat !== null && lng !== null && isValidLatLng(lat, lng)

  return (
    <div className="form-field address-map-field">
      <label className="form-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        maxLength={255}
        placeholder="现居住地 / 家庭住址"
        value={address}
        onChange={(e) => onAddressChange(e.target.value)}
      />
      <div className="address-coords">
        <span className="address-coord-text">
          {hasCoords ? `已定位：${formatLatLng(lat, lng)}` : '未设置住址坐标'}
        </span>
        <div className="address-coord-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={disabled}
            onClick={() => setPickerOpen(true)}
          >
            {hasCoords ? '查看/调整地图' : '地图定位'}
          </button>
          {hasCoords && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={disabled}
              onClick={() => onCoordsChange(null, null)}
            >
              清除坐标
            </button>
          )}
        </div>
      </div>
      <span className="form-hint">可在地图上选点标记住址位置，坐标会随人物一起保存</span>
      {pickerOpen && (
        <MapPickerModal
          initialLat={lat}
          initialLng={lng}
          address={address}
          onSelect={(nextLat, nextLng) => onCoordsChange(nextLat, nextLng)}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}
