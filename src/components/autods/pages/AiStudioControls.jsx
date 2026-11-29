import {
  LuArrowDown,
  LuArrowDownLeft,
  LuArrowDownRight,
  LuArrowLeft,
  LuArrowRight,
  LuArrowUp,
  LuArrowUpLeft,
  LuArrowUpRight,
  LuCheck,
  LuChevronDown,
  LuCircleDot,
  LuImage,
  LuMinus,
  LuPlus,
  LuSparkles,
  LuUpload,
  LuX,
} from "react-icons/lu";
import { POSITIONS, POSITION_LABELS } from "./aiStudioConstants";

const POSITION_ICONS = {
  "top-left": LuArrowUpLeft,
  "top-center": LuArrowUp,
  "top-right": LuArrowUpRight,
  "middle-left": LuArrowLeft,
  center: LuCircleDot,
  "middle-right": LuArrowRight,
  "bottom-left": LuArrowDownLeft,
  "bottom-center": LuArrowDown,
  "bottom-right": LuArrowDownRight,
};

export function UploadField({ label, hint, preview, onChange, onClear, inputRef }) {
  return (
    <label className="ai-gen-hub__upload">
      <span className="ai-gen-hub__field-label">{label}</span>
      {preview ? (
        <div className="ai-gen-hub__upload-preview">
          <img src={preview} alt="Selected upload" />
          <button
            type="button"
            className="ai-gen-hub__upload-remove"
            onClick={(event) => {
              event.preventDefault();
              onClear();
            }}
          >
            <LuX />
          </button>
        </div>
      ) : (
        <div className="ai-gen-hub__upload-drop">
          <LuUpload />
          <span>{hint}</span>
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" onChange={onChange} />
    </label>
  );
}

export function RatioPicker({ options, value, onChange }) {
  return (
    <div className="ai-gen-hub__ratio-grid">
      {options.map((ratio) => (
        <button
          type="button"
          key={ratio}
          className={`ai-gen-hub__ratio-chip ${value === ratio ? "ai-gen-hub__ratio-chip--active" : ""}`}
          onClick={() => onChange(ratio)}
        >
          {ratio}
        </button>
      ))}
    </div>
  );
}

export function PositionPicker({ value, onChange }) {
  return (
    <div className="ai-gen-hub__position-grid">
      {POSITIONS.map((position) => {
        const Icon = POSITION_ICONS[position];
        return (
          <button
            type="button"
            key={position}
            className={`ai-gen-hub__position-cell ${value === position ? "ai-gen-hub__position-cell--active" : ""}`}
            onClick={() => onChange(position)}
          >
            <Icon />
            <span>{POSITION_LABELS[position]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SliderField({ label, value, min, max, step = 1, unit = "", onChange }) {
  return (
    <div className="ai-gen-hub__field">
      <span className="ai-gen-hub__field-label">
        {label} <em>{value}{unit}</em>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function Stepper({ value, min, max, onChange }) {
  return (
    <div className="ai-gen-hub__stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        <LuMinus />
      </button>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        <LuPlus />
      </button>
    </div>
  );
}

export function ReferenceImagePicker({
  images = [],
  valueId,
  promptIndex = 0,
  previousOutputs = [],
  isOpen,
  onToggle,
  onChange,
  hasError = false,
}) {
  // Normalize valueId to array of strings
  const selectedIds = Array.isArray(valueId)
    ? valueId.filter(Boolean)
    : valueId
    ? [valueId]
    : [];

  // Build previous outputs list (only available for promptIndex > 0)
  const prevOutputsList = [];
  if (promptIndex > 0) {
    for (let k = 0; k < promptIndex; k++) {
      const out = previousOutputs[k];
      prevOutputsList.push({
        id: `output-${k}`,
        promptIndex: k,
        promptNum: k + 1,
        preview: out?.preview || out?.remoteUrl || null,
      });
    }
  }

  // Determine button preview and label
  let buttonLabel = "Select Ref *";
  let buttonTooltip = "Select reference image (required)";
  const isSelected = selectedIds.length > 0;

  if (selectedIds.length === 1) {
    const singleId = selectedIds[0];
    if (typeof singleId === "string" && singleId.startsWith("output-")) {
      const k = parseInt(singleId.replace("output-", ""), 10);
      buttonLabel = `P${k + 1} Output`;
      buttonTooltip = `Reference: Prompt ${k + 1} Output`;
    } else {
      const imgIdx = images.findIndex((img) => img.id === singleId);
      buttonLabel = imgIdx >= 0 ? `Input ${imgIdx + 1}` : "Reference";
      buttonTooltip = imgIdx >= 0 ? `Reference: Input Image ${imgIdx + 1}` : "Reference";
    }
  } else if (selectedIds.length > 1) {
    buttonLabel = `${selectedIds.length} Refs`;
    const descriptions = selectedIds.map((id) => {
      if (typeof id === "string" && id.startsWith("output-")) {
        const k = parseInt(id.replace("output-", ""), 10);
        return `P${k + 1} Output`;
      }
      const imgIdx = images.findIndex((img) => img.id === id);
      return imgIdx >= 0 ? `Input ${imgIdx + 1}` : "Input";
    });
    buttonTooltip = `References: ${descriptions.join(", ")}`;
  }

  const handleToggleOption = (optId, isSinglePromptOne = false) => {
    if (isSinglePromptOne) {
      onChange([optId]);
      return;
    }
    const exists = selectedIds.includes(optId);
    const next = exists
      ? selectedIds.filter((id) => id !== optId)
      : [...selectedIds, optId];
    onChange(next);
  };

  const handleSelectAllOutputs = () => {
    const outputIds = prevOutputsList.map((o) => o.id);
    const nonOutputSelected = selectedIds.filter((id) => !id.startsWith("output-"));
    onChange([...nonOutputSelected, ...outputIds]);
  };

  const handleClearSelection = () => {
    onChange([]);
  };

  return (
    <div className="ai-gen-hub__ref-picker">
      <button
        type="button"
        className={`ai-gen-hub__ref-trigger ${hasError ? "ai-gen-hub__ref-trigger--error" : ""} ${
          !isSelected ? "ai-gen-hub__ref-trigger--empty" : "ai-gen-hub__ref-trigger--selected"
        }`}
        data-label={isSelected ? buttonLabel : ""}
        title={buttonTooltip}
        onClick={onToggle}
      >
        {selectedIds.length === 0 ? (
          <LuImage style={{ color: hasError ? "#ef4444" : "#f59e0b" }} />
        ) : selectedIds.length === 1 ? (
          (() => {
            const singleId = selectedIds[0];
            if (typeof singleId === "string" && singleId.startsWith("output-")) {
              const k = parseInt(singleId.replace("output-", ""), 10);
              const out = previousOutputs[k];
              const preview = out?.preview || out?.remoteUrl;
              return preview ? (
                <img src={preview} alt={`Prompt ${k + 1}`} />
              ) : (
                <LuSparkles style={{ color: "#8b5cf6" }} />
              );
            }
            const img = images.find((i) => i.id === singleId);
            return img?.preview ? (
              <img src={img.preview} alt="Reference" />
            ) : (
              <LuImage style={{ color: "#3b82f6" }} />
            );
          })()
        ) : (
          <span style={{ display: "inline-flex", alignItems: "center" }}>
            {selectedIds.slice(0, 3).map((id, sIdx) => {
              let preview = null;
              if (typeof id === "string" && id.startsWith("output-")) {
                const k = parseInt(id.replace("output-", ""), 10);
                preview = previousOutputs[k]?.preview || previousOutputs[k]?.remoteUrl;
              } else {
                const img = images.find((i) => i.id === id);
                preview = img?.preview;
              }
              return preview ? (
                <img
                  key={id}
                  src={preview}
                  alt=""
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 4,
                    objectFit: "cover",
                    border: "1.5px solid #ffffff",
                    marginLeft: sIdx > 0 ? -6 : 0,
                  }}
                />
              ) : (
                <span
                  key={id}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 4,
                    background: "#ede9fe",
                    color: "#6d28d9",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 10,
                    fontWeight: 700,
                    border: "1.5px solid #ffffff",
                    marginLeft: sIdx > 0 ? -6 : 0,
                  }}
                >
                  ⚡
                </span>
              );
            })}
          </span>
        )}
        <span className="ai-gen-hub__ref-label">{buttonLabel}</span>
        <LuChevronDown />
      </button>

      {isOpen && (
        <div
          className="ai-gen-hub__ref-menu"
          style={{
            width: 260,
            maxWidth: 300,
            maxHeight: 320,
            padding: 8,
            overflowY: "auto",
            zIndex: 999,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "4px 8px 6px",
              borderBottom: "1px solid #f1f5f9",
              marginBottom: 6,
            }}
          >
            <div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#334155",
                  display: "block",
                  letterSpacing: "0.3px",
                }}
              >
                Prompt {promptIndex + 1} Reference{promptIndex > 0 ? "s" : ""}
              </span>
              <span style={{ fontSize: 10, color: "#94a3b8" }}>
                {promptIndex === 0
                  ? "Select input image"
                  : "Pick previous output(s) or input"}
              </span>
            </div>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ef4444",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: "2px 6px",
                  borderRadius: 4,
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick shortcuts for Prompt 2+ */}
          {promptIndex > 0 && prevOutputsList.length > 1 && (
            <div style={{ marginBottom: 6, padding: "0 4px" }}>
              <button
                type="button"
                onClick={handleSelectAllOutputs}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "5px 8px",
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: "1px dashed #c4b5fd",
                  backgroundColor: "#f5f3ff",
                  color: "#6d28d9",
                  cursor: "pointer",
                }}
              >
                <LuSparkles style={{ fontSize: 12 }} />
                <span>Select All Previous Responses (P1–P{promptIndex})</span>
              </button>
            </div>
          )}

          {/* Previous Prompt Outputs Section (Only for Prompt 2+) */}
          {promptIndex > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: "#64748b",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  padding: "4px 8px",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <LuSparkles style={{ color: "#8b5cf6" }} />
                <span>Previous Responses (AI Outputs)</span>
              </div>
              {prevOutputsList.map((opt) => {
                const active = selectedIds.includes(opt.id);
                return (
                  <button
                    type="button"
                    key={opt.id}
                    className={`ai-gen-hub__ref-option ${active ? "ai-gen-hub__ref-option--active" : ""}`}
                    onClick={() => handleToggleOption(opt.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: active ? "1px solid #c4b5fd" : "1px solid transparent",
                      backgroundColor: active ? "#f5f3ff" : "transparent",
                      cursor: "pointer",
                      textAlign: "left",
                      marginBottom: 2,
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        border: active ? "1px solid #7c3aed" : "1px solid #cbd5e1",
                        backgroundColor: active ? "#7c3aed" : "#ffffff",
                        color: "#ffffff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11,
                        flexShrink: 0,
                      }}
                    >
                      {active && <LuCheck />}
                    </span>
                    {opt.preview ? (
                      <img
                        src={opt.preview}
                        alt={`Output ${opt.promptNum}`}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 4,
                          objectFit: "cover",
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 4,
                          backgroundColor: "#ede9fe",
                          color: "#7c3aed",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          flexShrink: 0,
                        }}
                      >
                        <LuSparkles />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong
                        style={{
                          display: "block",
                          fontSize: 12,
                          color: active ? "#6d28d9" : "#1e293b",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Prompt {opt.promptNum} Output
                      </strong>
                      <span
                        style={{
                          fontSize: 10,
                          color: opt.preview ? "#16a34a" : "#94a3b8",
                        }}
                      >
                        {opt.preview ? "✓ Generated response" : "Will use output from step " + opt.promptNum}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Input Images Section */}
          <div>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: "#64748b",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                padding: "4px 8px",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <LuImage style={{ color: "#3b82f6" }} />
              <span>Input Images (Step 1)</span>
            </div>
            {images.length === 0 ? (
              <div style={{ padding: "8px 12px", fontSize: 11, color: "#94a3b8", textAlign: "center" }}>
                Upload input images above first
              </div>
            ) : (
              images.map((image, index) => {
                const active = selectedIds.includes(image.id);
                return (
                  <button
                    type="button"
                    key={image.id}
                    className={`ai-gen-hub__ref-option ${active ? "ai-gen-hub__ref-option--active" : ""}`}
                    onClick={() => handleToggleOption(image.id, promptIndex === 0)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: active ? "1px solid #bfdbfe" : "1px solid transparent",
                      backgroundColor: active ? "#eff6ff" : "transparent",
                      cursor: "pointer",
                      textAlign: "left",
                      marginBottom: 2,
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        border: active ? "1px solid #2563eb" : "1px solid #cbd5e1",
                        backgroundColor: active ? "#2563eb" : "#ffffff",
                        color: "#ffffff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11,
                        flexShrink: 0,
                      }}
                    >
                      {active && <LuCheck />}
                    </span>
                    <img
                      src={image.preview}
                      alt={`Input ${index + 1}`}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 4,
                        objectFit: "cover",
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong
                        style={{
                          display: "block",
                          fontSize: 12,
                          color: active ? "#1e40af" : "#1e293b",
                          fontWeight: 600,
                        }}
                      >
                        Input Image {index + 1}
                      </strong>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer close button */}
          <div style={{ borderTop: "1px solid #f1f5f9", marginTop: 6, paddingTop: 6, textAlign: "right" }}>
            <button
              type="button"
              onClick={onToggle}
              style={{
                background: "#3b82f6",
                color: "#ffffff",
                border: "none",
                borderRadius: 6,
                padding: "4px 12px",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
