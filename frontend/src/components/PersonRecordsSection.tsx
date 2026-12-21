import { useMemo, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type {
  EventType,
  PersonEvent,
  PersonMedia,
  PersonSource,
  SourceReliability,
  SourceType,
} from '../types'
import { isCompleteValid } from '../utils/partialDate'
import ConfirmDialog from './ConfirmDialog'
import Modal from './Modal'
import PartialDateInput from './PartialDateInput'

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  migration: '迁徙',
  marriage: '婚嫁',
  education: '教育',
  career: '任职',
  honor: '荣誉',
  other: '其他',
}

const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  genealogy: '旧谱',
  oral: '口述',
  inscription: '碑文',
  certificate: '证件',
  archive: '档案',
  other: '其他',
}

const RELIABILITY_LABELS: Record<SourceReliability, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

interface EventDialogProps {
  personId: string
  event: PersonEvent | null
  onClose: () => void
}

function EventDialog({ personId, event, onClose }: EventDialogProps) {
  const createEvent = useGraphStore((s) => s.createEvent)
  const updateEvent = useGraphStore((s) => s.updateEvent)
  const [type, setType] = useState<EventType>(event?.type ?? 'migration')
  const [title, setTitle] = useState(event?.title ?? '')
  const [eventDate, setEventDate] = useState(event?.eventDate ?? '')
  const [location, setLocation] = useState(event?.location ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!title.trim()) {
      setError('请输入事件标题')
      return
    }
    if (!isCompleteValid(eventDate)) {
      setError('事件日期格式不正确')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const input = { type, title, eventDate, location, description }
      if (event) await updateEvent(event.id, input)
      else await createEvent(personId, input)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
      setSubmitting(false)
    }
  }

  return (
    <Modal title={event ? '编辑人物事件' : '添加人物事件'} onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="event-type">
              事件类型
            </label>
            <select
              id="event-type"
              value={type}
              onChange={(e) => setType(e.target.value as EventType)}
            >
              {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((key) => (
                <option key={key} value={key}>
                  {EVENT_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="event-title">
              事件标题
            </label>
            <input
              id="event-title"
              type="text"
              data-modal-autofocus
              maxLength={100}
              placeholder="如 迁居上海"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <PartialDateInput
            label="事件日期"
            value={eventDate}
            onChange={setEventDate}
            hint="可只填年份或年月，选填"
          />
          <div className="form-field">
            <label className="form-label" htmlFor="event-location">
              事件地点
            </label>
            <input
              id="event-location"
              type="text"
              maxLength={255}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="event-description">
              事件描述
            </label>
            <textarea
              id="event-description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中...' : '保存'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface SourceDialogProps {
  personId: string
  source: PersonSource | null
  onClose: () => void
}

function SourceDialog({ personId, source, onClose }: SourceDialogProps) {
  const createSource = useGraphStore((s) => s.createSource)
  const updateSource = useGraphStore((s) => s.updateSource)
  const [sourceType, setSourceType] = useState<SourceType>(source?.sourceType ?? 'genealogy')
  const [title, setTitle] = useState(source?.title ?? '')
  const [provider, setProvider] = useState(source?.provider ?? '')
  const [reliability, setReliability] = useState<SourceReliability>(
    source?.reliability ?? 'medium',
  )
  const [description, setDescription] = useState(source?.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!title.trim()) {
      setError('请输入来源名称')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const input = { sourceType, title, provider, reliability, description }
      if (source) await updateSource(source.id, input)
      else await createSource(personId, input)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
      setSubmitting(false)
    }
  }

  return (
    <Modal title={source ? '编辑资料来源' : '添加资料来源'} onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="source-type">
              来源类型
            </label>
            <select
              id="source-type"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as SourceType)}
            >
              {(Object.keys(SOURCE_TYPE_LABELS) as SourceType[]).map((key) => (
                <option key={key} value={key}>
                  {SOURCE_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="source-title">
              来源名称
            </label>
            <input
              id="source-title"
              type="text"
              data-modal-autofocus
              maxLength={100}
              placeholder="如 光绪年间族谱卷三"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="source-provider">
              提供人 / 保存人
            </label>
            <input
              id="source-provider"
              type="text"
              maxLength={100}
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </div>
          <div className="form-field">
            <span className="form-label">可信度</span>
            <div className="radio-group">
              {(Object.keys(RELIABILITY_LABELS) as SourceReliability[]).map((key) => (
                <label className="radio-option" key={key}>
                  <input
                    type="radio"
                    name="source-reliability"
                    checked={reliability === key}
                    onChange={() => setReliability(key)}
                  />
                  <span>{RELIABILITY_LABELS[key]}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="source-description">
              来源说明
            </label>
            <textarea
              id="source-description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中...' : '保存'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface MediaUploadDialogProps {
  personId: string
  onClose: () => void
}

function MediaUploadDialog({ personId, onClose }: MediaUploadDialogProps) {
  const uploadMedia = useGraphStore((s) => s.uploadMedia)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (uploading) return
    if (!file) {
      setError('请选择要上传的附件')
      return
    }
    setUploading(true)
    setError(null)
    try {
      await uploadMedia(personId, file, title)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败')
      setUploading(false)
    }
  }

  return (
    <Modal title="上传多媒体附件" onClose={onClose} closeDisabled={uploading}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="media-upload-file">
              选择文件
            </label>
            <input
              id="media-upload-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <span className="form-hint">
              支持 JPG / PNG / WebP / GIF 图片和 PDF 文档，单个文件不超过 10MB
            </span>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="media-upload-title">
              附件标题（选填）
            </label>
            <input
              id="media-upload-title"
              type="text"
              maxLength={100}
              placeholder="如 墓碑照片、旧谱扫描件"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={uploading}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={uploading}>
            {uploading ? '上传中...' : '上传'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface MediaRenameDialogProps {
  media: PersonMedia
  onClose: () => void
}

function MediaRenameDialog({ media, onClose }: MediaRenameDialogProps) {
  const updateMediaTitle = useGraphStore((s) => s.updateMediaTitle)
  const [title, setTitle] = useState(media.title ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await updateMediaTitle(media.id, title)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
      setSubmitting(false)
    }
  }

  return (
    <Modal title="重命名附件" onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="media-rename-title">
              附件标题
            </label>
            <input
              id="media-rename-title"
              type="text"
              data-modal-autofocus
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中...' : '保存'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface Props {
  personId: string
}

export default function PersonRecordsSection({ personId }: Props) {
  const eventsMap = useGraphStore((s) => s.events)
  const sourcesMap = useGraphStore((s) => s.sources)
  const mediaMap = useGraphStore((s) => s.media)
  const deleteEvent = useGraphStore((s) => s.deleteEvent)
  const deleteSource = useGraphStore((s) => s.deleteSource)
  const deleteMedia = useGraphStore((s) => s.deleteMedia)
  const showToast = useGraphStore((s) => s.showToast)

  const [eventDialog, setEventDialog] = useState<{ event: PersonEvent | null } | null>(null)
  const [sourceDialog, setSourceDialog] = useState<{ source: PersonSource | null } | null>(null)
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false)
  const [renameMedia, setRenameMedia] = useState<PersonMedia | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'event' | 'source' | 'media'
    id: string
    title: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const events = useMemo(
    () =>
      Object.values(eventsMap)
        .filter((e) => e.personId === personId)
        .sort((a, b) => {
          const ad = a.eventDate ?? ''
          const bd = b.eventDate ?? ''
          if (ad === bd) return a.createdAt.localeCompare(b.createdAt)
          if (!ad) return 1
          if (!bd) return -1
          return ad.localeCompare(bd)
        }),
    [eventsMap, personId],
  )
  const sources = useMemo(
    () => Object.values(sourcesMap).filter((s) => s.personId === personId),
    [sourcesMap, personId],
  )
  const media = useMemo(
    () => Object.values(mediaMap).filter((m) => m.personId === personId),
    [mediaMap, personId],
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    try {
      if (deleteTarget.kind === 'event') await deleteEvent(deleteTarget.id)
      else if (deleteTarget.kind === 'source') await deleteSource(deleteTarget.id)
      else await deleteMedia(deleteTarget.id)
      setDeleteTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className="detail-section">
        <div className="detail-section-head">
          <h3 className="detail-section-title">人物事件</h3>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setEventDialog({ event: null })}
          >
            添加事件
          </button>
        </div>
        {events.length === 0 ? (
          <div className="detail-empty">暂无事件记录</div>
        ) : (
          <ul className="record-list">
            {events.map((event) => (
              <li className="record-item" key={event.id}>
                <div className="record-item-body">
                  <div className="relation-main">
                    <span className="relation-tag record-tag">{EVENT_TYPE_LABELS[event.type]}</span>
                    <span className="record-title">{event.title}</span>
                  </div>
                  {(event.eventDate || event.location) && (
                    <div className="record-meta">
                      {event.eventDate && <span>{event.eventDate}</span>}
                      {event.location && <span>{event.location}</span>}
                    </div>
                  )}
                  {event.description && <div className="record-desc">{event.description}</div>}
                </div>
                <div className="relation-actions">
                  <button
                    type="button"
                    className="link-btn relation-action"
                    onClick={() => setEventDialog({ event })}
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    className="link-btn relation-action danger-link"
                    onClick={() =>
                      setDeleteTarget({ kind: 'event', id: event.id, title: event.title })
                    }
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="detail-section">
        <div className="detail-section-head">
          <h3 className="detail-section-title">资料来源</h3>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSourceDialog({ source: null })}
          >
            添加来源
          </button>
        </div>
        {sources.length === 0 ? (
          <div className="detail-empty">暂无资料来源</div>
        ) : (
          <ul className="record-list">
            {sources.map((source) => (
              <li className="record-item" key={source.id}>
                <div className="record-item-body">
                  <div className="relation-main">
                    <span className="relation-tag record-tag">
                      {SOURCE_TYPE_LABELS[source.sourceType]}
                    </span>
                    <span className="record-title">{source.title}</span>
                    <span className={`relation-tag reliability-${source.reliability}`}>
                      可信度{RELIABILITY_LABELS[source.reliability]}
                    </span>
                  </div>
                  {source.provider && (
                    <div className="record-meta">
                      <span>提供人：{source.provider}</span>
                    </div>
                  )}
                  {source.description && (
                    <div className="record-desc">{source.description}</div>
                  )}
                </div>
                <div className="relation-actions">
                  <button
                    type="button"
                    className="link-btn relation-action"
                    onClick={() => setSourceDialog({ source })}
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    className="link-btn relation-action danger-link"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'source',
                        id: source.id,
                        title: source.title,
                      })
                    }
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="detail-section">
        <div className="detail-section-head">
          <h3 className="detail-section-title">多媒体附件</h3>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setMediaDialogOpen(true)}
          >
            上传附件
          </button>
        </div>
        {media.length === 0 ? (
          <div className="detail-empty">暂无照片或文档附件</div>
        ) : (
          <ul className="media-list">
            {media.map((item) => (
              <li className="media-item" key={item.id}>
                {item.mediaType === 'image' ? (
                  <a
                    className="media-thumb"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    title="查看大图"
                  >
                    <img src={item.url} alt={item.title ?? item.fileName ?? '附件图片'} />
                  </a>
                ) : (
                  <span className="media-doc-badge" aria-hidden="true">
                    PDF
                  </span>
                )}
                <div className="media-info">
                  <div className="media-title">
                    {item.title || item.fileName || '未命名附件'}
                  </div>
                  <div className="record-meta">
                    <span>{item.mediaType === 'image' ? '图片' : '文档'}</span>
                    <span>{formatBytes(item.sizeBytes)}</span>
                    <a
                      className="link-btn media-open-link"
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      查看
                    </a>
                  </div>
                  <div className="media-actions">
                    <button
                      type="button"
                      className="link-btn relation-action"
                      onClick={() => setRenameMedia(item)}
                    >
                      重命名
                    </button>
                    <button
                      type="button"
                      className="link-btn relation-action danger-link"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'media',
                          id: item.id,
                          title: item.title || item.fileName || '未命名附件',
                        })
                      }
                    >
                      删除
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {eventDialog && (
        <EventDialog
          personId={personId}
          event={eventDialog.event}
          onClose={() => setEventDialog(null)}
        />
      )}
      {sourceDialog && (
        <SourceDialog
          personId={personId}
          source={sourceDialog.source}
          onClose={() => setSourceDialog(null)}
        />
      )}
      {mediaDialogOpen && (
        <MediaUploadDialog personId={personId} onClose={() => setMediaDialogOpen(false)} />
      )}
      {renameMedia && (
        <MediaRenameDialog media={renameMedia} onClose={() => setRenameMedia(null)} />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="删除记录"
          message={`确定删除「${deleteTarget.title}」吗？`}
          confirmText={deleting ? '删除中…' : '确认'}
          danger
          disabled={deleting}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null)
          }}
          onConfirm={() => {
            if (!deleting) void handleConfirmDelete()
          }}
        />
      )}
    </>
  )
}
