import { useCallback, useContext, useEffect, useState } from "react";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ValidatedForm from "../components/ValidatedForm.jsx";
import { FarmManagerContext } from "../components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars
import DataTable from "../components/DataTable.jsx";
// eslint-disable-next-line no-unused-vars
import FormField from "../components/FormField.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "../components/PageSection.jsx";
// eslint-disable-next-line no-unused-vars
import PageTemplate from "../components/PageTemplate.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ToggleSwitch from "../components/ToggleSwitch.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import ThemePreferenceSwitches from "../components/ThemePreferenceSwitches.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import FactoryResetSettings from "../components/FactoryResetSettings.jsx";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import NumericInput from "../components/NumericInput.jsx";


// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
function LanAccessSettings({ userRole }) {
  const [interfaces, setInterfaces] = useState([]);
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState({ enabled: false, url: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!window.poultryDesktop?.getLanAccessInfo) return;
    setLoading(true);
    setError("");
    try {
      const info = await window.poultryDesktop.getLanAccessInfo();
      setInterfaces(info.interfaces || []);
      setStatus(info.status || { enabled: false, url: null });
      if (!selected && info.interfaces?.length) {
        setSelected(JSON.stringify({ interfaceName: info.interfaces[0].interfaceName, address: info.interfaces[0].address }));
      }
    } catch (cause) {
      setError(cause?.message || "LAN access settings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    if (["MANAGER", "ADMINISTRATOR"].includes(userRole)) void refresh();
  }, [refresh, userRole]);

  async function enable() {
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      const result = await window.poultryDesktop.enableLanAccess(JSON.parse(selected));
      if (result?.canceled) return;
      setStatus(result);
    } catch (cause) {
      setError(cause?.message || "LAN access could not be enabled.");
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  async function disable() {
    setLoading(true);
    setError("");
    try {
      const result = await window.poultryDesktop.disableLanAccess();
      if (result?.canceled) return;
      setStatus(result);
    } catch (cause) {
      setError(cause?.message || "LAN access could not be disabled.");
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  if (!["MANAGER", "ADMINISTRATOR"].includes(userRole)) {
    return <PageSection page="settings" tab="network"><section className="card full"><h2>Network access</h2><p className="muted">Only an authenticated Manager or Administrator can change network access from the Pomas desktop host.</p></section></PageSection>;
  }

  if (!window.poultryDesktop?.getLanAccessInfo) {
    return <PageSection page="settings" tab="network"><section className="card full"><h2>Network access</h2><p className="muted">LAN access can only be configured from the Pomas desktop host. This browser session can use Pomas but cannot change host networking.</p></section></PageSection>;
  }

  return (
    <PageSection page="settings" tab="network">
      <section className="card full">
        <div className="section-head"><h2>Network access</h2><p className="muted">Pomas is localhost-only by default. Enable access only on a trusted private network.</p></div>
        <div className="form-grid">
          <p><strong>Status:</strong> {status.enabled ? "Enabled on this private network" : "Localhost only"}</p>
          {status.enabled ? (
            <>
              <p><strong>Network address:</strong> {status.address}</p>
              <p><strong>Browser URL:</strong> <code>{status.url}</code></p>
              <p className="muted">Other devices on this network can open this address and sign in with their own Pomas account.</p>
              <button type="button" className="danger-button" disabled={loading} onClick={disable}>{loading ? "Disabling..." : "Disable LAN access"}</button>
            </>
          ) : (
            <>
              <label>Network interface
                <select value={selected} onChange={event => setSelected(event.target.value)} disabled={loading || interfaces.length === 0}>
                  {interfaces.map(item => {
                    const value = JSON.stringify({ interfaceName: item.interfaceName, address: item.address });
                    return <option key={item.interfaceName + item.address} value={value}>{item.interfaceName} · {item.address}</option>;
                  })}
                </select>
              </label>
              <p className="muted">Only configured private IPv4 addresses are listed. The selected address is checked again immediately before the backend binds to it. Windows may ask you to allow Pomas through the firewall; allow it on Private networks only.</p>
              <button type="button" disabled={loading || !selected} onClick={enable}>{loading ? "Enabling..." : "Enable LAN access"}</button>
              {interfaces.length === 0 && <p className="muted">No usable private IPv4 interface was found. Connect this computer to a private Wi-Fi or Ethernet network first.</p>}
            </>
          )}
          {error && <p className="error-text" role="alert">{error}</p>}
          <button type="button" className="secondary-button" disabled={loading} onClick={refresh}>Refresh network status</button>
        </div>
      </section>
    </PageSection>
  );
}

export default function SettingsPage({ userRole }) {
  const { signOut, themePreference, changeThemePreference, saving, farmForm, setFarmForm, feedTypes, pricingSettings, setPricingSettings, crateSize, setCrateSize, defaultWater, setDefaultWater, waterSizes, setWaterSizes, waterUnitLabel, setWaterUnitLabel, expenseCategories, expenseCategoryForm, setExpenseCategoryForm, account, accountForm, setAccountForm, applicationSettings, setApplicationSettings, backupSettings, setBackupSettings, saveFarm, createExpenseCategory, archiveExpenseCategory, saveAccount, saveApplicationSettings, chooseBackupSettingsDirectory, saveBackupSettings, createBackup, restoreBackup, saveSettings, savePricingSettings } = useContext(FarmManagerContext);

  return (
    <PageTemplate className="grid pomas-page page-settings">
      <PageSection page="settings" tab="farm"><section id="settings" className="card full"><h2>Farm profile</h2><ValidatedForm className="form-grid" onSubmit={saveFarm}>
          <label>Farm name<input required value={farmForm.name} onChange={e=>setFarmForm({...farmForm,name:e.target.value})}/></label>
          <label>Location<input value={farmForm.location} onChange={e=>setFarmForm({...farmForm,location:e.target.value})}/></label>
          <label>Timezone<input required value={farmForm.timezone} onChange={e=>setFarmForm({...farmForm,timezone:e.target.value})}/></label>
          <label>Currency<input required maxLength="3" value={farmForm.currency} onChange={e=>setFarmForm({...farmForm,currency:e.target.value.toUpperCase()})}/></label>
          <button disabled={saving}>Save profile</button>
        </ValidatedForm></section></PageSection>

      <PageSection page="settings" tab="farm-defaults"><section className="card full"><h2>Farm defaults</h2><ValidatedForm className="form-grid" onSubmit={saveSettings}>
          <label>Egg crate size<NumericInput min="1" value={crateSize} onChange={e=>setCrateSize(e.target.value)} /><small>Stored as individual eggs internally.</small></label>
          <label>Default water container<NumericInput min="1" value={defaultWater} onChange={e=>setDefaultWater(e.target.value)} /><small>Must match one configured size.</small></label>
          <label>Water container sizes<input value={waterSizes} onChange={e=>setWaterSizes(e.target.value)}/><small>Comma-separated, e.g. 25, 75.</small></label>
          <label>Water unit label<input required maxLength="20" value={waterUnitLabel} onChange={e=>setWaterUnitLabel(e.target.value)}/><small>Display label only. Existing water figures are not converted. Default: litres.</small></label>
          <button disabled={saving}>Save defaults</button>
        </ValidatedForm></section></PageSection>

      <PageSection page="settings" tab="backup"><section className="card full"><h2>Backup & restore</h2><div className="form-grid"><p className="muted">Backups are created by the backend using SQLite-safe snapshotting. Restore is handled by Electron so the renderer never replaces the database.</p><div className="inline-form"><button type="button" disabled={saving} onClick={createBackup}>Create backup</button><button type="button" disabled={saving || !window.poultryDesktop} onClick={restoreBackup}>Restore backup</button></div><small>Default retention: 30 backup files. A safety copy is created before restore.</small></div></section></PageSection>

      <PageSection page="settings" tab="application"><section className="card full"><div className="section-head"><h2>Configuration</h2><p className="muted">Settings that control farm behavior are stored locally and audited when changed.</p></div>
          <div className="dashboard-columns">
            <div className="subsection"><h3>Feed types</h3><DataTable caption="Feed types" columns={[
          { key: "name", label: "Name" }, { key: "unit", label: "Unit" }, { key: "applicableType", label: "Applies to" }, { key: "status", label: "Status" },
        ]} rows={feedTypes} emptyMessage="No feed types configured." /></div>
            <div className="subsection"><h3>Expense categories</h3><ValidatedForm className="inline-form" onSubmit={createExpenseCategory}><FormField label="New category" required><input required maxLength="80" value={expenseCategoryForm} onChange={e=>setExpenseCategoryForm(e.target.value)}/></FormField><button disabled={saving}>Add</button></ValidatedForm><DataTable caption="Expense categories" columns={[
          { key: "name", label: "Category" }, { key: "status", label: "Status" },
          { key: "action", label: "Action", render: cat => <button type="button" disabled={saving} onClick={() => archiveExpenseCategory(cat.id)}>Archive</button> },
        ]} rows={expenseCategories} emptyMessage="No expense categories configured." /></div>
          </div>
          <div className="dashboard-columns">
            <div className="subsection"><h3>Application settings</h3><ValidatedForm className="form-grid" onSubmit={saveApplicationSettings}><label>Start page<select value={applicationSettings.startPage === "operations" ? "daily-work" : applicationSettings.startPage} onChange={e=>setApplicationSettings({...applicationSettings,startPage:e.target.value})}><option value="dashboard">Dashboard</option><option value="flocks">Flocks</option><option value="daily-work">Daily work</option><option value="feed-stock">Feed & stock</option><option value="health">Health</option><option value="production">Production</option><option value="sales-money">Sales & money</option><option value="reports">Reports</option><option value="settings">Settings</option></select></label><label>Date format<select value={applicationSettings.dateFormat} onChange={e=>setApplicationSettings({...applicationSettings,dateFormat:e.target.value})}><option>YYYY-MM-DD</option><option>DD/MM/YYYY</option><option>DD-MM-YYYY</option></select></label><button disabled={saving}>Save application settings</button></ValidatedForm><div className="settings-appearance"><h4>Appearance</h4><p className="muted">Choose System, Light or Dark. Appearance changes apply immediately and are saved on this computer.</p><ThemePreferenceSwitches value={themePreference} onChange={changeThemePreference} className="settings-theme-switches"/></div></div>
            <div className="subsection"><h3>Backup settings</h3><ValidatedForm className="form-grid" onSubmit={saveBackupSettings}><p className="muted">Changes take effect when you save these settings.</p><ToggleSwitch label="Enable automatic backups" checked={backupSettings.enabled} disabled={saving} onChange={enabled=>setBackupSettings({...backupSettings,enabled})}/><label>Backup directory<input value={backupSettings.directory} onChange={e=>setBackupSettings({...backupSettings,directory:e.target.value})}/><button type="button" onClick={chooseBackupSettingsDirectory}>Choose folder</button></label><label>Interval (hours)<NumericInput min="1" value={Math.max(1,Math.round(backupSettings.intervalMs/3600000))} onChange={e=>setBackupSettings({...backupSettings,intervalMs:Math.max(1,Number(e.target.value))*3600000})} /></label><button disabled={saving}>Save backup settings</button></ValidatedForm></div>
          </div>
          <div className="subsection"><h3>User / account</h3>{account ? <ValidatedForm className="form-grid" onSubmit={saveAccount}><label>Username<input required minLength="3" maxLength="32" pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,31}" value={accountForm.username} onChange={e=>setAccountForm({...accountForm,username:e.target.value})}/><small>3–32 characters: letters, numbers, dots, underscores, or hyphens.</small></label><label>Full name<input required value={accountForm.fullName} onChange={e=>setAccountForm({...accountForm,fullName:e.target.value})}/></label><label>Email (optional)<input type="email" value={accountForm.email} onChange={e=>setAccountForm({...accountForm,email:e.target.value})}/></label><label>Current password<input type="password" value={accountForm.currentPassword} onChange={e=>setAccountForm({...accountForm,currentPassword:e.target.value})}/></label><label>New password<input type="password" minLength="10" value={accountForm.newPassword} onChange={e=>setAccountForm({...accountForm,newPassword:e.target.value})}/><small>Leave password fields blank to change only profile information.</small></label><button disabled={saving}>Save account</button></ValidatedForm> : <p className="muted">Account unavailable.</p>}</div>
          <div className="subsection account-session-actions"><h3>Session</h3><p className="muted">Sign out of the current Pomas account on this computer.</p><button type="button" className="danger-button" disabled={saving} onClick={signOut}>{saving ? "Signing out..." : "Sign out"}</button></div>
        <FactoryResetSettings userRole={userRole} />\n        </section></PageSection>

      <PageSection page="settings" tab="pricing"><section className="card full"><h2>Pricing & margins</h2><ValidatedForm className="form-grid" onSubmit={savePricingSettings}>
          <label>Target margin %<NumericInput min="0" max="99.999999" step="0.01" value={pricingSettings.targetMarginPercent ?? ""} onChange={e=>setPricingSettings({...pricingSettings,targetMarginPercent:e.target.value})} inputMode="decimal" /><small>Leave empty for no target. A sale never silently lowers it.</small></label>
          <label>Working/latest margin %<input readOnly value={pricingSettings.workingMarginPercent ?? ""}/><small>Updated from actual sale results.</small></label>
          <button disabled={saving}>Save pricing target</button>
        </ValidatedForm></section></PageSection>
      <LanAccessSettings userRole={userRole} />
    </PageTemplate>
  );
}
