import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  Modal,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { PrimusZKTLS } from "@/lib/zktls-sdk";
import {
  LISTDAO_SOAK_PRESETS,
  applyListdaoTemplateOptions,
} from "@/lib/listdaoAttRequestConfig";
import "./ListdaoSoak.css";

const LISTDAO_TEMPLATE_IDS = new Set(
  LISTDAO_SOAK_PRESETS.map((p) => p.templateId).filter(Boolean)
);

export type ListdaoResultRow = {
  key: string;
  t: string;
  round: number;
  presetIndex: number;
  presetName: string;
  status: "success" | "failed";
  durationMs: number;
  code?: string;
  message?: string;
  detail: unknown;
};

/** Matches backend-style aggregates: per code, total count + breakdown by preset. */
export type FailByCodeEntry = {
  total: number;
  details: Record<string, number>;
};

function computeFailByCode(
  rows: ListdaoResultRow[]
): Record<string, FailByCodeEntry> {
  const failByCode: Record<string, FailByCodeEntry> = {};
  for (const r of rows) {
    if (r.status !== "failed") continue;
    const code =
      r.code != null && String(r.code) !== "" ? String(r.code) : "__none__";
    if (!failByCode[code]) {
      failByCode[code] = { total: 0, details: {} };
    }
    const entry = failByCode[code];
    entry.total += 1;
    const preset = r.presetName || "unknown";
    entry.details[preset] = (entry.details[preset] ?? 0) + 1;
  }
  return failByCode;
}

const PROOF_GAP_MS = 5000;

/** Matches @/lib/zktls-sdk: dev uses @superorange/zka-js-sdk, prod uses @primuslabs/zktls-js-sdk. */
const USE_ZKA_DEV_SDK = import.meta.env.MODE === "development";

/** Positive minutes → attestation timeout in ms (e.g. 1 → 60_000). Empty/invalid → undefined (SDK default). */
function parseMinutesToTimeoutMs(text: string): number | undefined {
  const t = text.trim();
  if (t === "") return undefined;
  const minutes = Number(t);
  if (!Number.isFinite(minutes) || minutes <= 0) return undefined;
  return minutes * 60 * 1000;
}

/** Default comma-separated halt codes; parsed as an array-like set — any one match pauses the run. */
const DEFAULT_HALT_ON_CODES_TEXT =
  "20001,00002,00000,30004,50005,99999";

/** Split input by comma into distinct codes (OR semantics: failure matches if it equals any code). */
function parseHaltCodes(text: string): Set<string> {
  const set = new Set<string>();
  for (const part of text.split(",")) {
    const t = part.trim();
    if (t) set.add(t);
  }
  return set;
}

/** True if failure `code` equals any entry in the halt list (string or same numeric value, e.g. 00002 vs 2). */
function failureCodeShouldHalt(
  code: string | undefined,
  haltSet: Set<string>
): boolean {
  if (haltSet.size === 0 || code == null) return false;
  const s = String(code).trim();
  if (s === "") return false;
  if (haltSet.has(s)) return true;
  const n = Number(s);
  if (!Number.isFinite(n)) return false;
  for (const h of haltSet) {
    const hn = Number(h);
    if (Number.isFinite(hn) && hn === n) return true;
  }
  return false;
}

type SingleTryRowState = {
  loading: boolean;
  row: ListdaoResultRow | null;
};

async function delayUntilGapOrStop(
  ms: number,
  shouldStop: () => boolean
): Promise<void> {
  const step = 200;
  let elapsed = 0;
  while (elapsed < ms) {
    if (shouldStop()) return;
    const chunk = Math.min(step, ms - elapsed);
    await new Promise<void>((r) => setTimeout(r, chunk));
    elapsed += chunk;
  }
}

