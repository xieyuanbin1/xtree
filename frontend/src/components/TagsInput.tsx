import { useState, type KeyboardEvent } from 'react'

const SUGGESTIONS = ['入赘', '外嫁', '随母姓', '承祧', '出继', '迁居', '侨居']

interface Props {
  value: string[]
  onChange: (tags: string[]) => void
}

export default function TagsInput({ value, onChange }: Props) {
  const [draft, setDraft] = useState('')

  const addTag = (raw: string) => {
    const tag = raw.trim()
    if (!tag) return
    if (value.includes(tag)) {
      setDraft('')
      return
    }
    if (value.length >= 30) return
    onChange([...value, tag])
    setDraft('')
  }

  const removeTag = (tag: string) => {
    onChange(value.filter((item) => item !== tag))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag(draft)
    }
  }

  return (
    <div className="form-field">
      <span className="form-label">历史标签（选填）</span>
      {value.length > 0 && (
        <div className="tag-list" aria-label="已添加标签">
          {value.map((tag) => (
            <span className="tag-chip" key={tag}>
              {tag}
              <button
                type="button"
                className="tag-remove"
                aria-label={`移除标签 ${tag}`}
                onClick={() => removeTag(tag)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="tag-input-row">
        <input
          id="drawer-edit-tag-input"
          type="text"
          maxLength={30}
          placeholder="输入标签后回车，或用逗号分隔"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="button" className="btn" onClick={() => addTag(draft)}>
          添加
        </button>
      </div>
      <div className="tag-suggestions">
        {SUGGESTIONS.filter((s) => !value.includes(s)).map((tag) => (
          <button
            type="button"
            key={tag}
            className="tag-suggestion"
            onClick={() => addTag(tag)}
          >
            + {tag}
          </button>
        ))}
      </div>
      <span className="form-hint">
        可用于标注入赘、外嫁、随母姓、承祧、出继等历史身份
      </span>
    </div>
  )
}
