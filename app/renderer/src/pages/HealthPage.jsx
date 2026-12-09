import { useContext, useEffect } from "react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "../components/ValidatedForm.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import OptionalFields from "../components/OptionalFields.jsx";
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { ModalForm } from "../components/Modal.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "../components/PageSection.jsx";
// eslint-disable-next-line no-unused-vars
import PageTemplate from "../components/PageTemplate.jsx";
// eslint-disable-next-line no-unused-vars
import EmptyState from "../components/EmptyState.jsx";
// eslint-disable-next-line no-unused-vars
import DataTable from "../components/DataTable.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "../components/NumericInput.jsx";

export default function HealthPage() {
  const { error } = useContext(FarmManagerContext);
  const { formatMoney, farm, batches, selectedBatchId, healthBatchId, setHealthBatchId, healthRecordsLoading, healthRecordsError, healthForm, setHealthForm, drugForm, setDrugForm, vaccinationForm, setVaccinationForm, emptyHealth, emptyDrug, emptyVaccination, healthRecords, drugRecords, vaccinationRecords, saving, saveHealth, saveDrug, saveVaccination, loadHealthForBatch } = useContext(FarmManagerContext);
  const batchOptions = <><option value="">Batch</option>{batches.filter(batch => batch.status === "ACTIVE").map(batch => <option key={batch.id} value={batch.id}>{batch.code}</option>)}</>;
  useEffect(() => {
    const selectedBatchExists = batches.some(batch => batch.id === healthBatchId);
    if (batches.length > 0 && !selectedBatchExists) {
      const preferredBatch = batches.find(batch => batch.id === selectedBatchId)
        || batches.find(batch => batch.status === "ACTIVE")
        || batches[0];
      setHealthBatchId(preferredBatch.id);
      return;
    }
    void loadHealthForBatch(healthBatchId);
  }, [batches, healthBatchId, selectedBatchId, setHealthBatchId, loadHealthForBatch]);

  useEffect(() => {
    function refreshAfterHealthMutation(event) {
      const path = event.detail?.path || "";
      const affectsHealth = path === "/imports/csv/health"
        || /^\/batches\/[^/]+\/(?:health|drugs|vaccinations)(?:\/|$)/.test(path);
      if (affectsHealth && healthBatchId) void loadHealthForBatch(healthBatchId);
    }

    window.addEventListener("pomas:data-mutated", refreshAfterHealthMutation);
    return () => window.removeEventListener("pomas:data-mutated", refreshAfterHealthMutation);
  }, [healthBatchId, loadHealthForBatch]);

  return (
    <PageTemplate className="grid pomas-page page-health">
      {batches.length === 0 && <EmptyState className="empty-state" role="status">No batches yet. Create a batch in <a href="#flocks/flocks">Flocks → Batches</a> before recording health, treatment, or vaccination details.</EmptyState>}
      <section className="card full health-batch-context"><div className="section-head"><div><p className="eyebrow">BATCH CONTEXT</p><h2>Health history</h2><p className="muted">Choose the batch shown across Health records, Drugs & treatments, and Vaccination.</p></div><label>Selected batch<select aria-label="Health history batch" value={healthBatchId} onChange={event => setHealthBatchId(event.target.value)}><option value="">Select batch</option>{batches.map(batch => <option key={batch.id} value={batch.id}>{batch.code}{batch.status !== "ACTIVE" ? " · " + batch.status.toLowerCase() : ""}</option>)}</select></label></div>{healthRecordsLoading && <p className="muted" role="status" aria-live="polite">Loading health history…</p>}</section>
      <PageSection page="health" tab="health-record">
        <section id="health" className="card full"><div className="section-head"><h2>Health records</h2><p className="muted">Record symptoms, conditions, and action taken. Treatments and vaccinations are tracked separately.</p></div>
          <ModalForm title="Health record" description="Record a health condition and the action taken." triggerLabel="Add health record" loading={saving} error={error} onDiscard={() => setHealthForm(form => ({ ...emptyHealth, batchId: form.batchId }))}>
<ValidatedForm className="form-grid" onSubmit={saveHealth}>
            <label>Batch<select required value={healthForm.batchId} onChange={event => setHealthForm({...healthForm,batchId:event.target.value})}>{batchOptions}</select></label>
            <label>Date<input required type="date" value={healthForm.date} onChange={event => setHealthForm({...healthForm,date:event.target.value})}/></label>
            <label>Condition / problem<input required value={healthForm.conditionProblem} onChange={event => setHealthForm({...healthForm,conditionProblem:event.target.value})}/></label>
            <label>Description<input required value={healthForm.description} onChange={event => setHealthForm({...healthForm,description:event.target.value})}/></label>
            <label className="full">Action taken<input required value={healthForm.action} onChange={event => setHealthForm({...healthForm,action:event.target.value})}/></label>
            <button disabled={saving}>Record health issue</button>
          </ValidatedForm>
</ModalForm>
          <DataTable caption="Health records" columns={[
              { key: "recordDate", label: "Date" }, { key: "conditionProblem", label: "Condition" },
              { key: "description", label: "Description" }, { key: "action", label: "Action" },
            ]} rows={healthRecords} loading={healthRecordsLoading} error={healthRecordsError} onRetry={() => loadHealthForBatch(healthBatchId)} emptyMessage="No health records for this batch yet. Record the first health observation above." notApplicable={!healthBatchId} />
        </section>
      </PageSection>

      <PageSection page="health" tab="drugs">
        <section className="card full"><div className="section-head"><h2>Drugs & treatments</h2><p className="muted">Each drug record creates one shared DRUGS expense. Do not record the same cost again as a separate expense.</p></div>
          <ModalForm title="Drug record" description="Record treatment details and associated cost." triggerLabel="Record drug use" loading={saving} error={error} onDiscard={() => setDrugForm(form => ({ ...emptyDrug, batchId: form.batchId }))}>
<ValidatedForm className="form-grid" onSubmit={saveDrug}>
            <label>Batch<select required value={drugForm.batchId} onChange={event => setDrugForm({...drugForm,batchId:event.target.value})}>{batchOptions}</select></label>
            <label>Date<input required type="date" value={drugForm.date} onChange={event => setDrugForm({...drugForm,date:event.target.value})}/></label>
            <label>Drug<input required value={drugForm.drug} onChange={event => setDrugForm({...drugForm,drug:event.target.value})}/></label>
            <label>Quantity<NumericInput required min="1" step="1" value={drugForm.quantity} onChange={event => setDrugForm({...drugForm,quantity:event.target.value})} /></label>
            <label>Cost (₦)<NumericInput required value={drugForm.costMinor} onChange={event => setDrugForm({...drugForm,costMinor:event.target.value})} /></label>
            <label>Reason<input required value={drugForm.reason} onChange={event => setDrugForm({...drugForm,reason:event.target.value})}/></label>
            <button disabled={saving}>Record drug</button>
          </ValidatedForm>
</ModalForm>
          <DataTable caption="Drug and treatment records" columns={[
              { key: "recordDate", label: "Date" }, { key: "drug", label: "Drug" }, { key: "quantity", label: "Quantity" },
              { key: "costMinor", label: "Cost", render: row => formatMoney(row.costMinor, farm.currency) }, { key: "reason", label: "Reason" },
            ]} rows={drugRecords} loading={healthRecordsLoading} error={healthRecordsError} onRetry={() => loadHealthForBatch(healthBatchId)} emptyMessage="No drug treatments recorded for this batch yet." notApplicable={!healthBatchId} />
        </section>
      </PageSection>

      <PageSection page="health" tab="vaccination">
        <section className="card full"><div className="section-head"><h2>Vaccination</h2><p className="muted">Keep vaccine schedule and administration history separate from illness and drug records.</p></div>
          <ModalForm title="Vaccination record" description="Record vaccination details for the selected batch." triggerLabel="Record vaccination" loading={saving} error={error} onDiscard={() => setVaccinationForm(form => ({ ...emptyVaccination, batchId: form.batchId }))}>
<ValidatedForm className="form-grid" onSubmit={saveVaccination}>
            <label>Batch<select required value={vaccinationForm.batchId} onChange={event => setVaccinationForm({...vaccinationForm,batchId:event.target.value})}>{batchOptions}</select></label>
            <label>Date<input required type="date" value={vaccinationForm.date} onChange={event => setVaccinationForm({...vaccinationForm,date:event.target.value})}/></label>
            <label>Vaccine<input required value={vaccinationForm.vaccine} onChange={event => setVaccinationForm({...vaccinationForm,vaccine:event.target.value})}/></label>
            <label>Dose<input required value={vaccinationForm.dose} onChange={event => setVaccinationForm({...vaccinationForm,dose:event.target.value})}/></label>
            <label>Quantity<NumericInput required min="1" step="1" value={vaccinationForm.quantity} onChange={event => setVaccinationForm({...vaccinationForm,quantity:event.target.value})} /></label>
            <OptionalFields title="Administration details"><label>Notes (optional)<input value={vaccinationForm.notes} onChange={event => setVaccinationForm({...vaccinationForm,notes:event.target.value})}/></label></OptionalFields>
            <button disabled={saving}>Record vaccination</button>
          </ValidatedForm>
</ModalForm>
          <DataTable caption="Vaccination records" columns={[
              { key: "recordDate", label: "Date" }, { key: "vaccine", label: "Vaccine" }, { key: "dose", label: "Dose" },
              { key: "quantity", label: "Quantity" }, { key: "notes", label: "Notes", render: row => row.notes || "—" },
            ]} rows={vaccinationRecords} loading={healthRecordsLoading} error={healthRecordsError} onRetry={() => loadHealthForBatch(healthBatchId)} emptyMessage="No vaccinations recorded for this batch yet." notApplicable={!healthBatchId} />
        </section>
      </PageSection>
    </PageTemplate>
  );
}
