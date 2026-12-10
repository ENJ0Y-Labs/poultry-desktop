import { useContext } from "react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "../components/ValidatedForm.jsx";
import { productionTrendApi } from "../services/api.js";
// eslint-disable-next-line no-unused-vars
import DateRangeFilter from "../components/DateRangeFilter.jsx";
import { filterRowsByDateRange } from "../utils/dateRange.js";
// eslint-disable-next-line no-unused-vars
import ProductionTrendChart from "../components/ProductionTrendChart.jsx";
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { ModalForm } from "../components/Modal.jsx";
import { todayLocalDate } from "../utils/farmUx.js";
import { calculateBirdSaleTotalMinor } from "../utils/moneyInput.js";
import { formatEggQuantity } from "../utils/eggFormatting.js";
// eslint-disable-next-line no-unused-vars
import EmptyState from "../components/EmptyState.jsx";
// eslint-disable-next-line no-unused-vars
import DataTable from "../components/DataTable.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "../components/PageSection.jsx";
// eslint-disable-next-line no-unused-vars
import PageTemplate from "../components/PageTemplate.jsx";
// eslint-disable-next-line no-unused-vars
import MetricHelp from "../components/MetricHelp.jsx";
// eslint-disable-next-line no-unused-vars
import { ProductionDistributionCharts } from "../components/AnalyticsCharts.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "../components/NumericInput.jsx";

