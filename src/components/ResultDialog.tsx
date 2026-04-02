import React, { useCallback, useEffect } from "react";
import type { TestResult } from "../App";

interface ResultDialogProps {
  result: TestResult | null;
  onClose: () => void;
}

const ResultDialog: React.FC<ResultDialogProps> = ({ result, onClose }) => {
  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (result) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [result, handleEscape]);

  if (!result) return null;

  const jsonStr =
    typeof result.attestation === "object"
      ? JSON.stringify(result.attestation, null, 2)
      : String(result.attestation);

  return (
    <div className="dialogMask" onClick={onClose} role="presentation">
      <div
        className="dialogContent"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogTitle"
      >
        <div className="dialogHeader">
          <h2 id="dialogTitle" className="dialogTitle">
            {result.type === "suc" ? "Proof result" : "Proof error"}
          </h2>
          <button
            type="button"
            className="dialogClose"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {result.type === "error" && result.title && (
          <section className="dialogErrorTitle">{result.title}</section>
        )}
        <section className="dialogCodeSection">
          <pre className="dialogPre">
            <code>{jsonStr}</code>
          </pre>
        </section>
      </div>
    </div>
  );
};

export default ResultDialog;
