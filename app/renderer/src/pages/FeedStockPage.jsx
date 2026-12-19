import { useContext, useEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "../components/ValidatedForm.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import OptionalFields from "../components/OptionalFields.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import MultiStepForm from "../components/MultiStepForm.jsx";
import { feedApi, inventoryApi } from "../services/api.js";
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import { ConfirmAction, ModalForm } from "../components/Modal.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ContextDrawer, { DrawerDetails } from "../components/ContextDrawer.jsx";
// eslint-disable-next-line no-unused-vars
import DataTable from "../components/DataTable.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "../components/PageSection.jsx";
// eslint-disable-next-line no-unused-vars
import PageTemplate from "../components/PageTemplate.jsx";
// eslint-disable-next-line no-unused-vars
import { InventoryAnalytics } from "../components/AnalyticsCharts.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "../components/NumericInput.jsx";

export default function FeedStockPage() {
  const { error } = useContext(FarmManagerContext);
  const [inventoryItemOpenSignal, setInventoryItemOpenSignal] = useState(0);
  const [supplierOpenSignal, setSupplierOpenSignal] = useState(0);
  const { dataLoadError, retryData, setDataLoadError, formatMoney, farm, dateRange, setDateRange, applicationSettings, batches, feedTypes, setFeedTypes, feedInventory, feedTypeForm, setFeedTypeForm, feedUsageForm, setFeedUsageForm, useFeed, feedUsageModalSignal, feedQuantity, setError, setSaving, feedPurchaseForm, setFeedPurchaseForm, inventoryItems, setInventoryItems, inventoryItemForm, setInventoryItemForm, emptyInventoryItem, emptyInventoryMovement, emptyFeedPurchase, emptySupplier, feedPurchaseModalSignal, editingInventoryItemId, editInventoryItem, cancelInventoryItemEdit, inventoryMovementForm, setInventoryMovementForm, inventoryMovements, suppliers, supplierForm, setSupplierForm, editingSupplierId, editSupplier, cancelSupplierEdit, saveSupplier, archiveSupplier, saving, saveInventoryItem, loadInventoryMovements, saveInventoryMovement, createFeedType, purchaseFeed } = useContext(FarmManagerContext);
  const [purchaseForm, setPurchaseForm] = useState({ itemId: "", purchaseDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), quantity: "", totalCost: "", supplierId: "", batchId: "", notes: "" });
  const [openingStockForm, setOpeningStockForm] = useState({
    feedTypeId: "", effectiveDate: "", quantity: "", reason: "",
  });
  const [openingBalances, setOpeningBalances] = useState([]);
  const [openingBalancesLoading, setOpeningBalancesLoading] = useState(false);
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [purchaseHistoryLoading, setPurchaseHistoryLoading] = useState(true);
  const [purchaseHistoryError, setPurchaseHistoryError] = useState("");
  const [feedSales, setFeedSales] = useState([]);
  const [feedSalesLoading, setFeedSalesLoading] = useState(true);
  const [feedSalesError, setFeedSalesError] = useState("");
  const [saleForm, setSaleForm] = useState({ feedTypeId: "", saleDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), quantity: "", unitPrice: "", customerName: "" });
  const [reversingSale, setReversingSale] = useState(null);
  const [saleReversalReason, setSaleReversalReason] = useState("");
  const saleRequestKeyRef = useRef(null);
  const [usageHistory, setUsageHistory] = useState([]);
  const [usageHistoryTotal, setUsageHistoryTotal] = useState(0);
  const [usageHistoryLoading, setUsageHistoryLoading] = useState(true);
  const [usageHistoryError, setUsageHistoryError] = useState("");
  const [usageFilters, setUsageFilters] = useState({ batchId: "", feedTypeId: "", from: "", to: "" });
  const [usageOffset, setUsageOffset] = useState(0);
  const [usageReloadKey, setUsageReloadKey] = useState(0);
  const usageLimit = 20;
  const activeBatches = batches.filter(batch => batch.status === "ACTIVE");
  const usageBatch = activeBatches.find(batch => batch.id === feedUsageForm.batchId);
  const applicableUsageTypes = feedTypes.filter(type => type.status === "ACTIVE"
    && usageBatch && (type.applicableTypes || []).includes(usageBatch.type));

  const [editingFeedType, setEditingFeedType] = useState(null);
  const [drawerRecord, setDrawerRecord] = useState(null);
  const [drawerMovementItemId, setDrawerMovementItemId] = useState("");
  const drawerMovementRequestRef = useRef(0);

  useEffect(() => {
    let active = true;
    const loadPurchaseHistory = async () => {
      if (active) setPurchaseHistoryLoading(true);
      try {
        const rows = await feedApi.purchases();
        if (active) {
          setPurchaseHistory(Array.isArray(rows) ? rows : []);
          setPurchaseHistoryError("");
        }
      } catch (loadError) {
        if (active) setPurchaseHistoryError(loadError.message || "Could not load feed purchase history.");
      } finally {
        if (active) setPurchaseHistoryLoading(false);
      }
    };
    const handleMutation = event => {
      if (String(event?.detail?.path || "").includes("/feed/purchases")) loadPurchaseHistory();
    };

    loadPurchaseHistory();
    window.addEventListener("pomas:data-mutated", handleMutation);
    return () => {
      active = false;
      window.removeEventListener("pomas:data-mutated", handleMutation);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadSales = async () => {
      if (active) setFeedSalesLoading(true);
      try {
        const rows = await feedApi.sales();
        if (active) {
          setFeedSales(Array.isArray(rows) ? rows : []);
          setFeedSalesError("");
        }
      } catch (loadError) {
        if (active) setFeedSalesError(loadError.message || "Could not load external feed sales.");
      } finally {
        if (active) setFeedSalesLoading(false);
      }
    };
    const handleMutation = event => {
      if (String(event?.detail?.path || "").includes("/feed/sales")) loadSales();
    };
    loadSales();
    window.addEventListener("pomas:data-mutated", handleMutation);
    return () => {
      active = false;
      window.removeEventListener("pomas:data-mutated", handleMutation);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setUsageHistoryLoading(true);
    setUsageHistoryError("");
    feedApi.usageHistory({ ...usageFilters, limit: usageLimit, offset: usageOffset })
      .then(result => {
        if (!active) return;
        setUsageHistory(Array.isArray(result?.items) ? result.items : []);
        setUsageHistoryTotal(Number(result?.total || 0));
      })
      .catch(loadError => {
        if (active) {
          setUsageHistory([]);
          setUsageHistoryTotal(0);
          setUsageHistoryError(loadError.message || "Could not load feed usage history.");
        }
      })
      .finally(() => { if (active) setUsageHistoryLoading(false); });
    return () => { active = false; };
  }, [usageFilters, usageOffset, usageReloadKey]);

  useEffect(() => {
    const refreshUsage = event => {
      const path = String(event?.detail?.path || "");
      if (path.includes("/feed/batches/") && path.endsWith("/usage")) {
        setUsageOffset(0);
        setUsageReloadKey(value => value + 1);
      }
    };
    window.addEventListener("pomas:data-mutated", refreshUsage);
    return () => window.removeEventListener("pomas:data-mutated", refreshUsage);
  }, []);

  function feedProductLabel(type) {
    const brand = type.brand ? ` · ${type.brand}` : "";
    return `${type.name}${brand} (${type.unit})`;
  }

  function openInventoryDetails(item) {
    const requestId = ++drawerMovementRequestRef.current;
    setDrawerMovementItemId("");
    setDrawerRecord({
      kind: "inventory",
      item,
      title: item.name,
      description: "Inventory profile and recorded stock movements.",
      fields: [
        ["Reorder level", `${item.reorderLevel ?? "—"} ${item.unit || ""}`.trim()],
        ["Unit", item.unit],
      ].filter(([, value]) => value !== null && value !== undefined && value !== ""),
    });
    Promise.resolve(loadInventoryMovements(item.id)).finally(() => {
      if (drawerMovementRequestRef.current === requestId) setDrawerMovementItemId(item.id);
    });
  }

  function openSupplierDetails(supplier) {
    drawerMovementRequestRef.current += 1;
    const relatedBatches = batches.filter(batch => batch.supplierId === supplier.id);
    setDrawerRecord({
      kind: "supplier",
      supplier,
      title: supplier.name,
      description: "Supplier contact profile and batches that reference this supplier as their source.",
      fields: [
        ["Phone numbers", (supplier.phoneNumbers?.length ? supplier.phoneNumbers : (supplier.phone ? [supplier.phone] : [])).join(", ")],
        ["Email", supplier.email],
        ["Address", supplier.address],
        ["Notes", supplier.notes],
      ].filter(([, value]) => value !== null && value !== undefined && value !== ""),
      relatedBatches,
    });
  }

  async function saveFeedProduct(event) {
    event.preventDefault();
    if (!editingFeedType) return;
    const packageWeightKg = editingFeedType.packageWeightKg.trim() === ""
      ? null : Number(editingFeedType.packageWeightKg);
    if (packageWeightKg !== null && (!Number.isFinite(packageWeightKg) || packageWeightKg <= 0)) {
      setError("Package weight must be greater than zero, or left blank when unknown.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await feedApi.updateType(editingFeedType.id, {
        name: editingFeedType.name.trim(),
        brand: editingFeedType.brand.trim() || null,
        packagingName: editingFeedType.packagingName.trim() || null,
        packageWeightKg,
      });
      setFeedTypes(current => current.map(item => item.id === updated.id ? updated : item)
        .sort((a, b) => a.name.localeCompare(b.name) || (a.brand || "").localeCompare(b.brand || "")));
      setEditingFeedType(null);
    } catch (error) {
      setError(error.message || "Could not update feed product details.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    let active = true;
    if (!feedTypes.length) {
      setOpeningBalances([]);
      setOpeningBalancesLoading(false);
      return () => { active = false; };
    }
    setOpeningBalancesLoading(true);
    Promise.all(feedTypes.map(type => feedApi.openingBalances(type.id)))
      .then(results => {
        if (active) setOpeningBalances(results.flat());
      })
      .catch(error => {
        if (active) {
          setDataLoadError(error.message || "Could not load opening-stock history.");
          setError(error.message || "Could not load opening-stock history.");
        }
      })
      .finally(() => {
        if (active) setOpeningBalancesLoading(false);
      });
    return () => { active = false; };
  }, [feedTypes, setError, setDataLoadError]);

  async function recordOpeningStock(event) {
    event.preventDefault();
    const type = feedTypes.find(item => item.id === openingStockForm.feedTypeId);
    if (!type) {
      setError("Select a feed type before recording opening stock.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await feedApi.createOpeningBalance({
        feedTypeId: type.id,
        effectiveDate: openingStockForm.effectiveDate,
        quantity: Number(openingStockForm.quantity),
        unit: type.unit,
        reason: openingStockForm.reason.trim(),
      });
      const history = await feedApi.openingBalances(type.id);
      setOpeningBalances(current => [
        ...current.filter(item => item.feedTypeId !== type.id),
        ...history,
      ]);
      setOpeningStockForm(current => ({ ...current, quantity: "", reason: "" }));
    } catch (error) {
      setError(error.message || "Could not record opening stock.");
    } finally {
      setSaving(false);
    }
  }

  async function recordFeedSale(event) {
    event.preventDefault();
    const type = feedTypes.find(item => item.id === saleForm.feedTypeId);
    const quantity = Number(String(saleForm.quantity).replaceAll(",", ""));
    const unitPriceMinor = Math.round(Number(String(saleForm.unitPrice).replaceAll(",", "")) * 100);
    if (!type || !Number.isFinite(quantity) || quantity <= 0
        || !Number.isSafeInteger(unitPriceMinor) || unitPriceMinor <= 0
        || !saleForm.customerName.trim()) {
      setError("Enter a feed product, positive quantity, valid unit price and buyer name.");
      return;
    }
    setSaving(true);
    setError("");
    const idempotencyKey = saleRequestKeyRef.current
      || (window.crypto?.randomUUID?.() || ("feed-sale-" + Date.now() + "-" + Math.random()));
    saleRequestKeyRef.current = idempotencyKey;
    try {
      await feedApi.createSale({
        feedTypeId: type.id, saleDate: saleForm.saleDate, quantity,
        customerName: saleForm.customerName.trim(), unitPriceMinor,
      }, idempotencyKey);
      saleRequestKeyRef.current = null;
      setSaleForm(current => ({ ...current, quantity: "", unitPrice: "", customerName: "" }));
      setFeedSales(await feedApi.sales());
    } catch (saveError) {
      setError(saveError.message || "Could not record the feed sale.");
    } finally {
      setSaving(false);
    }
  }

  async function reverseFeedSale(event) {
    event.preventDefault();
    if (!reversingSale || !saleReversalReason.trim()) {
      setError("A reason is required to reverse a feed sale.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await feedApi.reverseSale(reversingSale.id, saleReversalReason.trim());
      setReversingSale(null);
      setSaleReversalReason("");
      setFeedSales(await feedApi.sales());
    } catch (saveError) {
      setError(saveError.message || "Could not reverse the feed sale.");
    } finally {
      setSaving(false);
    }
  }

  async function saveConversion(event, type) {
    event.preventDefault();
    const raw = event.currentTarget.elements.kgPerUnit.value.replaceAll(",", "").trim();
    const kgPerUnit = raw === "" ? null : Number(raw);
    if (kgPerUnit !== null && (!Number.isFinite(kgPerUnit) || kgPerUnit <= 0)) {
      setError("Kilograms per unit must be greater than zero, or left blank when unknown.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await feedApi.updateConversion(type.id, kgPerUnit);
      setFeedTypes(current => current.map(item => item.id === updated.id ? updated : item));
    } catch (error) {
      setError(error.message || "Could not update feed conversion.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageTemplate className="grid pomas-page page-feed-stock">
      <PageSection page="feed-stock" tab="feed"><section id="feed" className="card full">
          <div className="section-head"><h2>Feed management</h2><p className="muted">Purchases create inventory and one expense. Usage consumes FIFO stock and adds its cost to the batch once. FCR converts feed usage to kilograms using each feed type’s configured kg-per-unit factor. Leave unknown units unset until the farm confirms the package weight.</p></div>
          <div className="subsection">
            <h3>Feed types</h3>
            <p className="muted">A feed product is identified by its feed name and brand. The same feed name can be registered under different brands. Editing product details keeps its existing purchases, opening stock, usage and FIFO history attached to the same record.</p>
            <ValidatedForm className="inline-form" onSubmit={createFeedType}>
              <label className="field"><span>Name e.g. Starter</span><input required value={feedTypeForm.name} onChange={e=>setFeedTypeForm({...feedTypeForm,name:e.target.value})}/></label>
              <label className="field"><span>Brand (optional)</span><input value={feedTypeForm.brand} onChange={e=>setFeedTypeForm({...feedTypeForm,brand:e.target.value})}/></label>
              <label className="field"><span>Package name</span><input value={feedTypeForm.packagingName} onChange={e=>setFeedTypeForm({...feedTypeForm,packagingName:e.target.value})}/></label>
              <label className="field"><span>Package weight in kg (leave blank if unknown)</span><NumericInput min="0.001" step="0.001" value={feedTypeForm.packageWeightKg} onChange={e=>setFeedTypeForm({...feedTypeForm,packageWeightKg:e.target.value})} inputMode="decimal" /></label>
              <label className="field"><span>Unit e.g. bag or kg</span><input required value={feedTypeForm.unit} onChange={e=>setFeedTypeForm({...feedTypeForm,unit:e.target.value,kgPerUnit:e.target.value.trim().toLowerCase()==="kg"?"1":feedTypeForm.kgPerUnit})}/></label>
              <label className="field"><span>Kg per unit (leave blank if unknown)</span><NumericInput min="0.001" step="0.001" value={feedTypeForm.unit.trim().toLowerCase()==="kg"?"1":feedTypeForm.kgPerUnit} disabled={feedTypeForm.unit.trim().toLowerCase()==="kg"} onChange={e=>setFeedTypeForm({...feedTypeForm,kgPerUnit:e.target.value})} inputMode="decimal" /></label>
              <fieldset className="field applicability-selector">
                <legend>Applicable to</legend>
                {[
                  ["LAYER", "Layers"],
                  ["BROILER", "Broilers"],
                  ["TURKEY", "Turkeys"],
                ].map(([type, label]) => (
                  <label key={type}>
                    <input
                      type="checkbox"
                      checked={(feedTypeForm.applicableTypes || []).includes(type)}
                      onChange={event => setFeedTypeForm({
                        ...feedTypeForm,
                        applicableTypes: event.target.checked
                          ? [...(feedTypeForm.applicableTypes || []), type]
                          : (feedTypeForm.applicableTypes || []).filter(item => item !== type),
                      })}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <button disabled={saving || !(feedTypeForm.applicableTypes || []).length}>Add feed type</button>
            </ValidatedForm>
            {editingFeedType && <ValidatedForm className="inline-form" aria-label="Edit feed product" onSubmit={saveFeedProduct}>
              <h4>Edit feed product</h4>
              <label className="field"><span>Product name</span><input required value={editingFeedType.name} onChange={event => setEditingFeedType({ ...editingFeedType, name: event.target.value })}/></label>
              <label className="field"><span>Brand</span><input value={editingFeedType.brand} onChange={event => setEditingFeedType({ ...editingFeedType, brand: event.target.value })}/></label>
              <label className="field"><span>Package name</span><input value={editingFeedType.packagingName} onChange={event => setEditingFeedType({ ...editingFeedType, packagingName: event.target.value })}/></label>
              <label className="field"><span>Package weight in kg (leave blank if unknown)</span><NumericInput min="0.001" step="0.001" value={editingFeedType.packageWeightKg} onChange={event => setEditingFeedType({ ...editingFeedType, packageWeightKg: event.target.value })} inputMode="decimal" /></label>
              <button disabled={saving || !editingFeedType.name.trim()}>Save product details</button>
              <button type="button" className="secondary" disabled={saving} onClick={() => setEditingFeedType(null)}>Cancel</button>
            </ValidatedForm>}
            <DataTable caption="Feed types and unit conversions" columns={[
              { key: "name", label: "Product" }, { key: "brand", label: "Brand", render: type => type.brand || "—" }, { key: "packagingName", label: "Package", render: type => type.packagingName || "—" }, { key: "packageWeightKg", label: "Package weight", render: type => type.packageWeightKg == null ? "Unknown" : `${type.packageWeightKg} kg` }, { key: "unit", label: "Unit" }, { key: "applicableTypes", label: "For", render: type => (type.applicableTypes || []).map(value => ({ LAYER: "Layers", BROILER: "Broilers", TURKEY: "Turkeys" }[value] || value)).join(", ") || "—" },
              { key: "kgPerUnit", label: "Kg per unit", render: type => type.kgPerUnit == null ? "Unknown" : `${type.kgPerUnit} kg` },
              { key: "conversion", label: "Conversion setup", render: type => type.status === "ACTIVE" ? <ValidatedForm className="inline-form" onSubmit={event => saveConversion(event, type)}><label className="field"><span>Kg per {type.unit}</span><NumericInput name="kgPerUnit" aria-label={`Kilograms per ${type.unit} for ${type.name}`} min="0.001" step="0.001" defaultValue={type.kgPerUnit ?? ""} placeholder="Unknown" disabled={type.unit.trim().toLowerCase() === "kg"}  inputMode="decimal" /></label><button disabled={saving || type.unit.trim().toLowerCase() === "kg"}>Save conversion</button></ValidatedForm> : "Archived" },
              { key: "status", label: "Status" },
              { key: "actions", label: "Actions", render: type => <button type="button" className="secondary" disabled={saving} onClick={() => setEditingFeedType({
                id: type.id, name: type.name, brand: type.brand || "", packagingName: type.packagingName || "",
                packageWeightKg: type.packageWeightKg == null ? "" : String(type.packageWeightKg),
              })}>Edit details</button> },
            ]} rows={feedTypes} emptyMessage="No feed types yet. Configure a feed product using the form above before recording purchases or usage." />
          </div>

          <div className="subsection">
            <h3>Add opening stock</h3>
            <p className="muted">Record feed already on the farm or received without a purchase. This creates an unvalued FIFO stock lot only. It does not create a supplier, purchase, invoice, or feed expense. If it is consumed, the affected feed cost is shown as unknown rather than ₦0.</p>
            <ValidatedForm className="inline-form" onSubmit={recordOpeningStock}>
              <label className="field"><span>Feed type</span><select required value={openingStockForm.feedTypeId} onChange={event => setOpeningStockForm({ ...openingStockForm, feedTypeId: event.target.value })}>
                <option value="">Select feed type</option>
                {feedTypes.filter(type => type.status === "ACTIVE").map(type => <option key={type.id} value={type.id}>{feedProductLabel(type)}</option>)}
              </select></label>
              <label className="field"><span>Effective date</span><input required type="date" value={openingStockForm.effectiveDate} onChange={event => setOpeningStockForm({ ...openingStockForm, effectiveDate: event.target.value })}/></label>
              <label className="field"><span>Quantity</span><NumericInput required min="0.001" step="0.001" value={openingStockForm.quantity} onChange={event => setOpeningStockForm({ ...openingStockForm, quantity: event.target.value })} inputMode="decimal" /></label>
              <label className="field"><span>Reason / source</span><input required maxLength="500" value={openingStockForm.reason} onChange={event => setOpeningStockForm({ ...openingStockForm, reason: event.target.value })} placeholder="e.g. Physical stock count at setup"/></label>
              <button disabled={saving || !openingStockForm.feedTypeId}>Record opening stock</button>
            </ValidatedForm>
            <DataTable caption="Opening stock history" columns={[
              { key: "effectiveDate", label: "Effective date" },
              { key: "feedTypeName", label: "Feed" },
              { key: "brand", label: "Brand", render: item => item.brand || "—" },
              { key: "quantityMilli", label: "Quantity", render: item => `${feedQuantity(item.quantityMilli)} ${item.unit}` },
              { key: "reason", label: "Reason / source" },
              { key: "valuation", label: "Valuation", render: () => "Unvalued opening stock" },
            ]} rows={openingBalances} emptyMessage="No opening stock recorded yet. Enter an opening balance above if the farm already has feed on hand." loading={openingBalancesLoading} error={dataLoadError} onRetry={retryData} />
          </div>

          <div className="subsection">
            <div className="section-head"><h3>Feed usage</h3><p className="muted">Record feed issued to an active batch and review recent transactions before entering another one. Successful entries consume the existing FIFO stock ledger.</p></div>
            <ModalForm title="Record feed usage" description="Record the feed consumed by an active batch. The backend validates applicability, stock and FIFO costing." triggerLabel="Record feed usage" openSignal={feedUsageModalSignal} loading={saving} error={error} onDiscard={() => setFeedUsageForm(form => ({ ...form, quantity: "", reason: "" }))}>
              <ValidatedForm className="form-grid" onSubmit={useFeed}>
                <label>Batch<select required value={feedUsageForm.batchId} onChange={event => {
                  const batch = activeBatches.find(item => item.id === event.target.value);
                  const types = feedTypes.filter(type => type.status === "ACTIVE" && batch && (type.applicableTypes || []).includes(batch.type));
                  setFeedUsageForm(form => ({ ...form, batchId: event.target.value, feedTypeId: types.some(type => type.id === form.feedTypeId) ? form.feedTypeId : "", unit: types.find(type => type.id === form.feedTypeId)?.unit || types[0]?.unit || "bag" }));
                }}><option value="">Select batch</option>{activeBatches.map(batch => <option key={batch.id} value={batch.id}>{batch.code} · {batch.type}</option>)}</select></label>
                <label>Usage date<input type="date" required value={feedUsageForm.usageDate} onChange={event => setFeedUsageForm(form => ({ ...form, usageDate: event.target.value }))}/></label>
                <label>Feed type<select required value={feedUsageForm.feedTypeId} onChange={event => {
                  const type = applicableUsageTypes.find(item => item.id === event.target.value);
                  setFeedUsageForm(form => ({ ...form, feedTypeId: event.target.value, unit: type?.unit || form.unit }));
                }}><option value="">Select feed type</option>{applicableUsageTypes.map(type => <option key={type.id} value={type.id}>{type.name}{type.brand ? ` · ${type.brand}` : ""} (${type.unit})</option>)}</select></label>
                <label>Quantity<NumericInput required min="0.001" step="0.001" value={feedUsageForm.quantity} onChange={event => setFeedUsageForm(form => ({ ...form, quantity: event.target.value }))} inputMode="decimal"/></label>
                <label className="full">Reason (optional)<input value={feedUsageForm.reason} onChange={event => setFeedUsageForm(form => ({ ...form, reason: event.target.value }))} placeholder="e.g. Morning feeding"/></label>
                <button disabled={saving || !feedUsageForm.batchId || !feedUsageForm.feedTypeId}>Record feed usage</button>
              </ValidatedForm>
            </ModalForm>
            {usageBatch && applicableUsageTypes.length === 0 && <p className="muted">No active feed types are configured for this batch. Configure an applicable feed type first.</p>}
          </div>
          <div className="subsection">
            <h3>Recent feed usage</h3>
            <p className="muted">Latest {usageLimit} entries, newest first. Use filters or pagination to review older transactions.</p>
            <div className="inline-form">
              <label className="field"><span>Batch</span><select value={usageFilters.batchId} onChange={event => { setUsageFilters(filters => ({ ...filters, batchId: event.target.value })); setUsageOffset(0); }}><option value="">All batches</option>{batches.map(batch => <option key={batch.id} value={batch.id}>{batch.code}</option>)}</select></label>
              <label className="field"><span>Feed type</span><select value={usageFilters.feedTypeId} onChange={event => { setUsageFilters(filters => ({ ...filters, feedTypeId: event.target.value })); setUsageOffset(0); }}><option value="">All feed types</option>{feedTypes.map(type => <option key={type.id} value={type.id}>{feedProductLabel(type)}</option>)}</select></label>
              <label className="field"><span>From</span><input type="date" value={usageFilters.from} onChange={event => { setUsageFilters(filters => ({ ...filters, from: event.target.value })); setUsageOffset(0); }}/></label>
              <label className="field"><span>To</span><input type="date" value={usageFilters.to} onChange={event => { setUsageFilters(filters => ({ ...filters, to: event.target.value })); setUsageOffset(0); }}/></label>
              <button type="button" className="secondary-button" onClick={() => { setUsageFilters({ batchId: "", feedTypeId: "", from: "", to: "" }); setUsageOffset(0); }}>Clear filters</button>
            </div>
            <DataTable caption="Recent feed usage" loading={usageHistoryLoading} error={usageHistoryError} onRetry={() => setUsageReloadKey(value => value + 1)} enableFilters={false} filtered={Boolean(usageFilters.batchId || usageFilters.feedTypeId || usageFilters.from || usageFilters.to)} emptyMessage={usageFilters.batchId || usageFilters.feedTypeId || usageFilters.from || usageFilters.to ? "No feed usage matches these filters." : "No feed usage recorded yet."} columns={[
              { key: "usageDate", label: "Usage date" },
              { key: "batchCode", label: "Batch" },
              { key: "feedTypeName", label: "Feed product", render: row => row.brand ? `${row.feedTypeName} · ${row.brand}` : row.feedTypeName },
              { key: "quantityMilli", label: "Quantity", render: row => `${feedQuantity(row.quantityMilli)} ${row.unit}` },
              { key: "createdAt", label: "Recorded at", render: row => row.createdAt ? new Date(row.createdAt).toLocaleString() : "—" },
            ]} rows={usageHistory}/>
            <div className="table-pagination">
              <span className="muted">Showing {usageHistoryTotal === 0 ? 0 : usageOffset + 1}–{Math.min(usageOffset + usageHistory.length, usageHistoryTotal)} of {usageHistoryTotal}</span>
              <button type="button" className="secondary-button" disabled={usageOffset === 0 || usageHistoryLoading} onClick={() => setUsageOffset(value => Math.max(0, value - usageLimit))}>Previous</button>
              <button type="button" className="secondary-button" disabled={usageOffset + usageLimit >= usageHistoryTotal || usageHistoryLoading} onClick={() => setUsageOffset(value => value + usageLimit)}>Next</button>
            </div>
          </div>

          <div className="subsection">
            <h3>Feed inventory</h3>
            <DataTable caption="Feed inventory" columns={[
              { key: "feedTypeName", label: "Feed" },
              { key: "brand", label: "Brand", render: item => item.brand || "—" },
              { key: "packagingName", label: "Package", render: item => item.packagingName || "—" },
              { key: "purchasedQuantityMilli", label: "Purchased", render: item => `${feedQuantity(item.purchasedQuantityMilli)} ${item.unit}` },
              { key: "openingQuantityMilli", label: "Opening stock", render: item => `${feedQuantity(item.openingQuantityMilli)} ${item.unit}` },
              { key: "consumedQuantityMilli", label: "Used", render: item => `${feedQuantity(item.consumedQuantityMilli)} ${item.unit}` },
              { key: "soldQuantityMilli", label: "Sold", render: item => `${feedQuantity(item.soldQuantityMilli)} ${item.unit}` },
              { key: "soldCostMinor", label: "Sold FIFO cost", render: item => item.soldCostMinor == null ? "Unknown" : formatMoney(item.soldCostMinor, farm.currency) },
              { key: "remainingQuantityMilli", label: "Remaining", render: item => `${feedQuantity(item.remainingQuantityMilli)} ${item.unit}` },
              { key: "remainingCostMinor", label: "Remaining cost", render: item => item.remainingCostMinor == null ? "Unknown" : formatMoney(item.remainingCostMinor, farm.currency) },
            ]} rows={feedInventory} emptyMessage="No feed inventory yet. Add a feed type and record a purchase or opening balance." />
          </div>
        </section></PageSection>

      <PageSection page="feed-stock" tab="inventory"><section id="inventory" className="card full">
          <div className="section-head">
            <h2>Inventory</h2>
            <p className="muted">Track drugs, vaccines, and farm supplies with explicit stock movements. Feed remains in the dedicated Feed module because its FIFO cost ledger is authoritative.</p>
          </div>

          <InventoryAnalytics items={inventoryItems} movements={inventoryMovements} selectedItemId={inventoryMovementForm.itemId || drawerMovementItemId} dateRange={dateRange} setDateRange={setDateRange} timezone={farm?.timezone} dateFormat={applicationSettings?.dateFormat} />

          <div className="subsection">
            <h3>Inventory items</h3>
            <ModalForm title="Inventory item" description="Create or update a drug, vaccine, or farm-supply item." triggerLabel={editingInventoryItemId ? "Edit inventory item" : "Add inventory item"} openSignal={inventoryItemOpenSignal} loading={saving} error={error} onDiscard={() => { setInventoryItemForm(emptyInventoryItem); cancelInventoryItemEdit(); }}>
<ValidatedForm className="inline-form" onSubmit={saveInventoryItem}>
              <label className="field"><span>Item name</span><input required value={inventoryItemForm.name} onChange={e=>setInventoryItemForm({...inventoryItemForm,name:e.target.value})}/></label>
              <label className="field"><span>Category</span><select value={inventoryItemForm.category} onChange={e=>setInventoryItemForm({...inventoryItemForm,category:e.target.value})}>
                <option value="SUPPLY">Farm supply</option>
                <option value="DRUG">Drug</option>
                <option value="VACCINE">Vaccine</option>
              </select></label>
              <label className="field"><span>Unit e.g. bottle, piece, dose</span><input required value={inventoryItemForm.unit} onChange={e=>setInventoryItemForm({...inventoryItemForm,unit:e.target.value})}/></label>
              <OptionalFields title="Stock alert settings"><label className="field"><span>Reorder level (optional)</span><NumericInput min="0" step="0.001" value={inventoryItemForm.reorderLevel} onChange={e=>setInventoryItemForm({...inventoryItemForm,reorderLevel:e.target.value})} inputMode="decimal" /></label></OptionalFields>
              <button disabled={saving}>{editingInventoryItemId ? "Save item" : "Add item"}</button>{editingInventoryItemId && <button type="button" className="secondary-button" onClick={cancelInventoryItemEdit}>Cancel</button>}
            </ValidatedForm>
</ModalForm>
            <DataTable caption="Inventory items" columns={[
              { key: "name", label: "Item" }, { key: "category", label: "Category" }, { key: "quantityOnHand", label: "Stock" },
              { key: "details", label: "Details", render: item => <button type="button" className="secondary-button" onClick={() => openInventoryDetails(item)}>View</button> },
              { key: "status", label: "Status" },
            ]} rows={inventoryItems} emptyMessage="No non-feed inventory items yet." />
          </div>

          <div className="subsection">
            <h3>Feed stock</h3>
            <p className="muted">Feed is shown here from the dedicated FIFO feed ledger. Do not create a second generic item for feed.</p>
            <DataTable caption="Feed stock summary" columns={[
              { key: "feedTypeName", label: "Feed" },
              { key: "remainingQuantityMilli", label: "Remaining", render: item => `${feedQuantity(item.remainingQuantityMilli)} ${item.unit}` },
              { key: "consumedQuantityMilli", label: "Used", render: item => `${feedQuantity(item.consumedQuantityMilli)} ${item.unit}` },
              { key: "soldQuantityMilli", label: "Sold", render: item => `${feedQuantity(item.soldQuantityMilli)} ${item.unit}` },
              { key: "soldCostMinor", label: "Sold FIFO cost", render: item => item.soldCostMinor == null ? "Unknown" : formatMoney(item.soldCostMinor, farm.currency) },
              { key: "remainingCostMinor", label: "Remaining cost", render: item => item.remainingCostMinor == null ? "Unknown" : formatMoney(item.remainingCostMinor, farm.currency) },
            ]} rows={feedInventory} emptyMessage="No feed stock yet. Record a purchase or an opening balance for an existing feed type." />
          </div>

          <div className="subsection">
            <h3>Record inventory purchase</h3>
            <p className="muted">Purchasing a drug, vaccine or farm supply adds stock and records one linked expense. Feed purchases stay in Feed management.</p>
            <ModalForm title="Inventory purchase" description="Record a purchase and its supplier details." triggerLabel="Record purchase" loading={saving} error={error} onDiscard={() => setPurchaseForm({ itemId: "", purchaseDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), quantity: "", totalCost: "", supplierId: "", batchId: "", notes: "" })}>
              <ValidatedForm className="inline-form" onSubmit={async event => {
                event.preventDefault();
                const item = inventoryItems.find(row => row.id === purchaseForm.itemId && row.status === "ACTIVE");
                if (!item) { setError("Select an active inventory item."); return; }
                setSaving(true); setError("");
                try {
                  await inventoryApi.purchaseItem(item.id, { purchaseDate: purchaseForm.purchaseDate, quantity: Number(purchaseForm.quantity), totalCostMinor: Math.round(Number(purchaseForm.totalCost) * 100), supplierId: purchaseForm.supplierId || null, batchId: purchaseForm.batchId || null, notes: purchaseForm.notes.trim() || null });
                  setInventoryItems(await inventoryApi.listItems());
                  await loadInventoryMovements(item.id);
                  setPurchaseForm(current => ({ ...current, quantity: "", totalCost: "", notes: "" }));
                } catch (err) { setError(err.message || "Could not record inventory purchase."); }
                finally { setSaving(false); }
              }}>
                <label className="field"><span>Inventory item</span><select required value={purchaseForm.itemId} onChange={e => setPurchaseForm({ ...purchaseForm, itemId: e.target.value })}><option value="">Select item</option>{inventoryItems.filter(i => i.status === "ACTIVE").map(i => <option key={i.id} value={i.id}>{i.name} · {i.category}</option>)}</select></label>
                <label className="field"><span>Purchase date</span><input required type="date" value={purchaseForm.purchaseDate} onChange={e => setPurchaseForm({ ...purchaseForm, purchaseDate: e.target.value })}/></label>
                <label className="field"><span>Quantity ({inventoryItems.find(i => i.id === purchaseForm.itemId)?.unit || "unit"})</span><NumericInput required min="0.001" step="0.001" value={purchaseForm.quantity} onChange={e => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })} inputMode="decimal" /></label>
                <label className="field"><span>Total cost (₦)</span><NumericInput required min="0.01" step="0.01" value={purchaseForm.totalCost} onChange={e => setPurchaseForm({ ...purchaseForm, totalCost: e.target.value })} inputMode="decimal" /></label>
                <label className="field"><span>Supplier (optional)</span><select value={purchaseForm.supplierId} onChange={e => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}><option value="">No supplier</option>{suppliers.filter(s => s.status === "ACTIVE").map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                <OptionalFields title="Additional details" description="Optional batch allocation and purchase notes."><label className="field"><span>Batch allocation</span><select value={purchaseForm.batchId} onChange={e => setPurchaseForm({ ...purchaseForm, batchId: e.target.value })}><option value="">Farm-level</option>{batches.filter(b => b.status === "ACTIVE").map(b => <option key={b.id} value={b.id}>{b.code}</option>)}</select></label><label className="field"><span>Notes</span><input value={purchaseForm.notes} onChange={e => setPurchaseForm({ ...purchaseForm, notes: e.target.value })}/></label></OptionalFields>
                <button disabled={saving}>Record purchase</button>
              </ValidatedForm>
            </ModalForm>
          </div>

          <div className="subsection">
            <h3>Record inventory movement</h3>
            <ModalForm title="Inventory movement" description="Record a stock receipt, issue, adjustment, or waste movement." triggerLabel="Record movement" loading={saving} error={error} onDiscard={() => setInventoryMovementForm(emptyInventoryMovement)}>
<ValidatedForm className="inline-form" onSubmit={saveInventoryMovement}>
              <label className="field"><span>Inventory item</span><select required value={inventoryMovementForm.itemId} onChange={e=>{const id=e.target.value;setInventoryMovementForm({...inventoryMovementForm,itemId:id});loadInventoryMovements(id);}}>
                <option value="">Select item</option>
                {inventoryItems.filter(i=>i.status==="ACTIVE").map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
              </select></label>
              <label className="field"><span>Movement date</span><input required type="date" value={inventoryMovementForm.date} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,date:e.target.value})}/></label>
              <label className="field"><span>Movement type</span><select value={inventoryMovementForm.movementType} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,movementType:e.target.value})}>
                <option value="RECEIVE">Receive</option>
                <option value="ISSUE">Issue</option>
                <option value="ADJUST_IN">Adjustment in</option>
                <option value="ADJUST_OUT">Adjustment out</option>
                <option value="WASTE">Waste</option>
              </select></label>
              <label className="field"><span>Quantity</span><NumericInput required min="0.001" step="0.001" value={inventoryMovementForm.quantity} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,quantity:e.target.value})} inputMode="decimal" /></label>
              <label className="field"><span>Reason</span><input required value={inventoryMovementForm.reason} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,reason:e.target.value})}/></label>
              <label className="field"><span>Source e.g. supplier invoice, treatment</span><input required value={inventoryMovementForm.source} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,source:e.target.value})}/></label>
              <OptionalFields title="Batch allocation" description="Leave this closed for farm-level stock movements."><label className="field"><span>Batch association (optional)</span><select value={inventoryMovementForm.batchId} onChange={e=>setInventoryMovementForm({...inventoryMovementForm,batchId:e.target.value})}>
                <option value="">Farm-level</option>
                {batches.filter(b=>b.status==="ACTIVE").map(b=><option key={b.id} value={b.id}>{b.code}</option>)}
              </select></label></OptionalFields>
              <button disabled={saving || !inventoryMovementForm.itemId}>Record movement</button>
            </ValidatedForm>