const ListdaoSoak: React.FC = () => {
  const zktlsRef = useRef<InstanceType<typeof PrimusZKTLS> | null>(null);
  const stopRef = useRef(false);
  const roundRef = useRef(0);
  const rowSeqRef = useRef(0);

  const [rows, setRows] = useState<ListdaoResultRow[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [endedAt, setEndedAt] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailJson, setDetailJson] = useState<string>("");
  const [detailTitle, setDetailTitle] = useState<string>("Detail");
  const [singleTryByPreset, setSingleTryByPreset] = useState<
    Record<string, SingleTryRowState>
  >({});
  const [singleTryBusy, setSingleTryBusy] = useState(false);
  const singleTryBusyRef = useRef(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [haltOnCodesText, setHaltOnCodesText] = useState(
    DEFAULT_HALT_ON_CODES_TEXT
  );
  const haltOnCodesTextRef = useRef(haltOnCodesText);
  haltOnCodesTextRef.current = haltOnCodesText;

  const [proofTimeoutMinutesText, setProofTimeoutMinutesText] = useState("2");
  const proofTimeoutMinutesRef = useRef(proofTimeoutMinutesText);
  proofTimeoutMinutesRef.current = proofTimeoutMinutesText;

  const [soakPresetSelection, setSoakPresetSelection] = useState<string[]>(() =>
    LISTDAO_SOAK_PRESETS.map((p) => p.presetName)
  );
  const soakPresetSelectionRef = useRef(soakPresetSelection);
  soakPresetSelectionRef.current = soakPresetSelection;

  const proofTimeoutPreviewMs = useMemo(
    () => parseMinutesToTimeoutMs(proofTimeoutMinutesText),
    [proofTimeoutMinutesText]
  );

  useEffect(() => {
    const check = () => setExtensionDetected(!!window.primus);
    check();
    const id = setInterval(check, 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    stopRef.current = false;
    const appId = import.meta.env.VITE_APP_ID;
    const appSecret = import.meta.env.VITE_APP_SECRET;

    if (!appId || !appSecret) {
      setInitError("Set VITE_APP_ID and VITE_APP_SECRET in .env");
      setSdkReady(false);
      return;
    }

    (async () => {
      try {
        const sdk = new PrimusZKTLS();
        await sdk.init(appId, appSecret);
        if (!cancelled) {
          zktlsRef.current = sdk;
          setSdkReady(true);
          setInitError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setSdkReady(false);
          setInitError(e instanceof Error ? e.message : String(e));
        }
      }
    })();

    return () => {
      cancelled = true;
      stopRef.current = true;
    };
  }, []);

  const summary = useMemo(() => {
    const totalProofs = rows.length;
    const totalSuccess = rows.filter((r) => r.status === "success").length;
    const totalFail = totalProofs - totalSuccess;
    const successRatePct = totalProofs
      ? Number(((totalSuccess / totalProofs) * 100).toFixed(4))
      : 0;
    const durationSum = rows.reduce((s, r) => s + r.durationMs, 0);
    const avgProofDurationMs = totalProofs
      ? Number((durationSum / totalProofs).toFixed(2))
      : 0;
    return {
      endedAt,
      completedRounds,
      totalProofs,
      totalSuccess,
      totalFail,
      successRatePct,
      avgProofDurationMs,
      failByCode: computeFailByCode(rows),
    };
  }, [rows, completedRounds, endedAt]);

  const executeProofForPreset = useCallback(
    async (
      presetIndex: number,
      round: number
    ): Promise<ListdaoResultRow> => {
      const preset = LISTDAO_SOAK_PRESETS[presetIndex];
      const t0 = performance.now();
      const timeoutMs = parseMinutesToTimeoutMs(proofTimeoutMinutesRef.current);

      if (!preset.templateId) {
        return {
          key: `${Date.now()}-${rowSeqRef.current++}`,
          t: new Date().toISOString(),
          round,
          presetIndex,
          presetName: preset.presetName,
          status: "failed",
          durationMs: 0,
          code: "CONFIG",
          message: "Missing template id (set VITE_* template env vars)",
          detail: {
            code: "CONFIG",
            message: "Missing template id",
          },
        };
      }

      try {
        const zktls = zktlsRef.current;
        if (!zktls) {
          throw Object.assign(new Error("SDK not initialized"), {
            code: "SDK",
          });
        }
        const genOptions = {
          closeDataSourceOnProofComplete: true as const,
          ...(timeoutMs !== undefined ? { timeout: timeoutMs } : {}),
        };
        const attRequest = USE_ZKA_DEV_SDK
          ? zktls.generateRequestParams(
              preset.templateId,
              undefined,
              timeoutMs,
              genOptions
            )
          : zktls.generateRequestParams(
              preset.templateId,
              undefined,
              timeoutMs
            );
        applyListdaoTemplateOptions(attRequest, preset.templateId);
        attRequest.setAttMode({ algorithmType: "proxytls" });
        const signParams = attRequest.toJsonString();
        const signed = await zktls.sign(signParams);
        const attestation = await zktls.startAttestation(signed);
        if (LISTDAO_TEMPLATE_IDS.has(preset.templateId)) {
          zktls.getAllJsonResponse(attestation.requestid);
          zktls.getPrivateData(attestation.requestid);
        }
        const durationMs = Math.round(performance.now() - t0);
        return {
          key: `${Date.now()}-${rowSeqRef.current++}`,
          t: new Date().toISOString(),
          round,
          presetIndex,
          presetName: preset.presetName,
          status: "success",
          durationMs,
          detail: { verified: true, attestation },
        };
      } catch (e: unknown) {
        const err = e as {
          code?: string | number;
          message?: string;
          data?: unknown;
        };
        const durationMs = Math.round(performance.now() - t0);
        const code =
          err.code != null && err.code !== "" ? String(err.code) : undefined;
        let data = err.data;
        if (typeof data === "string") {
          try {
            data = JSON.parse(data);
          } catch {
            /* keep */
          }
        }
        const message = err.message ?? String(e);
        return {
          key: `${Date.now()}-${rowSeqRef.current++}`,
          t: new Date().toISOString(),
          round,
          presetIndex,
          presetName: preset.presetName,
          status: "failed",
          durationMs,
          code,
          message,
          detail: { code: code ?? "", message, data },
        };
      }
    },
    []
  );

  const runLoop = useCallback(async () => {
    const haltSet = parseHaltCodes(haltOnCodesTextRef.current);
    const selected = new Set(soakPresetSelectionRef.current);
    const presetIndicesForCycle = LISTDAO_SOAK_PRESETS.map((p, i) =>
      selected.has(p.presetName) ? i : -1
    ).filter((i) => i >= 0);

    stopRef.current = false;
    setIsRunning(true);
    try {
      while (!stopRef.current) {
        let proofsThisCycle = 0;
        const expectedThisCycle = presetIndicesForCycle.length;
        if (expectedThisCycle === 0) break;
        for (const presetIndex of presetIndicesForCycle) {
          if (stopRef.current) break;
          const row = await executeProofForPreset(
            presetIndex,
            roundRef.current
          );
          setRows((prev) => [...prev, row]);
          setEndedAt(row.t);
          proofsThisCycle++;
          if (failureCodeShouldHalt(row.code, haltSet)) {
            stopRef.current = true;
          }
          if (!stopRef.current) {
            await delayUntilGapOrStop(PROOF_GAP_MS, () => stopRef.current);
          }
        }
        if (proofsThisCycle === expectedThisCycle) {
          setCompletedRounds((c) => c + 1);
          roundRef.current += 1;
        }
      }
    } finally {
      setIsRunning(false);
    }
  }, [executeProofForPreset]);

  const onStart = useCallback(() => {
    if (isRunning || !sdkReady || !extensionDetected) return;
    void runLoop();
  }, [
    extensionDetected,
    isRunning,
    runLoop,
    sdkReady,
    
  ]);

  const onStop = useCallback(() => {
    stopRef.current = true;
  }, []);

  const canTrySingle =
    sdkReady && extensionDetected && !initError && !isRunning;

  const onTryPreset = useCallback(
    async (presetIndex: number) => {
      if (isRunning || singleTryBusyRef.current) return;
      if (!sdkReady || !extensionDetected || initError) return;
      const preset = LISTDAO_SOAK_PRESETS[presetIndex];
      const name = preset.presetName;
      singleTryBusyRef.current = true;
      setSingleTryBusy(true);
      setSingleTryByPreset((prev) => ({
        ...prev,
        [name]: { loading: true, row: null },
      }));
      try {
        const row = await executeProofForPreset(presetIndex, -1);
        setSingleTryByPreset((prev) => ({
          ...prev,
          [name]: { loading: false, row },
        }));
      } finally {
        singleTryBusyRef.current = false;
        setSingleTryBusy(false);
      }
    },
    [
      executeProofForPreset,
      extensionDetected,
      initError,
      isRunning,
      sdkReady,
    ]
  );

  const openSingleTryDetail = useCallback(
    (row: ListdaoResultRow, presetLabel: string) => {
      setDetailTitle(`Details — ${presetLabel}`);
      try {
        if (row.status === "success") {
          const d = row.detail as { attestation?: unknown };
          setDetailJson(
            JSON.stringify(
              {
                outcome: "Success",
                attestation: d?.attestation ?? row.detail,
              },
              null,
              2
            )
          );
        } else {
          setDetailJson(
            JSON.stringify(
              {
                outcome: "Failure",
                errorCode: row.code ?? "—",
                message: row.message ?? "",
                detail: row.detail,
              },
              null,
              2
            )
          );
        }
      } catch {
        setDetailJson(String(row.detail));
      }
      setDetailOpen(true);
    },
    []
  );

  const openDetail = useCallback((row: ListdaoResultRow) => {
    setDetailTitle("Detail");
    try {
      setDetailJson(JSON.stringify(row.detail, null, 2));
    } catch {
      setDetailJson(String(row.detail));
    }
    setDetailOpen(true);
  }, []);

  const failByCodeTableRows = useMemo(
    () =>
      Object.entries(summary.failByCode).map(([code, v]) => ({
        key: code,
        code,
        total: v.total,
        details: v.details,
      })),
    [summary.failByCode]
  );

  const failByCodeColumns: ColumnsType<{
    key: string;
    code: string;
    total: number;
    details: Record<string, number>;
  }> = useMemo(
    () => [
      {
        title: "code",
        dataIndex: "code",
        width: 120,
        render: (c: string) =>
          c === "__none__" ? (
            <Typography.Text type="secondary">(no code)</Typography.Text>
          ) : (
            <Typography.Text code>{c}</Typography.Text>
          ),
      },
      { title: "total", dataIndex: "total", width: 88 },
      {
        title: "details (by preset)",
        dataIndex: "details",
        render: (d: Record<string, number>) => (
          <Space size={[4, 4]} wrap>
            {Object.entries(d)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([preset, n]) => (
                <Tag key={preset}>
                  {preset}: {n}
                </Tag>
              ))}
          </Space>
        ),
      },
    ],
    []
  );

  const columns: ColumnsType<ListdaoResultRow> = useMemo(
    () => [
      { title: "t", dataIndex: "t", width: 200, ellipsis: true },
      { title: "round", dataIndex: "round", width: 72 },
      { title: "presetIndex", dataIndex: "presetIndex", width: 96 },
      { title: "presetName", dataIndex: "presetName", width: 140 },
      {
        title: "status",
        dataIndex: "status",
        width: 88,
        render: (s: string) =>
          s === "success" ? (
            <Tag color="green">success</Tag>
          ) : (
            <Tag color="red">failed</Tag>
          ),
      },
      { title: "durationMs", dataIndex: "durationMs", width: 100 },
      {
        title: "code",
        dataIndex: "code",
        width: 100,
        render: (c: string | undefined) => c ?? "—",
      },
      {
        title: "message",
        dataIndex: "message",
        ellipsis: true,
        render: (m: string | undefined) => m ?? "—",
      },
      {
        title: " ",
        key: "detail",
        width: 88,
        fixed: "right",
        render: (_: unknown, record) => (
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            Detail
          </Button>
        ),
      },
    ],
    [openDetail]
  );

  const canStart =
    sdkReady &&
    extensionDetected &&
    !isRunning &&
    !initError &&
    soakPresetSelection.length > 0;

  return (
    <div className="pageListdaoSoak">
      <div className="pageListdaoSoak__nav">
        <Link to="/">← SDK Test App home</Link>
      </div>

      <Typography.Title level={4} className="pageListdaoSoak__title">
        ListDAO continuous proof test
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Runs the checked listdao templates in list order (proxytls), then
        repeats until you stop. Uses <code>VITE_APP_ID</code> /{" "}
        <code>VITE_APP_SECRET</code> and <code>zktls.sign</code> like the main
        test app. Stop applies after the current proof finishes. After each
        proof (success or failure), waits {PROOF_GAP_MS / 1000}s before the
        next; Stop can shorten that wait.
      </Typography.Paragraph>

      {initError && (
        <div className="pageListdaoSoak__error">SDK init: {initError}</div>
      )}
      <Typography.Paragraph style={{ marginBottom: 12 }}>
        Extension:{" "}
        {extensionDetected ? (
          <Typography.Text type="success">detected</Typography.Text>
        ) : (
          <Typography.Text type="danger">
            not detected — install Primus extension
          </Typography.Text>
        )}
      </Typography.Paragraph>

      <div className="pageListdaoSoak__presets">
        <Typography.Text strong>Templates</Typography.Text>
        <Typography.Paragraph type="secondary" className="pageListdaoSoak__presetRunHint">
          Check which templates are included in the continuous run (Start). All
          are selected by default; Try one-off proof still works for any row.
        </Typography.Paragraph>
        <Checkbox.Group
          value={soakPresetSelection}
          onChange={(v) => setSoakPresetSelection(v as string[])}
          disabled={isRunning}
          className="pageListdaoSoak__presetCheckboxGroup"
        >
          <ul className="pageListdaoSoak__presetList">
            {LISTDAO_SOAK_PRESETS.map((p, presetIndex) => {
              const st = singleTryByPreset[p.presetName];
              const tryLoading = st?.loading ?? false;
              const tryRow = st?.row ?? null;
              return (
                <li key={p.presetName} className="pageListdaoSoak__presetRow">
                  <Checkbox value={p.presetName} className="pageListdaoSoak__presetRunCheckbox">
                    <span className="pageListdaoSoak__presetMain">
                      <code>{p.presetName}</code> —{" "}
                      <span className="pageListdaoSoak__tid">
                        {p.templateId || "(missing env)"}
                      </span>
                    </span>
                  </Checkbox>
                  <Space size="small" className="pageListdaoSoak__presetActions">
                    <Button
                      type="primary"
                      size="small"
                      loading={tryLoading}
                      disabled={
                        !canTrySingle || (singleTryBusy && !tryLoading)
                      }
                      onClick={() => void onTryPreset(presetIndex)}
                    >
                      Try
                    </Button>
                    {tryRow && !tryLoading ? (
                      <Button
                        type="link"
                        size="small"
                        className="pageListdaoSoak__presetDetailsLink"
                        onClick={() =>
                          openSingleTryDetail(tryRow, p.presetName)
                        }
                      >
                        Details
                      </Button>
                    ) : null}
                  </Space>
                </li>
              );
            })}
          </ul>
        </Checkbox.Group>
      </div>

      <div className="pageListdaoSoak__haltCodes">
        <Typography.Text strong>Pause on error codes</Typography.Text>
        <Typography.Paragraph type="secondary" className="pageListdaoSoak__haltCodesHint">
          Comma-separated codes, treated as a list: if a proof fails, it pauses
          when its error code equals <strong>any</strong> of them (logical OR).
          Numeric codes match regardless of leading zeros (e.g.{" "}
          <code>00002</code> matches <code>2</code>). Clear the field to disable.
          Snapshot when you press Start.
        </Typography.Paragraph>
        <Input
          placeholder="20001,00002,00000,..."
          value={haltOnCodesText}
          onChange={(e) => setHaltOnCodesText(e.target.value)}
          allowClear
        />
      </div>

      <div className="pageListdaoSoak__proofTimeout">
        <Typography.Text strong>Proof timeout (minutes)</Typography.Text>
        <Typography.Paragraph
          type="secondary"
          className="pageListdaoSoak__proofTimeoutHint"
        >
          Optional. Passed to <code>generateRequestParams</code> as{" "}
          <code>timeout</code> in milliseconds:{" "}
          <code>minutes × 60 × 1000</code> (e.g. <code>1</code> →{" "}
          <code>60000</code> ms). Leave empty for SDK default. Snapshot when you
          press Start.
        </Typography.Paragraph>
        <Input
          placeholder="e.g. 1"
          value={proofTimeoutMinutesText}
          onChange={(e) => setProofTimeoutMinutesText(e.target.value)}
          allowClear
        />
        <Typography.Paragraph
          type="secondary"
          className="pageListdaoSoak__proofTimeoutHint"
        >
          Resolved timeout:{" "}
          <Typography.Text code>
            {proofTimeoutPreviewMs != null
              ? `${proofTimeoutPreviewMs} ms`
              : "— (not set)"}
          </Typography.Text>
        </Typography.Paragraph>
      </div>

      <Space className="pageListdaoSoak__actions" wrap>
        <Button type="primary" onClick={onStart} disabled={!canStart}>
          Start
        </Button>
        <Button onClick={onStop} disabled={!isRunning}>
          Stop
        </Button>
      </Space>

      <Card className="pageListdaoSoak__statsCard" size="small" title="Run statistics">
        <Typography.Paragraph type="secondary" className="pageListdaoSoak__statsMeta">
          Last update (endedAt): <Typography.Text>{summary.endedAt ?? "—"}</Typography.Text>
          <span className="pageListdaoSoak__summarySep">|</span>
          completedRounds: <Typography.Text>{summary.completedRounds}</Typography.Text>
        </Typography.Paragraph>
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={8} md={4}>
            <Statistic title="totalProofs" value={summary.totalProofs} />
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Statistic title="totalSuccess" value={summary.totalSuccess} valueStyle={{ color: "#389e0d" }} />
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Statistic title="totalFail" value={summary.totalFail} valueStyle={{ color: "#cf1322" }} />
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Statistic
              title="successRatePct"
              value={summary.successRatePct}
              precision={4}
              suffix="%"
            />
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Statistic
              title="avgProofDurationMs"
              value={summary.avgProofDurationMs}
              precision={2}
            />
          </Col>
        </Row>

        <Typography.Title level={5} className="pageListdaoSoak__failByCodeTitle">
          failByCode
        </Typography.Title>
        <Typography.Paragraph type="secondary" className="pageListdaoSoak__failByCodeHint">
          Per error code: total failures and breakdown by template preset (same shape as aggregated JSON).
        </Typography.Paragraph>
        <Table<{
          key: string;
          code: string;
          total: number;
          details: Record<string, number>;
        }>
          size="small"
          pagination={false}
          columns={failByCodeColumns}
          dataSource={failByCodeTableRows}
          locale={{
            emptyText: "No failures yet — table fills as failed proofs occur.",
          }}
        />
      </Card>

      <Table<ListdaoResultRow>
        size="small"
        scroll={{ x: 1100 }}
        columns={columns}
        dataSource={rows}
        pagination={{ pageSize: 20, showSizeChanger: true }}
      />

      <Modal
        title={detailTitle}
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={null}
        width={720}
        destroyOnClose
      >
        <pre className="pageListdaoSoak__pre">{detailJson}</pre>
      </Modal>
    </div>
  );
};

export default ListdaoSoak;
