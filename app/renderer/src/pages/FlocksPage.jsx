import { useContext, useState } from "react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "../components/ValidatedForm.jsx";
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// Core ESLint does not count JSX tag references as variable usage.
// eslint-disable-next-line no-unused-vars
import DraftStatus from "../components/DraftStatus.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "../components/PageSection.jsx";
// eslint-disable-next-line no-unused-vars
import PageTemplate from "../components/PageTemplate.jsx";
import { rememberLastBatchId } from "../utils/farmUx.js";
import { formatEggQuantity } from "../utils/eggFormatting.js";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import MultiStepForm from "../components/MultiStepForm.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import OptionalFields from "../components/OptionalFields.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { Modal, ModalForm } from "../components/Modal.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ContextDrawer, { DrawerDetails } from "../components/ContextDrawer.jsx";
// eslint-disable-next-line no-unused-vars
import EmptyState from "../components/EmptyState.jsx";
// eslint-disable-next-line no-unused-vars
import DataTable from "../components/DataTable.jsx";
// eslint-disable-next-line no-unused-vars
import { FlockAnalytics } from "../components/AnalyticsCharts.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "../components/NumericInput.jsx";

const batchTypeLabel = type => type === "LAYER" ? "Layer" : type === "BROILER" ? "Broiler" : type === "TURKEY" ? "Turkey" : "Unknown type";
const batchStatusLabel = status => status === "ACTIVE" ? "Active" : status === "SOLD" ? "Sold" : status === "CANCELLED" ? "Cancelled" : String(status || "Unknown").toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());

