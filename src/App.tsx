import React, { useState, useCallback, useEffect } from "react";
import { Link } from "react-router-dom";
import { runZktlsTest } from "./utils/zktlsTest";
import { runNetworkTest } from "./utils/networkTest";
import ResultDialog from "./components/ResultDialog";

export type TestResult =
  | { type: "suc"; attestation: unknown }
  | { type: "error"; title: string; attestation: unknown };

const App: React.FC = () => {
  const [templateId, setTemplateId] = useState(
    () => import.meta.env.VITE_DEFAULT_TEMPLATE_ID || ""
  );
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [zktlsLoading, setZktlsLoading] = useState(false);
  const [networkLoading, setNetworkLoading] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);

  useEffect(() => {
    const check = () => setExtensionDetected(!!window.primus);
    check();
    const id = setInterval(check, 500);
    return () => clearInterval(id);
  }, []);

  const onZktlsTest = useCallback(async () => {
    if (!templateId.trim() || zktlsLoading || networkLoading) return;
    setZktlsLoading(true);
    setResult(null);
    try {
      const res = await runZktlsTest(templateId.trim());
      setResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setResult({
        type: "error",
        title: msg,
        attestation: err instanceof Error ? { stack: err.stack } : {},
      });
    } finally {
      setZktlsLoading(false);
    }
  }, [templateId, zktlsLoading, networkLoading]);

  const onNetworkTest = useCallback(async () => {
    if (!templateId.trim() || zktlsLoading || networkLoading) return;
    setNetworkLoading(true);
    setResult(null);
    try {
      const res = await runNetworkTest(templateId.trim());
      setResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setResult({
        type: "error",
        title: msg,
        attestation: err instanceof Error ? { stack: err.stack } : {},
      });
    } finally {
      setNetworkLoading(false);
    }
  }, [templateId, zktlsLoading, networkLoading]);

  const closeResult = useCallback(() => setResult(null), []);

  return (
    <div className="app">
      <header className="header">
        <h1>SDK Test App</h1>
        <nav className="headerNav">
          <Link to="/myDevelopment/listdaoSoak">ListDAO soak test</Link>
        </nav>
      </header>
      <main className="main">
        <section className="section">
          <label className="label">Template ID</label>
          <input
            type="text"
            className="input"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            placeholder="Enter template ID"
          />
        </section>
        <section className="section">
          <div className="extensionStatus">
            Extension:{" "}
            <span className={extensionDetected ? "statusOk" : "statusFail"}>
              {extensionDetected ? "Detected" : "Not detected"}
            </span>
          </div>
        </section>
        <section className="section actions">
          <button
            className="btn btnPrimary"
            onClick={onZktlsTest}
            disabled={
              !templateId.trim() ||
              zktlsLoading ||
              networkLoading ||
              !extensionDetected
            }
          >
            {zktlsLoading ? (
              <>
                <span className="spinner" /> Running…
              </>
            ) : (
              "Test zktls-js-sdk"
            )}
          </button>
          <button
            className="btn btnSecondary"
            onClick={onNetworkTest}
            disabled={
              !templateId.trim() ||
              zktlsLoading ||
              networkLoading ||
              !extensionDetected
            }
          >
            {networkLoading ? (
              <>
                <span className="spinner" /> Running…
              </>
            ) : (
              "Test network-js-sdk"
            )}
          </button>
        </section>
      </main>
      <ResultDialog result={result} onClose={closeResult} />
    </div>
  );
};

export default App;
