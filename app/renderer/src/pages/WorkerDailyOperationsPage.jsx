import { useCallback, useEffect, useMemo, useState } from "react";
import { dailyApi, reportSubmissionApi } from "../services/api.js";

function lagosToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

export default function WorkerDailyOperationsPage() {
  const today = useMemo(lagosToday, []);
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState("");
  const [record, setRecord] = useState(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (selectedBatchId = batchId) => {
    if (!selectedBatchId) { setRecord(null); setNotes(""); return; }
    const rows = await dailyApi.list(selectedBatchId, today, today);
    const current = Array.isArray(rows) ? rows[0] || null : null;
    setRecord(current);
    setNotes(current?.notes || "");
  }, [batchId, today]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const refs = await reportSubmissionApi.references();
        if (!active) return;
        const activeBatches = (refs?.batches || []).filter(batch => batch.status !== "CANCELLED");
        setBatches(activeBatches);
        const firstId = activeBatches[0]?.id || "";
        setBatchId(firstId);
        if (firstId) {
          const rows = await dailyApi.list(firstId, today, today);
          if (!active) return;
          const current = Array.isArray(rows) ? rows[0] || null : null;
          setRecord(current);
          setNotes(current?.notes || "");
        }
      } catch (err) {
        if (active) setError(err.message || "Today's daily records could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [today]);

  async function changeBatch(nextId) {
    setBatchId(nextId);
    setError("");
    setNotice("");
    try { await refresh(nextId); }
    catch (err) { setRecord(null); setNotes(""); setError(err.message || "The selected batch record could not be loaded."); }
  }

  async function save(event) {
    event.preventDefault();
    if (!batchId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await dailyApi.create(batchId, { recordDate: today, notes: notes.trim() || null, waterContainers: null });
      await refresh(batchId);
      setNotice("Today's daily record was saved.");
    } catch (err) {
      setError(err.message || "The daily record could not be saved. You can only edit a record you created today.");
    } finally { setSaving(false); }
  }

  return (
    <section className="worker-daily-page">
      <div className="section-head">
        <div><p className="eyebrow">DAILY OPERATIONS</p><h2>Today's farm record</h2>
          <p className="muted">Records are dated using the farm timezone (Africa/Lagos): {today}.</p>
          <p className="muted">Use My Reports for mortality, feed, health, production and other submissions that require administrator review.</p></div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {loading ? <p className="muted">Loading today's records…</p> : <>
        {batches.length === 0 ? <p className="muted">There are no active batches available for daily entry.</p> : <>
          <label className="field"><span>Batch / flock</span>
            <select value={batchId} onChange={event => changeBatch(event.target.value)}>
              {batches.map(batch => <option key={batch.id} value={batch.id}>{batch.code}</option>)}
            </select>
          </label>
          {record && <div className="notice-panel">
            <strong>Today's record exists</strong>
            <p>{record.notes || "No notes have been recorded."}</p>
            <div className="record-summary-grid">
              <span>Birds: {record.birds ?? "—"}</span>
              <span>Mortality: {record.mortality ?? 0}</span>
              <span>Culling: {record.culling ?? 0}</span>
              <span>Feed entries: {record.feed?.length ?? 0}</span>
              <span>Water units: {record.totalWaterUnits ?? 0}</span>
            </div>
          </div>}
          <form className="form-grid placeholder-form" onSubmit={save}>
            <label className="field placeholder-field-label"><span>Daily notes</span>
              <textarea rows="5" maxLength="4000" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Daily notes: record what happened on the farm today…" />
            </label>
            <div className="form-actions"><button type="submit" disabled={saving || !batchId}>{saving ? "Saving…" : record ? "Update today's record" : "Save today's record"}</button></div>
          </form>
        </>}
      </>}
    </section>
  );
}