</ModalForm>
            {inventoryMovementForm.itemId && <DataTable caption="Inventory movement history" columns={[
              { key: "movementDate", label: "Date" }, { key: "movementType", label: "Movement" },
              { key: "quantity", label: "Quantity" }, { key: "reason", label: "Reason" }, { key: "source", label: "Source" },
              { key: "batchId", label: "Batch", render: row => row.batchId ? (batches.find(batch => batch.id === row.batchId)?.code || row.batchId) : "Farm" },
            ]} rows={inventoryMovements} emptyMessage="No stock movements recorded for this item yet." notApplicable={!inventoryMovementForm.itemId} />}
          </div>
        </section></PageSection>
      <PageSection page="feed-stock" tab="purchases"><section id="purchases" className="card full"><div className="section-head"><h2>Feed purchases</h2><p className="muted">Choose a registered supplier or leave it blank if the source is unknown.</p></div>
          <div className="subsection">
            <h3>Purchase feed</h3>
            <ModalForm title="Feed purchase" description="Record a feed purchase. The backend updates the FIFO stock ledger and expense record." triggerLabel="Record purchase" openSignal={feedPurchaseModalSignal} loading={saving} error={error} onDiscard={() => setFeedPurchaseForm(emptyFeedPurchase)}>
<MultiStepForm
              className="form-grid"
              loading={saving}
              submitLabel="Record purchase"
              onSubmit={purchaseFeed}
              steps={[
                {
                  title: "Feed details",
                  description: "Select the registered feed product and the date the purchase was made.",
                  content: <>
                    <label className="field"><span>Feed type</span><select name="feedTypeId" required value={feedPurchaseForm.feedTypeId} onChange={e=>{
                      const type=feedTypes.find(item=>item.id===e.target.value);
                      setFeedPurchaseForm({...feedPurchaseForm,feedTypeId:e.target.value,unit:type?.unit||"bag"});
                    }}>
                      <option value="">Feed type</option>{feedTypes.filter(t=>t.status==="ACTIVE").map(t=><option key={t.id} value={t.id}>{feedProductLabel(t)}</option>)}
                    </select></label>
                    <label className="field"><span>Purchase date</span><input name="purchaseDate" required type="date" value={feedPurchaseForm.purchaseDate} onChange={e=>setFeedPurchaseForm({...feedPurchaseForm,purchaseDate:e.target.value})}/></label>
                  </>,
                },
                {
                  title: "Quantity and pricing",
                  description: "Enter the quantity in the selected feed product's configured unit and the full purchase cost.",
                  content: <>
                    <label className="field"><span>Quantity</span><NumericInput name="quantity" required min="0.001" step="0.001" value={feedPurchaseForm.quantity} onChange={e=>setFeedPurchaseForm({...feedPurchaseForm,quantity:e.target.value})} inputMode="decimal" /></label>
                    <label className="field"><span>Total cost (₦)</span><NumericInput name="totalCostMinor" required value={feedPurchaseForm.totalCostMinor} onChange={e=>setFeedPurchaseForm({...feedPurchaseForm,totalCostMinor:e.target.value})} /></label>
                  </>,
                },
                {
                  title: "Supplier information",
                  description: "Supplier details are optional. You can continue when the source is unknown.",
                  content: <OptionalFields title="Purchase source" description="Choose a registered supplier if one was involved.">
                    <label className="field"><span>Supplier (optional)</span><select value={feedPurchaseForm.supplierId} onChange={e=>setFeedPurchaseForm({...feedPurchaseForm,supplierId:e.target.value})}><option value="">No supplier recorded</option>{suppliers.filter(supplier=>supplier.status!=="ARCHIVED").map(supplier=><option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
                  </OptionalFields>,
                },
                {
                  title: "Review and save",
                  description: "Confirm the purchase details. Saving creates the purchase, FIFO stock lot and its corresponding expense through the existing backend workflow.",
                  content: <dl className="workflow-review">
                    <div><dt>Feed type</dt><dd>{feedProductLabel(feedTypes.find(type => type.id === feedPurchaseForm.feedTypeId) || { name: "Not selected", unit: feedPurchaseForm.unit })}</dd></div>
                    <div><dt>Purchase date</dt><dd>{feedPurchaseForm.purchaseDate || "Not entered"}</dd></div>
                    <div><dt>Quantity</dt><dd>{feedPurchaseForm.quantity || "Not entered"} {feedTypes.find(type => type.id === feedPurchaseForm.feedTypeId)?.unit || feedPurchaseForm.unit}</dd></div>
                    <div><dt>Total cost</dt><dd>{feedPurchaseForm.totalCostMinor ? `₦${feedPurchaseForm.totalCostMinor}` : "Not entered"}</dd></div>
                    <div><dt>Supplier</dt><dd>{suppliers.find(supplier => supplier.id === feedPurchaseForm.supplierId)?.name || "Not recorded"}</dd></div>
                  </dl>,
                },
              ]}
            />
</ModalForm>
          </div>

          <div className="subsection">
            <h3>Purchase history</h3>
            <p className="muted">Recorded feed purchases, newest first. Opening stock is tracked separately and does not appear as a purchase.</p>
            {purchaseHistoryError && <p className="error-message" role="alert">{purchaseHistoryError}</p>}
            {purchaseHistoryLoading
              ? <p className="muted" role="status">Loading purchase history…</p>
              : <DataTable caption="Feed purchase history" columns={[
                { key: "purchaseDate", label: "Purchase date" },
                { key: "feedTypeName", label: "Feed product", render: row => row.brand ? `${row.feedTypeName} · ${row.brand}` : row.feedTypeName },
                { key: "supplierName", label: "Supplier", render: row => row.supplierName || "Not recorded" },
                { key: "quantityMilli", label: "Quantity", render: row => `${feedQuantity(row.quantityMilli)} ${row.unit}` },
                { key: "totalCostMinor", label: "Total cost", render: row => formatMoney(row.totalCostMinor) },
              ]} rows={purchaseHistory} emptyMessage="No feed purchases recorded yet. Record a purchase above to start the history." />}
          </div>

          <div className="subsection">
            <div className="section-head">
              <h3>External feed sales</h3>
              <p className="muted">Sell feed from available stock. Sales reduce FIFO inventory and create revenue, but are never recorded as internal batch consumption or as another feed-purchase expense.</p>
            </div>
            <ValidatedForm className="form-grid" onSubmit={recordFeedSale}>
              <label>Feed product
                <select required value={saleForm.feedTypeId} onChange={event => { saleRequestKeyRef.current = null; setSaleForm(current => ({ ...current, feedTypeId: event.target.value })); }}>
                  <option value="">Select feed product</option>
                  {feedTypes.filter(type => type.status === "ACTIVE").map(type => <option key={type.id} value={type.id}>{feedProductLabel(type)}</option>)}
                </select>
              </label>
              <label>Sale date<input required type="date" value={saleForm.saleDate} onChange={event => { saleRequestKeyRef.current = null; setSaleForm(current => ({ ...current, saleDate: event.target.value })); }}/></label>
              <label>Quantity<NumericInput required min="0.001" step="0.001" value={saleForm.quantity} onChange={event => { saleRequestKeyRef.current = null; setSaleForm(current => ({ ...current, quantity: event.target.value })); }} inputMode="decimal"/></label>
              <label>Unit selling price ({farm.currency || "NGN"})<NumericInput required min="0.01" step="0.01" value={saleForm.unitPrice} onChange={event => { saleRequestKeyRef.current = null; setSaleForm(current => ({ ...current, unitPrice: event.target.value })); }} inputMode="decimal"/></label>
              <label>Buyer / farm name<input required maxLength="120" value={saleForm.customerName} onChange={event => { saleRequestKeyRef.current = null; setSaleForm(current => ({ ...current, customerName: event.target.value })); }}/></label>
              <button disabled={saving || !feedTypes.some(type => type.id === saleForm.feedTypeId && type.status === "ACTIVE")}>Record external sale</button>
            </ValidatedForm>
            {reversingSale && <ValidatedForm className="inline-form" aria-label="Reverse external feed sale" onSubmit={reverseFeedSale}>
              <h4>Reverse sale · {reversingSale.saleDate}</h4>
              <p className="muted">The original sale remains in history. A sale cannot be reversed while later feed usage or sales depend on its FIFO allocation. Those later movements must be corrected first.</p>
              <label className="field"><span>Reason for reversal</span><input required maxLength="500" value={saleReversalReason} onChange={event => setSaleReversalReason(event.target.value)}/></label>
              <button disabled={saving || !saleReversalReason.trim()}>Confirm reversal</button>
              <button type="button" className="secondary-button" disabled={saving} onClick={() => { setReversingSale(null); setSaleReversalReason(""); }}>Keep sale</button>
            </ValidatedForm>}
            <DataTable caption="External feed sales" loading={feedSalesLoading} error={feedSalesError}
              onRetry={() => feedApi.sales().then(setFeedSales).catch(loadError => setFeedSalesError(loadError.message || "Could not load external feed sales."))}
              columns={[
                { key: "saleDate", label: "Date" },
                { key: "feedTypeName", label: "Feed product", render: row => row.brand ? row.feedTypeName + " · " + row.brand : row.feedTypeName },
                { key: "customerName", label: "Buyer" },
                { key: "quantityMilli", label: "Quantity", render: row => feedQuantity(row.quantityMilli) + " " + row.unit },
                { key: "totalAmountMinor", label: "Revenue", render: row => formatMoney(row.totalAmountMinor) },
                { key: "costMinor", label: "FIFO cost", render: row => row.costMinor == null ? "Unknown · known " + formatMoney(row.knownCostMinor) : formatMoney(row.costMinor) },
                { key: "margin", label: "Gross margin", render: row => row.costMinor == null ? "Unknown" : formatMoney(row.totalAmountMinor - row.costMinor) },
                { key: "status", label: "Status", render: row => row.reversed ? "Reversed" : "Posted" },
                { key: "actions", label: "Action", render: row => row.reversed ? "—" : <button type="button" className="secondary-button" disabled={saving} onClick={() => { setReversingSale(row); setSaleReversalReason(""); }}>Reverse</button> },
              ]} rows={feedSales} emptyMessage="No external feed sales recorded yet." />
          </div>

      </section></PageSection>

      <PageSection page="feed-stock" tab="suppliers"><section id="suppliers" className="card full">
        <div className="section-head"><h2>Suppliers</h2><p className="muted">Maintain reusable supplier records for feed purchases. Archiving keeps historical purchase references intact.</p></div>
        <ModalForm title="Supplier" description="Add or update a reusable supplier record." triggerLabel={editingSupplierId ? "Edit supplier" : "Add supplier"} openSignal={supplierOpenSignal} loading={saving} error={error} onDiscard={() => { setSupplierForm(emptySupplier); cancelSupplierEdit(); }}>
<ValidatedForm className="form-grid" onSubmit={saveSupplier} validate={() => {
          const duplicate = suppliers.some(supplier => supplier.id !== editingSupplierId && supplier.name.trim() === supplierForm.name.trim());
          return duplicate ? { supplier_name: "A supplier with this name already exists." } : {};
        }}>
          <label>Supplier name<input required maxLength="120" value={supplierForm.name} onChange={event=>setSupplierForm({...supplierForm,name:event.target.value})}/></label>
          <div className="full supplier-phone-list">
            <span className="field-label">Phone numbers</span>
            {(supplierForm.phoneNumbers || [""]).map((phone, index) => (
              <div className="supplier-phone-row" key={index}>
                <input type="tel" aria-label={`Supplier phone number ${index + 1}`} maxLength="40" value={phone}
                  onChange={event => setSupplierForm(current => ({ ...current, phoneNumbers: (current.phoneNumbers || [""]).map((value, itemIndex) => itemIndex === index ? event.target.value : value) }))}/>
                {index > 0 && <button type="button" className="secondary-button" aria-label={`Remove phone number ${index + 1}`}
                  onClick={() => setSupplierForm(current => ({ ...current, phoneNumbers: (current.phoneNumbers || [""]).filter((_, itemIndex) => itemIndex !== index) }))}>Remove</button>}
              </div>
            ))}
            {(supplierForm.phoneNumbers || [""]).length < 10 && <button type="button" className="secondary-button"
              onClick={() => setSupplierForm(current => ({ ...current, phoneNumbers: [...(current.phoneNumbers || [""]), ""] }))}>+ Add another number</button>}
          </div>
          <label>Email<input type="email" maxLength="160" value={supplierForm.email} onChange={event=>setSupplierForm({...supplierForm,email:event.target.value})}/></label>
          <label>Address<input maxLength="240" value={supplierForm.address} onChange={event=>setSupplierForm({...supplierForm,address:event.target.value})}/></label>
          <label className="full">Notes<input value={supplierForm.notes} onChange={event=>setSupplierForm({...supplierForm,notes:event.target.value})}/></label>
          <button disabled={saving}>{editingSupplierId ? "Save supplier" : "Add supplier"}</button>{editingSupplierId && <button type="button" className="secondary-button" onClick={cancelSupplierEdit}>Cancel</button>}
        </ValidatedForm>
</ModalForm>
        <DataTable caption="Suppliers" columns={[
          { key: "name", label: "Supplier" },
          { key: "linkedBatches", label: "Linked batches", render: supplier => batches.filter(batch => batch.supplierId === supplier.id).length },
          { key: "details", label: "Details", render: supplier => <button type="button" className="secondary-button" onClick={() => openSupplierDetails(supplier)}>View</button> },
          { key: "status", label: "Status", render: supplier => supplier.status || "ACTIVE" },
          { key: "action", label: "Action", render: supplier => supplier.status === "ARCHIVED" ? "Archived" : <ConfirmAction title="Archive supplier?" description={`Archive ${supplier.name}? It will no longer be offered for new purchases, while historical purchase references remain intact.`} triggerLabel="Archive" confirmLabel="Archive supplier" loading={saving} error={error} onConfirm={() => archiveSupplier(supplier.id)} /> },
        ]} rows={suppliers} emptyMessage="No suppliers recorded yet." />
      </section></PageSection>

      <ContextDrawer
        open={Boolean(drawerRecord)}
        onClose={() => {
          drawerMovementRequestRef.current += 1;
          setDrawerRecord(null);
        }}
        title={drawerRecord?.title || "Record details"}
        description={drawerRecord?.description}
        size={drawerRecord?.kind === "supplier" || drawerRecord?.kind === "inventory" ? "large" : "medium"}
        footer={drawerRecord?.kind === "inventory" ? <button type="button" onClick={() => {
          editInventoryItem(drawerRecord.item);
          setDrawerRecord(null);
          setInventoryItemOpenSignal(value => value + 1);
        }}>Edit inventory item</button> : drawerRecord?.kind === "supplier" ? <button type="button" onClick={() => {
          editSupplier(drawerRecord.supplier);
          setDrawerRecord(null);
          setSupplierOpenSignal(value => value + 1);
        }}>Edit supplier</button> : null}
      >
        {drawerRecord && <DrawerDetails fields={drawerRecord.fields} />}
        {drawerRecord?.kind === "inventory" && <section className="subsection" aria-labelledby="inventory-movement-history-title">
          <h3 id="inventory-movement-history-title">Stock movement history</h3>
          {drawerMovementItemId !== drawerRecord.item.id ? <p className="muted">Loading stock movements…</p> : inventoryMovements.length === 0
            ? <p className="muted">No stock movements recorded for this item.</p>
            : <ol className="pomas-drawer-record-list">
              {inventoryMovements.map((movement, index) => {
                const batch = batches.find(item => item.id === movement.batchId);
                return <li key={movement.id || `${movement.movementDate}-${index}`}>
                  <div><strong>{movement.movementDate || "Undated"} · {movement.movementType || "Movement"}</strong><span>{movement.reason || "No reason recorded"} · {movement.source || "Source not recorded"}</span><span>{batch?.code || (movement.batchId ? movement.batchId : "Farm-level")}</span></div>
                  <strong>{movement.quantity ?? "—"} {drawerRecord.item.unit || ""}</strong>
                </li>;
              })}
            </ol>}
        </section>}
        {drawerRecord?.kind === "supplier" && <section className="subsection" aria-labelledby="supplier-batch-history-title">
          <h3 id="supplier-batch-history-title">Linked batch records</h3>
          {drawerRecord.relatedBatches.length === 0 ? <p className="muted">No batch currently references this supplier as its source. Feed purchase history is not exposed in this view.</p> : <ol className="pomas-drawer-record-list">
            {drawerRecord.relatedBatches.map(batch => <li key={batch.id}>
              <div><strong>{batch.code}</strong><span>{batch.type} · {batch.placementDate || "Placement date unavailable"}</span></div>
              <strong>{batch.status || "—"}</strong>
            </li>)}
          </ol>}
        </section>}
      </ContextDrawer>
    </PageTemplate>
  );
}