export default function FlocksPage() {
  const [drawerRecord, setDrawerRecord] = useState(null);
  const [batchToCancel, setBatchToCancel] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const { dataLoadError, retryData, batchDashboardLoading, formatMoney, formatQuantity, formatPercent, formatKg, formatMetric, formatCount, crateSize, farmReport, farm, houses, batches, suppliers, batchCreateError, batchForm, setBatchForm, costForm, setCostForm, houseForm, setHouseForm, saving, selectedBatchId, setSelectedBatchId, batchDashboard, createBatch, resetBatchCreateKey, cancelBatch, addBirdCost, markBatchSold, reopenBatch, addHouse, editHouse, editingHouseId, cancelHouseEdit, populationAdjustmentForm, setPopulationAdjustmentForm, populationAdjustments, savePopulationAdjustment, markPopulationEstimated, editingBatchId, batchSetupForm, setBatchSetupForm, saveBatchSetup, editBatchSetup, cancelBatchSetup } = useContext(FarmManagerContext);

  function openBatchDetails(batch) {
    const house = houses.find(item => item.id === batch.houseId);
    const supplier = suppliers.find(item => item.id === batch.supplierId);
    setDrawerRecord({
      kind: "batch",
      batch,
      title: batch.code,
      description: "Batch setup, source information and the available operational snapshot.",
      fields: [
        ["Supplier / source", supplier?.name || "Unknown / not recorded"],
        ["House type", house?.houseType === "TEMPORARY" ? "Temporary" : house ? "Permanent" : null],
        ...(batchDashboard?.batch?.id === batch.id ? [
          ["Current birds", batchDashboard.population?.currentBirds],
          ["Mortality", batchDashboard.population?.mortality],
          ["Culling", batchDashboard.population?.culling],
          ["Sold birds", batchDashboard.population?.sold],
          ["Feed used", formatQuantity(batchDashboard.feed?.consumedQuantityMilli)],
          ["Feed cost", batchDashboard.feed?.feedCostMinor == null
            ? (batchDashboard.feed?.knownFeedCostMinor > 0
              ? `${formatMoney(batchDashboard.feed.knownFeedCostMinor, farm.currency)} known · Incomplete`
              : "Incomplete")
            : formatMoney(batchDashboard.feed.feedCostMinor, farm.currency)],
          ...(batchDashboard.feed?.unpricedFeedQuantityMilli > 0
            ? [["Unpriced feed used", formatQuantity(batchDashboard.feed.unpricedFeedQuantityMilli)]]
            : []),
          ["Total costs", batchDashboard.expensesComplete === false
            ? `${formatMoney(batchDashboard.knownExpensesMinor, farm.currency)}+`
            : formatMoney(batchDashboard.expensesMinor, farm.currency)],
          ...(batchDashboard.expensesComplete === false
            ? [["Known costs so far", formatMoney(batchDashboard.knownExpensesMinor, farm.currency)]]
            : []),
          ["Revenue", batchDashboard.revenueComplete === false ? "Incomplete" : formatMoney(batchDashboard.revenueMinor, farm.currency)],
          [batchDashboard.minimumLossMinor != null ? "Minimum loss"
            : batchDashboard.profitMinor == null ? "Provisional result"
              : batchDashboard.profitMinor < 0 ? "Loss" : "Profit",
            batchDashboard.minimumLossMinor != null
              ? formatMoney(batchDashboard.minimumLossMinor, farm.currency)
              : batchDashboard.profitMinor == null ? "—"
                : formatMoney(Math.abs(batchDashboard.profitMinor), farm.currency)],
        ] : []),
      ].filter(([, value]) => value !== null && value !== undefined && value !== ""),
    });
  }

  function openHouseDetails(house) {
    const relatedBatches = batches
      .filter(batch => batch.houseId === house.id)
      .sort((a, b) => String(b.placementDate || "").localeCompare(String(a.placementDate || "")));
    setDrawerRecord({
      kind: "house",
      house,
      title: house.name,
      description: "House / pen profile and the flocks assigned to this location.",
      fields: [
        ["Notes", house.notes],
      ],
      relatedBatches,
    });
  }

  return (
    <PageTemplate className="grid pomas-page page-flocks">
      <PageSection page="flocks" tab="batch-dashboard"><section id="batch-dashboard" className="card full dashboard-page">
        <div className="section-head"><div><p className="eyebrow">BATCH</p><h2>Batch dashboard</h2></div>
          <select aria-label="Batch dashboard" value={selectedBatchId} onChange={e => { setSelectedBatchId(e.target.value); rememberLastBatchId(e.target.value); }}>
            <option value="">Select a batch</option>{batches.filter(batch => batch.status === "ACTIVE").map(batch => <option key={batch.id} value={batch.id}>{batch.code} · {batchTypeLabel(batch.type)}</option>)}
          </select>
        </div>
        {batchDashboard ? <div className="batch-dashboard">
          <div className="metric-grid">
            {[
              ["Initial birds", batchDashboard.population?.initialBirds, ""], ["Current birds", batchDashboard.population?.currentBirds, ""],
              ["Mortality", batchDashboard.population?.mortality, ""], ["Culling", batchDashboard.population?.culling, ""],
              ["Sold", batchDashboard.population?.sold, ""], ["Feed used", formatQuantity(batchDashboard.feed?.consumedQuantityMilli), ""],
              ["Feed cost", batchDashboard.feed?.feedCostMinor == null
                ? (batchDashboard.feed?.knownFeedCostMinor > 0
                  ? `${formatMoney(batchDashboard.feed.knownFeedCostMinor, farm.currency)} known · Incomplete`
                  : "Incomplete")
                : formatMoney(batchDashboard.feed.feedCostMinor, farm.currency), "Feed FIFO cost is incomplete when consumed feed cannot be fully matched to priced purchase or opening-stock lots.", batchDashboard.feed?.feedCostMinor == null],
              ...(batchDashboard.feed?.unpricedFeedQuantityMilli > 0
                ? [["Unpriced feed used", formatQuantity(batchDashboard.feed.unpricedFeedQuantityMilli), "Quantity consumed from opening-stock lots that have no recorded price.", true]]
                : []),
              ["Total costs", batchDashboard.expensesComplete === false
                ? `${formatMoney(batchDashboard.knownExpensesMinor, farm.currency)}+`
                : formatMoney(batchDashboard.expensesMinor, farm.currency), "A plus sign means additional costs are not yet fully accounted for.", batchDashboard.expensesComplete === false],
              ["KNOWN COSTS SO FAR", formatMoney(batchDashboard.knownExpensesMinor, farm.currency), "Exact subtotal of costs currently known.", batchDashboard.expensesComplete === false],
              ["Revenue", batchDashboard.revenueComplete === false ? "Incomplete" : formatMoney(batchDashboard.revenueMinor, farm.currency), "Recorded batch revenue.", batchDashboard.revenueComplete === false],
              [batchDashboard.minimumLossMinor != null ? "MINIMUM LOSS"
                : batchDashboard.profitMinor == null ? "PROVISIONAL RESULT"
                  : batchDashboard.profitMinor < 0 ? "LOSS" : "PROFIT",
                batchDashboard.minimumLossMinor != null
                  ? formatMoney(batchDashboard.minimumLossMinor, farm.currency)
                  : batchDashboard.profitMinor == null ? "—" : formatMoney(Math.abs(batchDashboard.profitMinor), farm.currency),
                batchDashboard.minimumLossMinor != null
                  ? "Additional costs are not yet fully accounted for. The actual loss may be higher."
                  : batchDashboard.profitMinor == null
                    ? "A final profit or loss cannot be calculated until all required figures are known."
                    : "Calculated from complete costs and recorded revenue.",
                batchDashboard.minimumLossMinor != null || batchDashboard.profitMinor == null],
            ].map(([label,value,description,incomplete]) => <div className={`metric-card financial-metric${incomplete ? " financial-metric-incomplete" : " financial-metric-confirmed"}`} key={label} title={description} aria-label={`${label}: ${value}. ${description}`}><span>{label}</span><strong>{value ?? "—"}</strong></div>)}
          </div>
          <div className="notice-banner" role="status"><strong>{batchDashboard.population?.countStatus === "ESTIMATED" ? "Estimated population" : "Verified population"}</strong><span>{batchDashboard.population?.countStatus === "ESTIMATED" ? "Current bird count is provisional. Record a physical count when the flock is counted." : "The current population has a recorded physical count."}</span></div>
          <div className="subsection">
            <h3>Record physical bird count</h3>
            <p className="muted">This records a dated adjustment against the calculated population. It does not change initial birds or rewrite mortality, culling, transfers or sales.</p>
            <ValidatedForm className="inline-form" onSubmit={savePopulationAdjustment}>
              <label className="field"><span>Count date</span><input type="date" required value={populationAdjustmentForm.effectiveDate} min={batchDashboard.batch.placementDate} onChange={e=>setPopulationAdjustmentForm({...populationAdjustmentForm,effectiveDate:e.target.value})}/></label>
              <label className="field"><span>Physical count</span><NumericInput min="0" step="1" required value={populationAdjustmentForm.newCount} onChange={e=>setPopulationAdjustmentForm({...populationAdjustmentForm,newCount:e.target.value})} /></label>
              <label className="field"><span>Reason / notes</span><input required value={populationAdjustmentForm.reason} onChange={e=>setPopulationAdjustmentForm({...populationAdjustmentForm,reason:e.target.value})} placeholder="Physical count completed by farm operator"/></label>
              <button disabled={saving}>Save verified count</button>
            </ValidatedForm>
            <DataTable caption="Physical count adjustment history" columns={[
              {key:"effectiveDate",label:"Effective date"},{key:"previousCount",label:"Previous calculated"},{key:"newCount",label:"Physical count"},
              {key:"difference",label:"Adjustment"},{key:"reason",label:"Reason"},{key:"userId",label:"Recorded by"},{key:"createdAt",label:"Recorded at"}
            ]} rows={populationAdjustments} emptyMessage="No physical count adjustments recorded."/>
          </div>
          <div className="dashboard-columns">
            <div className="subsection"><h3>Production</h3>{batchDashboard.batch.type === "LAYER" ? <div className="dashboard-list">
              <div><span>Good eggs</span><strong>{formatEggQuantity(batchDashboard.eggInventory?.goodCollected, crateSize)}</strong></div>
              <div><span>Cracked eggs</span><strong>{formatEggQuantity(batchDashboard.eggInventory?.cracked, crateSize)}</strong></div>
              <div><span>Egg inventory</span><strong>{formatEggQuantity(batchDashboard.eggInventory?.goodRemaining, crateSize)}</strong></div>
              <div><span>Good egg rate</span><strong>{formatPercent(batchDashboard.eggQuality?.goodRatePercent)}</strong></div>
            </div> : <div className="dashboard-list">
              <div><span>Average weight</span><strong>{formatKg(batchDashboard.broilerGrowth?.currentAverageWeightKg)}</strong></div>
              <div><span>Growth</span><strong>{formatKg(batchDashboard.broilerGrowth?.liveWeightGainKg)}</strong></div>
              <div><span>FCR</span><strong>{formatMetric(batchDashboard.broilerGrowth?.fcr)}</strong></div>
              <div><span>Sales records</span><strong>{batchDashboard.broilerSales?.length ?? 0}</strong></div>
            </div>}</div>
            <div className="subsection"><h3>Status & attention</h3><div className="dashboard-list"><div><span>Status</span><strong>{batchStatusLabel(batchDashboard.batch.status)}</strong></div><div><span>Attention items</span><strong>{batchDashboard.attention}</strong></div></div></div>
          </div>
        </div> : !selectedBatchId ? <EmptyState variant="not-applicable" heading="Select a batch" description="Choose a batch above to inspect its population, production and financial summary." compact /> : batchDashboardLoading ? <EmptyState variant="loading" heading="Loading batch dashboard" compact /> : dataLoadError ? <EmptyState variant="error" description={dataLoadError} onRetry={retryData} compact /> : <EmptyState variant="no-records" heading="Batch dashboard is not available" description="Refresh the farm data and select the batch again." compact />}
      </section></PageSection>

      <PageSection page="flocks" tab="flocks"><section id="batches" className="card full"><div className="section-head"><h2>Batches</h2><p className="muted">Opening a batch creates a permanent flock record and generates its code automatically.</p></div>
          <ModalForm
            title="Register batch"
            description="Create a permanent flock record. Work through each step, then review the details before creating it."
            triggerLabel="Register batch"
            loading={saving}
            error={batchCreateError}
            onDiscard={() => {
              resetBatchCreateKey();
              setBatchForm(form => ({
                ...form, type: "LAYER", houseId: "", initialBirdCount: "", supplierId: "",
                purchaseCostRecorded: true, purchaseCostMinor: "", populationCountStatus: "ESTIMATED",
              }));
            }}
          >
            <MultiStepForm
              className="form-grid"
              loading={saving}
              submitLabel="Create batch"
              onSubmit={createBatch}
              steps={[
                {
                  title: "Batch information",
                  description: "Choose the flock type and the date the birds arrive at the farm.",
                  content: <>
                    <label className="field"><span>Batch type</span><select value={batchForm.type} onChange={e=>setBatchForm({...batchForm,type:e.target.value})}><option value="LAYER">Layer</option><option value="BROILER">Broiler</option><option value="TURKEY">Turkey</option></select></label>
                    <label className="field"><span>Placement date</span><input name="placementDate" required type="date" value={batchForm.placementDate} onChange={e=>setBatchForm({...batchForm,placementDate:e.target.value})}/></label>
                  </>,
                },
                {
                  title: "House selection",
                  description: "Choose an active house or pen for this batch.",
                  content: <label className="field"><span>House / pen</span><select name="houseId" required value={batchForm.houseId} onChange={e=>setBatchForm({...batchForm,houseId:e.target.value})}><option value="">House / pen</option>{houses.filter(h=>h.status==="ACTIVE").map(h=><option key={h.id} value={h.id}>{h.name} ({h.code})</option>)}</select></label>,
                },
                {
                  title: "Bird population",
                  description: "Enter the starting bird count and whether it has been physically verified.",
                  content: <>
                    <label className="field"><span>Initial birds</span><NumericInput name="initialBirdCount" required min="1" step="1" value={batchForm.initialBirdCount} onChange={e=>setBatchForm({...batchForm,initialBirdCount:e.target.value})} /></label>
                    <label className="field"><span>Starting count confidence</span><select value={batchForm.populationCountStatus || "ESTIMATED"} onChange={e=>setBatchForm({...batchForm,populationCountStatus:e.target.value})}><option value="VERIFIED">Verified physical count</option><option value="ESTIMATED">Estimated / provisional count</option></select></label>
                  </>,
                },
                {
                  title: "Acquisition and costs",
                  description: "Record the purchase cost when known. Existing stock can be registered without inventing a purchase value.",
                  content: <>
                    <label className="field"><span>Purchase information</span><select aria-label="Purchase information" value={batchForm.purchaseCostRecorded ? "RECORDED" : "EXISTING_STOCK"} onChange={e=>setBatchForm({...batchForm,purchaseCostRecorded:e.target.value==="RECORDED",purchaseCostMinor:""})}><option value="RECORDED">Record purchase cost</option><option value="EXISTING_STOCK">Not recorded / Existing stock</option></select></label>
                    {batchForm.purchaseCostRecorded && <label className="field"><span>Purchase cost (₦)</span><NumericInput name="purchaseCostMinor" required value={batchForm.purchaseCostMinor} onChange={e=>setBatchForm({...batchForm,purchaseCostMinor:e.target.value})} /></label>}
                    <OptionalFields title="Supplier / source" description="Optional. Leave blank when the supplier is unknown or was not recorded.">
                      <label className="field"><span>Supplier / source (optional)</span><select value={batchForm.supplierId} onChange={e=>setBatchForm({...batchForm,supplierId:e.target.value})}><option value="">Unknown / not recorded</option>{suppliers.filter(supplier=>supplier.status!=="ARCHIVED").map(supplier=><option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
                    </OptionalFields>
                  </>,
                },
                {
                  title: "Review and create",
                  description: "Check the complete batch record. Use Back to correct anything before saving.",
                  content: <dl className="workflow-review">
                    <div><dt>Batch type</dt><dd>{batchForm.type === "LAYER" ? "Layer" : batchForm.type === "BROILER" ? "Broiler" : "Turkey"}</dd></div>
                    <div><dt>Placement date</dt><dd>{batchForm.placementDate || "Not entered"}</dd></div>
                    <div><dt>House / pen</dt><dd>{houses.find(house => house.id === batchForm.houseId)?.name || "Not selected"}</dd></div>
                    <div><dt>Initial birds</dt><dd>{batchForm.initialBirdCount || "Not entered"}</dd></div>
                    <div><dt>Count confidence</dt><dd>{batchForm.populationCountStatus === "VERIFIED" ? "Verified" : "Estimated"}</dd></div>
                    <div><dt>Purchase information</dt><dd>{batchForm.purchaseCostRecorded ? `Recorded: ₦${batchForm.purchaseCostMinor || "not entered"}` : "Existing stock / not recorded"}</dd></div>
                    <div><dt>Supplier / source</dt><dd>{suppliers.find(supplier => supplier.id === batchForm.supplierId)?.name || "Unknown / not recorded"}</dd></div>
                  </dl>,
                },
              ]}
            />
          </ModalForm>
          <DataTable caption="Batch records" columns={[
              { key: "code", label: "Code" }, { key: "type", label: "Type", render: batch => batchTypeLabel(batch.type) },
              { key: "houseId", label: "House / pen", render: batch => { const house = houses.find(item => item.id === batch.houseId); return house ? `${house.name} (${house.code})` : batch.houseId || "—"; } },
              { key: "details", label: "Details", render: batch => <button type="button" className="secondary-button" onClick={() => openBatchDetails(batch)}>View</button> },
              { key: "placementDate", label: "Placement" }, { key: "initialBirdCount", label: "Initial birds" }, { key: "populationCountStatus", label: "Count confidence", render: batch => batch.populationCountStatus === "ESTIMATED" ? "Estimated" : "Verified" },
              { key: "confidenceAction", label: "Count action", render: batch => batch.populationCountStatus !== "ESTIMATED" ? <button type="button" className="secondary-button" disabled={saving} onClick={() => markPopulationEstimated(batch.id)}>Mark estimated</button> : "Awaiting physical count" },
              { key: "status", label: "Status", render: batch => batchStatusLabel(batch.status) },
              { key: "action", label: "Action", render: batch => batch.status === "SOLD"
                ? <button type="button" onClick={() => reopenBatch(batch.id)} disabled={saving}>Reopen</button>
                : batch.status === "ACTIVE" ? <div className="table-actions">
                    <button type="button" className="danger-button" onClick={() => { setBatchToCancel(batch); setCancellationReason(""); }} disabled={saving}>Cancel batch</button>
                    {["BROILER", "TURKEY"].includes(batch.type) && <button type="button" onClick={() => markBatchSold(batch.id)} disabled={saving}>Mark sold</button>}
                  </div> : "—" },
            ]} rows={batches} emptyMessage="No batches yet." />
          <Modal
            open={Boolean(batchToCancel)}
            onClose={() => { if (!saving) { setBatchToCancel(null); setCancellationReason(""); } }}
            title="Cancel batch"
            description={batchToCancel ? `Cancel ${batchToCancel.code}? This is only for an accidental batch with no dependent records.` : ""}
            size="small"
            loading={saving}
            footer={<div className="pomas-modal-actions">
              <button type="button" className="secondary-button" disabled={saving} onClick={() => { setBatchToCancel(null); setCancellationReason(""); }}>Keep batch</button>
              <button type="button" className="danger-button" disabled={saving || !cancellationReason.trim()} onClick={async () => {
                const succeeded = await cancelBatch(batchToCancel.id, cancellationReason);
                if (succeeded) { setBatchToCancel(null); setCancellationReason(""); }
              }}>{saving ? "Cancelling…" : "Confirm cancellation"}</button>
            </div>}
          >
            <label className="field">
              <span>Reason for cancellation</span>
              <textarea required rows={3} value={cancellationReason} onChange={event => setCancellationReason(event.target.value)} placeholder="Explain why this batch was created accidentally." />
            </label>
            <p className="muted">The batch will remain in history with an audit record. Batches with dependent operational or financial records cannot be cancelled.</p>
          </Modal>
          {editingBatchId && <ValidatedForm className="inline-form subsection" onSubmit={saveBatchSetup}>
            <h3>Edit batch setup</h3>
            <p className="muted">Batch code, type, placement date and initial population are permanent. A supplier/source with recorded purchase cost is locked.</p>
            <label className="field"><span>House / pen</span><select required value={batchSetupForm.houseId} onChange={e=>setBatchSetupForm({...batchSetupForm,houseId:e.target.value})}>{houses.filter(h=>h.status==="ACTIVE").map(h=><option key={h.id} value={h.id}>{h.name} ({h.code})</option>)}</select></label>
            <label className="field"><span>Supplier / source</span><select value={batchSetupForm.supplierId} onChange={e=>setBatchSetupForm({...batchSetupForm,supplierId:e.target.value})}><option value="">Unknown / not recorded</option>{suppliers.filter(s=>s.status==="ACTIVE").map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <button disabled={saving}>Save setup</button><button type="button" className="secondary-button" onClick={cancelBatchSetup}>Cancel</button>
          </ValidatedForm>}
          <div className="subsection">
            <div className="section-head"><h3>Additional attributable bird cost</h3><p className="muted">Enter the amount in naira. The app converts it to integer kobo before saving.</p></div>
            <ValidatedForm className="inline-form" onSubmit={addBirdCost}>
              <label className="field"><span>Batch</span><select required value={costForm.batchId} onChange={e=>setCostForm({...costForm,batchId:e.target.value})}>
                <option value="">Batch</option>
                {batches.filter(batch => batch.status === "ACTIVE").map(batch=><option key={batch.id} value={batch.id}>{batch.code}</option>)}
              </select></label>
              <label className="field"><span>Cost date</span><input required type="date" value={costForm.eventDate} onChange={e=>setCostForm({...costForm,eventDate:e.target.value})}/></label>
              <label className="field"><span>Amount (₦)</span><NumericInput required value={costForm.amountMinor} onChange={e=>setCostForm({...costForm,amountMinor:e.target.value})} /></label>
              <label className="field"><span>Reason</span><input value={costForm.reason} onChange={e=>setCostForm({...costForm,reason:e.target.value})}/></label>
              <button disabled={saving || batches.filter(batch => batch.status === "ACTIVE").length===0}>Add cost</button>
            </ValidatedForm>
          </div>
        </section></PageSection>

      <PageSection page="flocks" tab="houses"><section id="houses" className="card full"><div className="section-head"><h2>Houses / pens</h2><p className="muted">Physical locations that batches belong to.</p></div>
          <FlockAnalytics populationRows={farmReport?.birdPopulation || []} houses={houses} formatCount={formatCount} />
          <ValidatedForm className="inline-form" onSubmit={addHouse}><label className="field"><span>Name</span><input required value={houseForm.name} onChange={e=>setHouseForm({...houseForm,name:e.target.value})}/></label><label className="field"><span>Code</span><input required value={houseForm.code} onChange={e=>setHouseForm({...houseForm,code:e.target.value})}/></label><label className="field"><span>House type</span><select required value={houseForm.houseType} onChange={e=>setHouseForm({...houseForm,houseType:e.target.value})}><option value="PERMANENT">Permanent</option><option value="TEMPORARY">Temporary</option></select></label><label className="field"><span>Notes</span><input value={houseForm.notes} onChange={e=>setHouseForm({...houseForm,notes:e.target.value})}/></label><button disabled={saving}>{editingHouseId ? "Save house" : "Add house"}</button>{editingHouseId && <button type="button" className="secondary-button" onClick={cancelHouseEdit}>Cancel</button>}</ValidatedForm>
          <DataTable caption="Houses and pens" columns={[
              { key: "name", label: "Name" }, { key: "code", label: "Code" }, { key: "houseType", label: "Type", render: house => house.houseType === "TEMPORARY" ? "Temporary" : "Permanent" }, { key: "status", label: "Status" },
              { key: "occupancy", label: "Occupancy", render: house => batches.some(batch => batch.houseId === house.id && batch.status === "ACTIVE") ? "Occupied" : "Empty" },
              { key: "details", label: "Details", render: house => <button type="button" className="secondary-button" onClick={() => openHouseDetails(house)}>View</button> },
            ]} rows={houses} emptyMessage="No houses or pens yet." />
        </section></PageSection>
      <ContextDrawer
        open={Boolean(drawerRecord)}
        onClose={() => setDrawerRecord(null)}
        title={drawerRecord?.title || "Record details"}
        description={drawerRecord?.description}
        size={drawerRecord?.relatedBatches || drawerRecord?.kind === "batch" ? "large" : "medium"}
        footer={drawerRecord?.kind === "batch" && drawerRecord.batch.status === "ACTIVE" ? <button type="button" onClick={() => {
          editBatchSetup(drawerRecord.batch);
          setDrawerRecord(null);
        }}>Edit batch setup</button> : drawerRecord?.kind === "house" && drawerRecord.house.status === "ACTIVE" ? <button type="button" onClick={() => {
          editHouse(drawerRecord.house);
          setDrawerRecord(null);
        }}>Edit house</button> : null}
      >
        {drawerRecord && <DrawerDetails fields={drawerRecord.fields} />}
        {drawerRecord?.relatedBatches && <section className="subsection" aria-labelledby="house-batch-history-title">
          <h3 id="house-batch-history-title">Batch history</h3>
          {drawerRecord.relatedBatches.length === 0 ? <p className="muted">No batches have been assigned to this house or pen.</p> : <ol className="pomas-drawer-record-list">
            {drawerRecord.relatedBatches.map(batch => <li key={batch.id}>
              <div><strong>{batch.code}</strong><span>{batchTypeLabel(batch.type)} · {batch.placementDate || "Placement date unavailable"}</span></div>
              <strong>{batchStatusLabel(batch.status)}</strong>
            </li>)}
          </ol>}
        </section>}
      </ContextDrawer>
    </PageTemplate>
  );
}