export default function ProductionPage() {
  const { error } = useContext(FarmManagerContext);

  const { formatMoney, farm, batches, customers, dateRange, setDateRange, applicationSettings, eggBatchId, setEggBatchId, broilerBatchId, setBroilerBatchId, broilerGrowth, broilerWeights, broilerSales, broilerRecordsLoading, broilerRecordsError, eggRecordsLoading, eggRecordsError, birdSalePopulation, loadBirdSalePopulation, weightForm, setWeightForm, birdSaleForm, setBirdSaleForm, emptyWeight, emptyBirdSale, pricing, pricingForm, setPricingForm, eggInventory, eggCollections, eggSales, eggCollectionForm, setEggCollectionForm, eggSaleForm, setEggSaleForm, crateSize, saving, loadPricingForBatch, loadBroilerForBatch, saveWeight, saveBirdSale, loadEggsForBatch, saveEggCollection, saveEggSale } = useContext(FarmManagerContext);
  let birdSaleTotalMinor = null;
  try {
    birdSaleTotalMinor = calculateBirdSaleTotalMinor(
      birdSaleForm.quantity,
      birdSaleForm.pricePerBirdMinor,
    );
  } catch {
    // Keep the preview empty while the user is entering an incomplete amount.
  }

  const periodEggCollections = filterRowsByDateRange(eggCollections, dateRange, "recordDate");
  const periodEggSales = filterRowsByDateRange(eggSales, dateRange, "recordDate");
  const periodBroilerWeights = filterRowsByDateRange(broilerWeights, dateRange, "recordDate");
  const periodBroilerSales = filterRowsByDateRange(broilerSales, dateRange, "recordDate");

  return (
    <PageTemplate className="grid pomas-page page-production">
      <PageSection page="production" tab="eggs"><section id="eggs" className="card full">
          <div className="section-head">
            <div>
              <h2>Layer egg production <MetricHelp id="hdp-formula-help" label="HDP formula">Hen-day production (HDP) is calculated for each date: total eggs collected that day (good + cracked) ÷ live layer birds on that date × 100. The numerator is in eggs and the denominator is birds, so the result is a percentage for that day. For example, 850 eggs from 1,000 live hens = 85%. The backend calculates the historical live-bird count; missing egg records are shown as gaps, not zero.</MetricHelp></h2>
              <p className="muted">Only LAYER batches can record eggs. Good and cracked eggs are stored as individual eggs. Cracked eggs remain historical and are never sellable.</p>
            </div>
            <DateRangeFilter value={dateRange} timezone={farm?.timezone} dateFormat={applicationSettings?.dateFormat} onChange={setDateRange} />
          </div>

          <div className="subsection">
            <h3>Egg batch</h3>
            <label className="field"><span>Layer batch</span><select value={eggBatchId} onChange={e => {
              const id = e.target.value;
              setEggBatchId(id);
              setEggCollectionForm(form => ({ ...form, batchId: id }));
              setEggSaleForm(form => ({ ...form, batchId: id }));
              loadEggsForBatch(id);
            }}>
              <option value="">Select a layer batch</option>
              {batches.filter(b => b.type === "LAYER").map(b => <option key={b.id} value={b.id}>{b.code}</option>)}
            </select></label>
          </div>
          {!batches.some(batch => batch.type === "LAYER") && <EmptyState variant="not-applicable" heading="No layer batches available" description="Create a LAYER batch in Flocks before recording egg production." compact />}

          {eggBatchId && (
            <>
              <ProductionTrendChart
                batchId={eggBatchId}
                title="Layer HDP%"
                titleHelp={<MetricHelp id="production-hdp-chart-help" label="HDP chart formula">HDP% for each date = total eggs collected that date (good + cracked, in eggs) ÷ live layer birds on that date × 100. The backend calculates the historical live-bird count. Missing egg records are gaps, not zero.</MetricHelp>}
                description="Daily eggs collected (good + cracked) as a percentage of the historical live-bird population."
                unit="percent"
                loadTrend={productionTrendApi.layerHdp}
                dateRange={dateRange}
              />
              <ProductionDistributionCharts eggCollections={periodEggCollections} batch={batches.find(batch => batch.id === eggBatchId)} dateRange={dateRange} />
              <div className="subsection">
                <h3>Egg inventory</h3>
                <p className="muted">Current egg balances are a live snapshot and are not rewound by the selected activity period.</p>
                <DataTable caption="Egg inventory" columns={[
                    { key: "goodCollected", label: "Good collected", render: row => formatEggQuantity(row.goodCollected, crateSize) }, { key: "goodSold", label: "Good sold", render: row => formatEggQuantity(row.goodSold, crateSize) },
                    { key: "goodRemaining", label: "Good remaining", render: row => formatEggQuantity(row.goodRemaining, crateSize) }, { key: "crackedCollected", label: "Cracked", render: row => formatEggQuantity(row.crackedCollected, crateSize) },
                    { key: "totalCollected", label: "Total collected", render: row => formatEggQuantity(row.totalCollected, crateSize) },
                  ]} rows={[{ id: "egg-inventory", goodCollected: eggInventory?.goodCollected ?? "—", goodSold: eggInventory?.goodSold ?? "—", goodRemaining: eggInventory?.goodRemaining ?? "—", crackedCollected: eggInventory?.crackedCollected ?? "—", totalCollected: eggInventory?.totalCollected ?? "—" }]} />
              </div>

              <div className="subsection">
                <h3>Record egg production</h3>
                <ModalForm title="Egg collection" description={`Enter crates and loose eggs. Each crate contains ${crateSize} eggs; Pomas stores the converted individual-egg totals.`} triggerLabel="Record collection" loading={saving} error={error} onDiscard={() => setEggCollectionForm(form => ({ batchId: form.batchId, date: todayLocalDate(), goodCrates: "0", goodLoose: "0", crackedCrates: "0", crackedLoose: "0", notes: "" }))}>
<ValidatedForm className="inline-form" onSubmit={saveEggCollection}>
                  <label className="field"><span>Collection date</span><input required type="date" value={eggCollectionForm.date} onChange={e=>setEggCollectionForm({...eggCollectionForm,date:e.target.value})}/></label>
                  <div className="form-grid egg-collection-quantity-grid">
                    <label className="field"><span>Good crates</span><NumericInput required min="0" step="1" value={eggCollectionForm.goodCrates} onChange={e=>setEggCollectionForm({...eggCollectionForm,goodCrates:e.target.value})} /></label>
                    <label className="field"><span>Good loose eggs (0–{crateSize - 1})</span><NumericInput required min="0" max={crateSize - 1} step="1" value={eggCollectionForm.goodLoose} onChange={e=>setEggCollectionForm({...eggCollectionForm,goodLoose:e.target.value})} /></label>
                    <label className="field"><span>Cracked crates</span><NumericInput required min="0" step="1" value={eggCollectionForm.crackedCrates} onChange={e=>setEggCollectionForm({...eggCollectionForm,crackedCrates:e.target.value})} /></label>
                    <label className="field"><span>Cracked loose eggs (0–{crateSize - 1})</span><NumericInput required min="0" max={crateSize - 1} step="1" value={eggCollectionForm.crackedLoose} onChange={e=>setEggCollectionForm({...eggCollectionForm,crackedLoose:e.target.value})} /></label>
                  </div>
                  <p className="muted">Good and cracked quantities are converted separately and saved as individual eggs. Loose eggs must be less than one crate.</p>
                  <label className="field"><span>Notes</span><input value={eggCollectionForm.notes} onChange={e=>setEggCollectionForm({...eggCollectionForm,notes:e.target.value})}/></label>
                  <button disabled={saving}>Record collection</button>
                </ValidatedForm>
</ModalForm>
                <DataTable caption="Egg collections" columns={[
                    { key: "recordDate", label: "Date" }, { key: "good", label: "Good", render: row => formatEggQuantity(row.good, crateSize) }, { key: "cracked", label: "Cracked", render: row => formatEggQuantity(row.cracked, crateSize) },
                    { key: "total", label: "Total", render: row => formatEggQuantity(row.total, crateSize) }, { key: "notes", label: "Notes", render: row => row.notes || "—" },
                  ]} rows={periodEggCollections} emptyMessage="No egg collections recorded for this layer batch. Record the first collection above." loading={eggRecordsLoading} error={eggRecordsError} onRetry={() => loadEggsForBatch(eggBatchId)} />
              </div>

              <div className="subsection">
                <h3>Egg sales</h3>
                <p className="muted">Current crate size: {crateSize} eggs. The sale stores the crate size used at the time, so changing settings does not rewrite history.</p>
                <ModalForm title="Egg sale" description="Record a sale from the available good-egg inventory." triggerLabel="Record egg sale" loading={saving} error={error} onDiscard={() => setEggSaleForm(form => ({ batchId: form.batchId, date: todayLocalDate(), customer: "", customerId: "", crates: "", pricePerCrateMinor: "" }))}>
<ValidatedForm className="inline-form" onSubmit={saveEggSale}>
                  <label className="field"><span>Sale date</span><input required type="date" value={eggSaleForm.date} onChange={e=>setEggSaleForm({...eggSaleForm,date:e.target.value})}/></label>
                  <label className="field"><span>Saved customer</span><select value={eggSaleForm.customerId} onChange={e=>{const id=e.target.value;const customer=customers.find(c=>c.id===id);setEggSaleForm({...eggSaleForm,customerId:id,customer:customer?.name||""});}}>
                    <option value="">Walk-in sale / no saved customer</option>
                    {customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                  </select></label>
                  {!eggSaleForm.customerId && <label className="field"><span>Walk-in customer name</span><input required maxLength="120" value={eggSaleForm.customer} onChange={e=>setEggSaleForm({...eggSaleForm,customer:e.target.value})} placeholder="Enter buyer name"/></label>}
                  <label className="field"><span>Crates e.g. 0.5 or 2.5</span><NumericInput required min="0.001" step="0.001" value={eggSaleForm.crates} onChange={e=>setEggSaleForm({...eggSaleForm,crates:e.target.value})} inputMode="decimal" /></label>
                  <label className="field"><span>Price per crate (₦)</span><NumericInput required value={eggSaleForm.pricePerCrateMinor} onChange={e=>setEggSaleForm({...eggSaleForm,pricePerCrateMinor:e.target.value})} /></label>
                  <button disabled={saving}>Record sale</button>
                </ValidatedForm>
</ModalForm>
                <DataTable caption="Egg sales" columns={[
                    { key: "recordDate", label: "Date" }, { key: "customer", label: "Customer" },
                    { key: "crates", label: "Crates", render: row => row.crates.toString() }, { key: "soldEggs", label: "Eggs sold", render: row => formatEggQuantity(row.soldEggs, crateSize) },
                    { key: "pricePerCrateMinor", label: "Price / crate", render: row => formatMoney(row.pricePerCrateMinor, farm.currency) },
                    { key: "totalAmountMinor", label: "Total", render: row => formatMoney(row.totalAmountMinor, farm.currency) },
                  ]} rows={periodEggSales} emptyMessage="No egg sales recorded for this layer batch yet." loading={eggRecordsLoading} error={eggRecordsError} onRetry={() => loadEggsForBatch(eggBatchId)} />
              </div>
            </>
          )}
        </section></PageSection>

      <PageSection page="production" tab="broiler"><section className="card full">
          <div className="section-head">
            <div>
              <h2>Meat-bird production</h2>
              <p className="muted">BROILER and TURKEY batches expose weight, growth, FCR, and bird sales. FCR is a batch-to-date snapshot; the weight trend follows the selected reporting period.</p>
            </div>
            <DateRangeFilter value={dateRange} timezone={farm?.timezone} dateFormat={applicationSettings?.dateFormat} onChange={setDateRange} />
          </div>

          <div className="subsection">
            <label className="field"><span>Meat-production batch</span><select value={broilerBatchId} onChange={e => {
              const id = e.target.value;
              setBroilerBatchId(id);
              setWeightForm(form => ({ ...form, batchId: id }));
              setBirdSaleForm(form => ({ ...form, batchId: id }));
              setPricingForm(form => ({ ...form, quantity: "" }));
              loadBroilerForBatch(id);
              loadBirdSalePopulation(id, birdSaleForm.date);
            }}>
              <option value="">Select a batch</option>
              {batches.filter(b => b.type === "BROILER" || b.type === "TURKEY").map(b =>
                <option key={b.id} value={b.id}>{b.code} · {b.status}</option>
              )}
            </select></label>
          </div>
          {!batches.some(batch => batch.type === "BROILER" || batch.type === "TURKEY") && <EmptyState variant="not-applicable" heading="No meat-bird batches available" description="Create a BROILER or TURKEY batch in Flocks before recording weights and bird sales." compact />}

          {broilerBatchId && (
            <>
              <ProductionTrendChart
                batchId={broilerBatchId}
                title="Meat-bird average weight"
                description="Average sampled bird weight by record date, in kilograms. Days without weight records appear as gaps."
                unit="kg"
                loadTrend={productionTrendApi.broilerAverageWeight}
                dateRange={dateRange}
              />
              <ProductionDistributionCharts weights={periodBroilerWeights} batch={batches.find(batch => batch.id === broilerBatchId)} dateRange={dateRange} />
              <div className="subsection">
                <h3>Growth summary</h3>
                <DataTable caption="Meat-bird growth summary" columns={[
                    { key: "averageWeightKg", label: "Average weight", render: row => row.averageWeightKg == null ? "—" : `${row.averageWeightKg} kg` },
                    { key: "weightGainKg", label: "Weight gain", render: row => row.weightGainKg == null ? "—" : `${row.weightGainKg} kg` },
                    { key: "feedConsumedKg", label: "Feed consumed (converted)", render: row => row.feedConsumedKg == null ? "—" : `${row.feedConsumedKg} kg` },
                    { key: "fcr", label: "FCR", render: row => row.fcr ?? "—" }, { key: "trend", label: "Trend records", render: row => row.trend?.length ?? 0 },
                  ]} rows={broilerGrowth ? [{ id: "growth-summary", ...broilerGrowth }] : []} emptyMessage="No growth summary available until weight records have been entered." notApplicable={!broilerBatchId} loading={broilerRecordsLoading} error={broilerRecordsError} onRetry={() => loadBroilerForBatch(broilerBatchId)} />
                <p className="muted">FCR uses converted kilograms of all recorded feed divided by live-weight gain. Configure each non-kg feed type’s kg-per-unit factor in Feed management. If any consumed feed type has an unknown conversion, feed consumed and FCR display — until the factor is configured.</p>
              </div>

              <div className="subsection">
                <h3>Record weight</h3>
                <ModalForm title="Weight record" description="Record the sampled bird count and total sample weight." triggerLabel="Record weight" loading={saving} error={error} onDiscard={() => setWeightForm(form => ({ ...emptyWeight, batchId: form.batchId }))}>
<ValidatedForm className="inline-form" onSubmit={saveWeight}>
                  <label className="field"><span>Record date</span><input required type="date" value={weightForm.date} onChange={e=>setWeightForm({...weightForm,date:e.target.value})}/></label>
                  <label className="field"><span>Sampled birds</span><NumericInput required min="1" value={weightForm.sampleQuantity} onChange={e=>setWeightForm({...weightForm,sampleQuantity:e.target.value})} /></label>
                  <label className="field"><span>Total sample weight (kg)</span><NumericInput required min="0.001" step="0.001" value={weightForm.totalWeightKg} onChange={e=>setWeightForm({...weightForm,totalWeightKg:e.target.value})} inputMode="decimal" /></label>
                  <label className="field"><span>Notes</span><input value={weightForm.notes} onChange={e=>setWeightForm({...weightForm,notes:e.target.value})}/></label>
                  <button disabled={saving}>Record weight</button>
                </ValidatedForm>
</ModalForm>
                <DataTable caption="Meat-bird weight records" columns={[
                    { key: "recordDate", label: "Date" }, { key: "sampleQuantity", label: "Sample" }, { key: "totalWeightKg", label: "Total kg" },
                    { key: "averageWeightKg", label: "Average kg" }, { key: "weightGainKg", label: "Gain kg/bird" },
                  ]} rows={periodBroilerWeights} emptyMessage="No weight records yet. Record a sample above to start the growth trend." loading={broilerRecordsLoading} error={broilerRecordsError} onRetry={() => loadBroilerForBatch(broilerBatchId)} />
              </div>

              <div className="subsection">
                <h3>Cost-based pricing</h3>
                <p className="muted">Actual cost comes from the backend bird-cost ledger. Prices are calculated by Spring Boot.</p>
                <ValidatedForm className="inline-form" onSubmit={async e=>{e.preventDefault(); await loadPricingForBatch(broilerBatchId, pricingForm.quantity, pricingForm.date);}}>
                  <label className="field"><span>Bird quantity</span><NumericInput required min="1" value={pricingForm.quantity} onChange={e=>setPricingForm({...pricingForm,quantity:e.target.value})} /></label>
                  <label className="field"><span>Pricing date</span><input required type="date" value={pricingForm.date} onChange={e=>setPricingForm({...pricingForm,date:e.target.value})}/></label>
                  <button disabled={saving}>Calculate price</button>
                </ValidatedForm>
                {pricing && <DataTable caption="Cost-based pricing calculation" columns={[
                    { key: "actualCostMinor", label: "Actual cost", render: row => formatMoney(row.actualCostMinor, farm.currency) },
                    { key: "targetMarginPercent", label: "Target margin", render: row => `${row.targetMarginPercent ?? "—"}%` },
                    { key: "targetPricePerBirdMinor", label: "Target price / bird", render: row => formatMoney(row.targetPricePerBirdMinor, farm.currency) },
                    { key: "workingMarginPercent", label: "Working margin", render: row => `${row.workingMarginPercent ?? "—"}%` },
                    { key: "workingPricePerBirdMinor", label: "Working price / bird", render: row => formatMoney(row.workingPricePerBirdMinor, farm.currency) },
                  ]} rows={[{ id: "pricing", ...pricing }]} />}
              </div>

              <div className="subsection">
                <h3>Bird sales</h3>
                <ModalForm title="Bird sale" description="Record a partial or full sale of birds from this batch." triggerLabel="Record bird sale" loading={saving} error={error} onDiscard={() => setBirdSaleForm(form => ({ ...emptyBirdSale, batchId: form.batchId }))}>
<ValidatedForm className="inline-form" onSubmit={saveBirdSale}>
                  <label className="field"><span>Sale date</span><input required type="date" value={birdSaleForm.date} onChange={e=>{const date=e.target.value;setBirdSaleForm(form=>({...form,date}));loadBirdSalePopulation(broilerBatchId,date);}}/></label>
                  <div className="field"><span>Available birds on sale date</span><strong aria-live="polite">{birdSalePopulation ? `${Number(birdSalePopulation.currentBirds).toLocaleString()} birds` : "Loading population…"}</strong><small className="muted">The available count is calculated for the selected sale date.</small></div>
                  <label className="field"><span>Quantity</span><NumericInput required min="1" max={birdSalePopulation?.currentBirds ?? undefined} value={birdSaleForm.quantity} onChange={e=>setBirdSaleForm({...birdSaleForm,quantity:e.target.value})} />{birdSalePopulation && <small className="muted">{birdSaleForm.quantity && Number(birdSaleForm.quantity)>0 && Number(birdSaleForm.quantity)<=birdSalePopulation.currentBirds ? `${(birdSalePopulation.currentBirds-Number(birdSaleForm.quantity)).toLocaleString()} birds will remain after this sale.` : `Enter 1 to ${Number(birdSalePopulation.currentBirds).toLocaleString()} birds.`}</small>}</label>
                  <label className="field"><span>Price per bird (₦)</span><NumericInput required value={birdSaleForm.pricePerBirdMinor} onChange={e=>setBirdSaleForm({...birdSaleForm,pricePerBirdMinor:e.target.value})} /></label>
                  <div className="field"><span>Estimated total sale amount</span><strong aria-live="polite">{birdSaleTotalMinor == null ? "Enter a valid quantity and price." : formatMoney(birdSaleTotalMinor, farm.currency)}</strong><small className="muted">Calculated as quantity × price per bird. This is the amount that will be recorded as sale revenue.</small></div>
                  <label className="field"><span>Saved customer</span><select value={birdSaleForm.customerId} onChange={e=>{const id=e.target.value;const customer=customers.find(c=>c.id===id);setBirdSaleForm({...birdSaleForm,customerId:id,customer:customer?.name||""});}}>
                    <option value="">Walk-in sale / no saved customer</option>
                    {customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                  </select></label>
                  {!birdSaleForm.customerId && <label className="field"><span>Walk-in customer name</span><input required maxLength="120" value={birdSaleForm.customer} onChange={e=>setBirdSaleForm({...birdSaleForm,customer:e.target.value})} placeholder="Enter buyer name"/></label>}
                  <button disabled={saving || !birdSalePopulation || birdSalePopulation.currentBirds < 1 || Number(birdSaleForm.quantity) > birdSalePopulation.currentBirds}>Record bird sale</button>
                </ValidatedForm>
</ModalForm>
                <DataTable caption="Meat-bird sales" columns={[
                    { key: "recordDate", label: "Date" }, { key: "quantity", label: "Quantity" },
                    { key: "pricePerBirdMinor", label: "Price / bird", render: row => formatMoney(row.pricePerBirdMinor, farm.currency) },
                    { key: "totalAmountMinor", label: "Total", render: row => formatMoney(row.totalAmountMinor, farm.currency) },
                    { key: "customer", label: "Customer" },
                  ]} rows={periodBroilerSales} emptyMessage="No bird sales recorded for this meat-bird batch yet." loading={broilerRecordsLoading} error={broilerRecordsError} onRetry={() => loadBroilerForBatch(broilerBatchId)} />
              </div>
            </>
          )}
        </section></PageSection>
    </PageTemplate>
  );
}
