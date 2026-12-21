export default function Legend() {
  return (
    <div className="legend" role="group" aria-label="图例">
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="14" viewBox="0 0 36 14" aria-hidden="true" focusable="false">
          <line x1="2" y1="7" x2="34" y2="7" className="edge spouse" strokeWidth="2" />
        </svg>
        <span>配偶</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="14" viewBox="0 0 36 14" aria-hidden="true" focusable="false">
          <line x1="2" y1="7" x2="34" y2="7" className="edge spouse divorced" strokeWidth="2" />
        </svg>
        <span>离异</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="16" viewBox="0 0 36 16" aria-hidden="true" focusable="false">
          <path d="M2 2 L2 8 L34 8 L34 14" className="edge family biological" strokeWidth="2" />
        </svg>
        <span>生父母子女</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="16" viewBox="0 0 36 16" aria-hidden="true" focusable="false">
          <path d="M2 2 L2 8 L34 8 L34 14" className="edge family adoptive" strokeWidth="2" />
          <text x="18" y="6" className="edge-label legend-label">养</text>
        </svg>
        <span>养父母子女</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="16" viewBox="0 0 36 16" aria-hidden="true" focusable="false">
          <path d="M2 2 L2 8 L34 8 L34 14" className="edge family step" strokeWidth="2" />
          <text x="18" y="6" className="edge-label step legend-label">继</text>
        </svg>
        <span>继父母子女</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="16" viewBox="0 0 36 16" aria-hidden="true" focusable="false">
          <path d="M2 2 L2 8 L34 8 L34 14" className="edge family foster" strokeWidth="2" />
          <text x="18" y="6" className="edge-label foster legend-label">寄</text>
        </svg>
        <span>寄养父母子女</span>
      </div>
      <div className="legend-item">
        <svg className="legend-swatch" width="36" height="16" viewBox="0 0 36 16" aria-hidden="true" focusable="false">
          <path d="M2 2 L2 8 L34 8 L34 14" className="edge family heir" strokeWidth="2" />
          <text x="18" y="6" className="edge-label heir legend-label">嗣</text>
        </svg>
        <span>嗣父母子女</span>
      </div>
      <div className="legend-item">
        <span className="legend-card legend-card-male" aria-hidden="true" />
        <span>男</span>
      </div>
      <div className="legend-item">
        <span className="legend-card legend-card-female" aria-hidden="true" />
        <span>女</span>
      </div>
      <div className="legend-item">
        <span className="legend-card legend-card-unknown" aria-hidden="true" />
        <span>未知</span>
      </div>
      <div className="legend-item">
        <span className="legend-card" aria-hidden="true" />
        <span>已故</span>
      </div>
      <div
        className="legend-item legend-hint"
        title="按住 Shift 拖拽空白处框选多张卡片，选中后拖动任一卡片可整体移动"
      >
        <span>Shift + 拖拽框选</span>
      </div>
    </div>
  )
}
