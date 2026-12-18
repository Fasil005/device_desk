import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { api, Claim, Device, Profile } from './api'

type Screen = 'home' | 'devices' | 'admin'
type ModalItem = { device: Device; quantity: number }

function screenFromPath(): Screen {
  if (window.location.pathname === '/devices') return 'devices'
  if (window.location.pathname === '/admin') return 'admin'
  return 'home'
}

function App() {
  const [user, setUser] = useState<Profile | null>(null)
  const [screen, setScreen] = useState<Screen>(screenFromPath)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [devices, setDevices] = useState<Device[]>([])
  const [claims, setClaims] = useState<Claim[]>([])
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const showError = (reason: unknown) => setError(reason instanceof Error ? reason.message : 'Something went wrong.')
  const refreshDevices = useCallback(async () => setDevices(await api<Device[]>('/devices')), [])
  const refreshClaims = useCallback(async () => setClaims(await api<Claim[]>('/claims/me')), [])
  const navigate = (next: Screen) => {
    const path = next === 'home' ? '/' : `/${next}`
    if (window.location.pathname !== path) window.history.pushState({}, '', path)
    setScreen(next)
  }

  useEffect(() => {
    const onPopState = () => setScreen(screenFromPath())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    api<Profile>('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!user) return
    Promise.all([refreshDevices(), refreshClaims()]).catch(showError)
  }, [user, refreshDevices, refreshClaims])

  useEffect(() => {
    if (user && user.role !== 'admin' && screen === 'admin') navigate('home')
  }, [user, screen])

  const selectedItems = useMemo(
    () => devices.flatMap((device) => (quantities[device.id] ? [{ device, quantity: quantities[device.id] }] : [])),
    [devices, quantities],
  )

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try {
      const payload = Object.fromEntries(form.entries())
      const signedIn = await api<Profile>('/auth/login', { method: 'POST', body: JSON.stringify(payload) })
      setUser(signedIn); setNotice('Welcome back.')
    } catch (reason) { showError(reason) } finally { setBusy(false) }
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }) } catch (reason) { showError(reason); return }
    setUser(null); navigate('home'); setDevices([]); setClaims([]); setQuantities({})
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      const updated = await api<Profile>('/profile/me', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(form.entries())) })
      setUser(updated); setEditing(false); setNotice('Profile updated.')
    } catch (reason) { showError(reason) } finally { setBusy(false) }
  }

  function maxClaimable(device: Device) {
    const inventory = device.available_quantity
    const userLimit = device.max_per_user === 0 ? inventory : Math.max(0, device.max_per_user - device.my_claimed_quantity)
    return Math.min(inventory, userLimit)
  }

  async function confirmClaim() {
    if (!selectedItems.length) return
    setBusy(true); setError('')
    try {
      await api<Claim[]>('/claims', {
        method: 'POST',
        body: JSON.stringify({ items: selectedItems.map(({ device, quantity }) => ({ device_id: device.id, quantity })) }),
      })
      setConfirming(false); setQuantities({}); setNotice('Your device claim is confirmed.')
      await Promise.all([refreshDevices(), refreshClaims()])
    } catch (reason) { showError(reason); await refreshDevices().catch(showError) } finally { setBusy(false) }
  }

  if (loading) return <main className="center-page"><div className="loader" />Loading your workspace…</main>

  if (!user) return <AuthScreen onSubmit={submitAuth} busy={busy} error={error} />

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate('home')} aria-label="Device Desk home"><span className="brand-mark">D</span><span>device<span className="brand-light">desk</span></span></button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={screen === 'home' ? 'nav-link active' : 'nav-link'} onClick={() => navigate('home')}>Overview</button>
          <button className={screen === 'devices' ? 'nav-link active' : 'nav-link'} onClick={() => navigate('devices')}>Devices <span className="nav-count">{devices.length}</span></button>
          {user.role === 'admin' && <button className={screen === 'admin' ? 'nav-link active' : 'nav-link'} onClick={() => navigate('admin')}>Admin</button>}
        </nav>
        <div className="account-menu"><div className="avatar">{user.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><span className="account-name">{user.full_name}</span><button className="logout-button" onClick={logout}>Log out</button></div>
      </header>
      <main className="page-container">
        {(notice || error) && <div className={error ? 'toast error-toast' : 'toast'} role="status">{error || notice}<button onClick={() => { setError(''); setNotice('') }} aria-label="Dismiss">×</button></div>}
        {screen === 'home' && <HomeScreen user={user} editing={editing} setEditing={setEditing} onSubmit={updateProfile} busy={busy} claims={claims} onDevices={() => navigate('devices')} />}
        {screen === 'devices' && <DevicesScreen devices={devices} quantities={quantities} setQuantities={setQuantities} maxClaimable={maxClaimable} selectedCount={selectedItems.length} selectedQuantity={selectedItems.reduce((sum, item) => sum + item.quantity, 0)} onClaim={() => setConfirming(true)} canClaim={user.role !== 'admin'} />}
        {screen === 'admin' && user.role === 'admin' && <AdminScreen onCreated={async (message) => { setNotice(message); await refreshDevices() }} onError={showError} />}
      </main>
      {confirming && <ClaimModal items={selectedItems} busy={busy} onCancel={() => setConfirming(false)} onConfirm={confirmClaim} />}
    </div>
  )
}

function AuthScreen({ onSubmit, busy, error }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; busy: boolean; error: string }) {
  return <main className="auth-layout"><div className="auth-aside"><div className="brand auth-brand"><span className="brand-mark">D</span><span>device<span className="brand-light">desk</span></span></div><div><p className="eyebrow">EQUIPMENT, MADE SIMPLE</p><h1>Your work tools,<br />all in one place.</h1><p className="aside-copy">Find available equipment, make a claim, and keep your employee profile up to date.</p></div><div className="aside-foot">A better way to manage workplace devices.</div></div><section className="auth-card"><p className="eyebrow">ORGANIZATION PORTAL</p><h2>Welcome back</h2><p className="muted">Sign in with your admin or employee username and password.</p>{error && <div className="inline-error">{error}</div>}<form onSubmit={onSubmit} className="form-stack"><label>Username<input name="username" required maxLength={80} autoComplete="username" placeholder="Enter your username" /></label><label>Password<input name="password" type="password" required maxLength={128} autoComplete="current-password" placeholder="Enter your password" /></label><button className="button primary full-width" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'} <span aria-hidden>→</span></button></form><p className="auth-switch">Need an account? Contact your administrator.</p></section></main>
}

function HomeScreen({ user, editing, setEditing, onSubmit, busy, claims, onDevices }: { user: Profile; editing: boolean; setEditing: (state: boolean) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; busy: boolean; claims: Claim[]; onDevices: () => void }) {
  const totalClaims = claims.reduce((sum, claim) => sum + claim.quantity, 0)
  return <><div className="page-heading"><div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you, {user.full_name.split(' ')[0]}.</h1><p className="muted">Manage your profile and the equipment assigned to you.</p></div><span className="date-chip">EMPLOYEE PORTAL</span></div><div className="stats-grid"><div className="stat-card"><span className="stat-icon blue-icon">⌘</span><div><p className="stat-label">Devices claimed</p><strong>{totalClaims}</strong></div></div><div className="stat-card"><span className="stat-icon green-icon">✓</span><div><p className="stat-label">Claim records</p><strong>{claims.length}</strong></div></div><button className="stat-card action-stat" onClick={onDevices}><span className="stat-icon purple-icon">＋</span><div><p className="stat-label">Need equipment?</p><strong>Browse devices <span>→</span></strong></div></button></div><div className="content-grid"><section className="panel profile-panel"><div className="panel-heading"><div><p className="eyebrow">ACCOUNT DETAILS</p><h2>Your profile</h2></div>{!editing && <button className="button secondary" onClick={() => setEditing(true)}>Edit profile <span>↗</span></button>}</div>{editing ? <form className="profile-form" onSubmit={onSubmit}><label>Full name<input name="full_name" required maxLength={120} defaultValue={user.full_name} /></label><label>Work email<input value={user.email} disabled readOnly /></label><label>Department<input name="department" maxLength={120} defaultValue={user.department} /></label><div className="form-actions"><button type="button" className="button secondary" onClick={() => setEditing(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Updating…' : 'Update profile'}</button></div></form> : <div className="profile-details"><div className="profile-person"><div className="profile-avatar">{user.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><div><strong>{user.full_name}</strong><p>{user.email}</p></div></div><div className="detail-row"><span>Department</span><strong>{user.department || 'Not set'}</strong></div><div className="detail-row"><span>Account type</span><strong className="role-pill">{user.role === 'admin' ? 'Administrator' : 'Employee'}</strong></div></div>}</section><section className="panel recent-panel"><div className="panel-heading"><div><p className="eyebrow">YOUR EQUIPMENT</p><h2>Recent claims</h2></div><button className="text-button" onClick={onDevices}>Browse all →</button></div>{claims.length ? <div className="recent-list">{claims.slice(0, 4).map((claim) => <div className="recent-item" key={claim.id}><span className="device-symbol">▣</span><div className="recent-copy"><strong>{claim.device_name}</strong><span>Claimed {new Date(claim.created_at).toLocaleDateString()}</span></div><span className="quantity-pill">× {claim.quantity}</span></div>)}</div> : <div className="empty-state compact"><span className="empty-icon">▧</span><strong>No devices claimed yet</strong><p>Browse available equipment and make your first claim.</p><button className="text-button" onClick={onDevices}>Explore devices →</button></div>}</section></div></>
}

function DevicesScreen({ devices, quantities, setQuantities, maxClaimable, selectedCount, selectedQuantity, onClaim, canClaim }: { devices: Device[]; quantities: Record<number, number>; setQuantities: (values: Record<number, number>) => void; maxClaimable: (device: Device) => number; selectedCount: number; selectedQuantity: number; onClaim: () => void; canClaim: boolean }) {
  const [view, setView] = useState<'list' | 'grid'>('list')
  const categories = Array.from(new Set(devices.map((device) => device.category)))
  return <><div className="page-heading"><div><p className="eyebrow">ORGANIZATION INVENTORY</p><h1>{canClaim ? 'Available devices' : 'Device inventory'}</h1><p className="muted">{canClaim ? 'Choose the equipment you need. Every claim is confirmed before it is submitted.' : 'View organization equipment and current availability.'}</p></div><span className="date-chip">{devices.length} DEVICE TYPES</span></div><div className="inventory-summary"><div><span className="summary-dot available-dot" />Available <strong>{devices.reduce((sum, device) => sum + device.available_quantity, 0)}</strong></div><div><span className="summary-dot claimed-dot" />Claimed <strong>{devices.reduce((sum, device) => sum + device.claimed_quantity, 0)}</strong></div><div><span className="summary-dot total-dot" />Total inventory <strong>{devices.reduce((sum, device) => sum + device.total_quantity, 0)}</strong></div></div><div className="inventory-toolbar"><span>Browse by category</span><ViewToggle view={view} setView={setView} /></div>{devices.length ? categories.map((category) => <section className="device-section" key={category}><div className="section-label"><h2>{category}</h2><span>{devices.filter((device) => device.category === category).length} types</span></div>{view === 'list' ? <DeviceTable devices={devices.filter((device) => device.category === category)} canClaim={canClaim} quantities={quantities} setQuantities={setQuantities} maxClaimable={maxClaimable} /> : <div className="device-grid">{devices.filter((device) => device.category === category).map((device) => <DeviceCard key={device.id} device={device} maxClaimable={maxClaimable(device)} quantity={quantities[device.id] ?? 0} setQuantity={(quantity) => setQuantities({ ...quantities, [device.id]: quantity })} canClaim={canClaim} />)}</div>}</section>) : <div className="panel empty-state"><span className="empty-icon">▧</span><strong>No inventory has been added</strong><p>Check back later or contact your administrator.</p></div>}{canClaim && <div className="claim-bar"><div><strong>{selectedQuantity} {selectedQuantity === 1 ? 'item' : 'items'} selected</strong><span>{selectedCount} device {selectedCount === 1 ? 'type' : 'types'}</span></div><button className="button primary" disabled={!selectedCount} onClick={onClaim}>Review claim <span>→</span></button></div>}</>
}

function DeviceCard({ device, maxClaimable, quantity, setQuantity, canClaim = true }: { device: Device; maxClaimable: number; quantity: number; setQuantity: (value: number) => void; canClaim?: boolean }) {
  const soldOut = device.available_quantity === 0 || (canClaim && maxClaimable === 0)
  return <article className={soldOut ? 'device-card sold-out' : 'device-card'}><div className="device-card-top"><span className={`device-art ${device.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{iconFor(device.category)}</span><span className={device.available_quantity === 0 ? 'availability unavailable' : device.available_quantity < 3 ? 'availability low-stock' : 'availability'}><i />{device.available_quantity === 0 ? 'Unavailable' : `${device.available_quantity} available`}</span></div><div className="device-info"><span className="device-category">{device.category}</span><h3>{device.name}</h3><p>{device.description || 'Organization equipment available to claim.'}</p></div><div className="stock-line"><div className="stock-track"><span style={{ width: `${device.total_quantity ? (device.claimed_quantity / device.total_quantity) * 100 : 0}%` }} /></div><span>{device.claimed_quantity}/{device.total_quantity} claimed</span></div>{canClaim && <div className="device-action">{!soldOut ? <><span className="limit-copy">{device.max_per_user ? `${maxClaimable} max for you` : 'Multiple allowed'}</span><div className="quantity-control"><button aria-label={`Remove one ${device.name}`} disabled={quantity <= 0} onClick={() => setQuantity(Math.max(0, quantity - 1))}>−</button><span>{quantity}</span><button aria-label={`Add one ${device.name}`} disabled={quantity >= maxClaimable} onClick={() => setQuantity(quantity + 1)}>+</button></div></> : <span className="limit-copy">{device.available_quantity === 0 ? 'All items are claimed' : 'Claim limit reached'}</span>}</div>}</article>
}

function ViewToggle({ view, setView }: { view: 'list' | 'grid'; setView: (view: 'list' | 'grid') => void }) {
  return <div className="view-toggle" role="group" aria-label="Inventory view"><button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')} aria-pressed={view === 'list'}>☷ List</button><button className={view === 'grid' ? 'selected' : ''} onClick={() => setView('grid')} aria-pressed={view === 'grid'}>▦ Grid</button></div>
}

function DeviceTable({ devices, canClaim, quantities, setQuantities, maxClaimable }: { devices: Device[]; canClaim: boolean; quantities: Record<number, number>; setQuantities: (values: Record<number, number>) => void; maxClaimable: (device: Device) => number }) {
  return <div className="device-table-wrap"><table className="device-table"><thead><tr><th>Device</th><th>Stock</th><th>Claimed</th>{canClaim && <th>Claim quantity</th>}</tr></thead><tbody>{devices.map((device) => { const max = maxClaimable(device); const quantity = quantities[device.id] ?? 0; return <tr key={device.id}><td><strong>{device.name}</strong><span>{device.description || device.category}</span></td><td><span className={device.available_quantity ? 'stock-available' : 'stock-unavailable'}>{device.available_quantity} available</span><small>{device.total_quantity} total</small></td><td>{device.claimed_quantity}</td>{canClaim && <td>{max > 0 ? <div className="quantity-control"><button aria-label={`Remove one ${device.name}`} disabled={quantity <= 0} onClick={() => setQuantities({ ...quantities, [device.id]: Math.max(0, quantity - 1) })}>−</button><span>{quantity}</span><button aria-label={`Add one ${device.name}`} disabled={quantity >= max} onClick={() => setQuantities({ ...quantities, [device.id]: quantity + 1 })}>+</button></div> : <span className="limit-copy">{device.available_quantity ? 'Claim limit reached' : 'All claimed'}</span>}</td>}</tr>})}</tbody></table></div>
}

function ClaimModal({ items, busy, onCancel, onConfirm }: { items: ModalItem[]; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const total = items.reduce((sum, item) => sum + item.quantity, 0)
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel() }}><section className="claim-modal" role="dialog" aria-modal="true" aria-labelledby="claim-title"><div className="modal-icon">✓</div><p className="eyebrow">FINAL REVIEW</p><h2 id="claim-title"><strong>You’re claiming these items</strong></h2><p className="muted">Please review your selection before confirming.</p><ul className="modal-items">{items.map(({ device, quantity }) => <li key={device.id}><span className="modal-item-icon">▣</span><span className="modal-item-name">{device.name}<small>{device.category}</small></span><strong>× {quantity}</strong></li>)}</ul><div className="modal-total"><span>Total items</span><strong>{total}</strong></div><div className="modal-actions"><button className="button secondary" onClick={onCancel} disabled={busy}>Cancel</button><button className="button primary" onClick={onConfirm} disabled={busy}>{busy ? 'Submitting…' : 'Confirm claim'}</button></div></section></div>
}

function AdminScreen({ onCreated, onError }: { onCreated: (message: string) => void | Promise<void>; onError: (reason: unknown) => void }) {
  const [tab, setTab] = useState<'devices' | 'employees'>('devices')
  const [busy, setBusy] = useState(false)
  const [inventory, setInventory] = useState<Device[]>([])
  const [inventoryView, setInventoryView] = useState<'list' | 'grid'>('list')
  const [loadingInventory, setLoadingInventory] = useState(false)
  const [employees, setEmployees] = useState<Profile[]>([])
  const [loadingEmployees, setLoadingEmployees] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const refreshEmployees = useCallback(async () => {
    setLoadingEmployees(true)
    try {
      const accounts = await api<Profile[]>('/admin/users')
      setEmployees(accounts.filter((account) => account.role === 'employee'))
    } catch (reason) {
      onError(reason)
    } finally {
      setLoadingEmployees(false)
    }
  }, [onError])

  const refreshInventory = useCallback(async () => {
    setLoadingInventory(true)
    try {
      setInventory(await api<Device[]>('/devices'))
    } catch (reason) {
      onError(reason)
    } finally {
      setLoadingInventory(false)
    }
  }, [onError])

  useEffect(() => {
    if (tab === 'employees') void refreshEmployees()
    if (tab === 'devices') void refreshInventory()
  }, [tab, refreshEmployees, refreshInventory])

  async function submit(event: FormEvent<HTMLFormElement>, kind: 'devices' | 'employees') {
    event.preventDefault()
    setBusy(true)
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form).entries())
    const payload = kind === 'devices'
      ? { ...fields, total_quantity: Number(fields.total_quantity), max_per_user: Number(fields.max_per_user) }
      : fields
    try {
      await api(kind === 'devices' ? '/admin/devices' : '/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      form.reset()
      if (kind === 'employees') await refreshEmployees()
      if (kind === 'devices') await refreshInventory()
      await onCreated(kind === 'devices' ? 'Device inventory added.' : 'Employee account created.')
    } catch (reason) {
      onError(reason)
    } finally {
      setBusy(false)
    }
  }

  const matchingEmployees = employees.filter((employee) =>
    `${employee.full_name} ${employee.username} ${employee.email} ${employee.department}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const pageCount = Math.max(1, Math.ceil(matchingEmployees.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleEmployees = matchingEmployees.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return <>
    <div className="page-heading">
      <div>
        <p className="eyebrow">WORKSPACE SETTINGS</p>
        <h1>Admin console</h1>
        <p className="muted">Manage employee access and organization equipment.</p>
      </div>
      <span className="date-chip admin-chip">ADMINISTRATOR</span>
    </div>
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <p className="eyebrow">MANAGEMENT</p>
        <button className={tab === 'devices' ? 'admin-tab selected' : 'admin-tab'} onClick={() => setTab('devices')}>
          <span>▣</span> Device inventory
        </button>
        <button className={tab === 'employees' ? 'admin-tab selected' : 'admin-tab'} onClick={() => setTab('employees')}>
          <span>♙</span> Employees
        </button>
      </aside>
      <section className="panel admin-form-panel">
        <p className="eyebrow">{tab === 'devices' ? 'INVENTORY' : 'PEOPLE'}</p>
        <h2>{tab === 'devices' ? 'Add a device type' : 'Add an employee'}</h2>
        <p className="muted">
          {tab === 'devices'
            ? 'Set the quantity available and the per-employee claim rule.'
            : 'Create an employee login. Share their temporary password securely.'}
        </p>
        <form className="form-stack admin-form" onSubmit={(event) => submit(event, tab)}>
          {tab === 'devices' ? <>
            <label>Device name<input name="name" required maxLength={120} placeholder="Wireless mouse" /></label>
            <div className="two-fields">
              <label>Category<input name="category" required maxLength={80} placeholder="Accessories" /></label>
              <label>Total quantity<input name="total_quantity" type="number" required min={1} max={100000} placeholder="10" /></label>
            </div>
            <label>Description <span className="optional">Optional</span><textarea name="description" maxLength={500} rows={3} placeholder="Details employees should know" /></label>
            <label>Maximum per employee<input name="max_per_user" type="number" required min={0} defaultValue={1} /><span className="field-help">Set to 1 for one per person. Set to 0 to allow multiple without a personal limit.</span></label>
          </> : <>
            <label>Username<input name="username" required minLength={3} maxLength={80} placeholder="jordan.lee" /></label>
            <label>Full name<input name="full_name" required maxLength={120} placeholder="Jordan Lee" /></label>
            <label>Work email<input name="email" type="email" required placeholder="jordan@company.com" /></label>
            <label>Department<input name="department" maxLength={120} placeholder="Engineering" /></label>
            <label>Temporary password<input name="password" type="password" required minLength={4} maxLength={8} autoComplete="new-password" placeholder="4 to 8 characters" /></label>
          </>}
          <button className="button primary" disabled={busy}>
            {busy ? 'Saving…' : tab === 'devices' ? 'Add to inventory' : 'Create employee'} <span>→</span>
          </button>
        </form>
      </section>
    </div>
    {tab === 'devices' && <section className="panel employee-list-panel admin-inventory-panel">
      <div className="employee-list-heading">
        <div><p className="eyebrow">CURRENT STOCK</p><h2>Device inventory</h2></div>
        <div className="inventory-heading-actions"><span className="employee-count">{inventory.length} device types</span><ViewToggle view={inventoryView} setView={setInventoryView} /></div>
      </div>
      {loadingInventory && <p className="muted inventory-loading">Loading inventory…</p>}
      {!loadingInventory && inventoryView === 'list' && <DeviceTable devices={inventory} canClaim={false} quantities={{}} setQuantities={() => undefined} maxClaimable={() => 0} />}
      {!loadingInventory && inventoryView === 'grid' && <div className="device-grid admin-device-grid">{inventory.map((device) => <DeviceCard key={device.id} device={device} maxClaimable={0} quantity={0} setQuantity={() => undefined} canClaim={false} />)}</div>}
      {!loadingInventory && inventory.length === 0 && <div className="empty-state compact"><strong>No inventory has been added</strong><p>Add a device type using the form above.</p></div>}
    </section>}
    {tab === 'employees' && <section className="panel employee-list-panel">
      <div className="employee-list-heading">
        <div><p className="eyebrow">DIRECTORY</p><h2>Employees</h2></div>
        <span className="employee-count">{matchingEmployees.length} employees</span>
      </div>
      <div className="employee-toolbar">
        <input
          aria-label="Search employees"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1) }}
          placeholder="Search by name, username, email, or department"
        />
        {loadingEmployees && <span>Loading employees…</span>}
      </div>
      <div className="employee-table-wrap">
        <table className="employee-table">
          <thead><tr><th>Employee</th><th>Username</th><th>Department</th><th>Work email</th></tr></thead>
          <tbody>
            {visibleEmployees.map((employee) => <tr key={employee.id}>
              <td><strong>{employee.full_name}</strong></td>
              <td><code>{employee.username}</code></td>
              <td>{employee.department || '—'}</td>
              <td>{employee.email}</td>
            </tr>)}
            {!loadingEmployees && visibleEmployees.length === 0 && <tr><td colSpan={4} className="employee-empty">No employees match that search.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="employee-pagination">
        <span>{matchingEmployees.length ? `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, matchingEmployees.length)} of ${matchingEmployees.length}` : 'No results'}</span>
        <div>
          <button className="button secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage} of {pageCount}</span>
          <button className="button secondary" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
        </div>
      </div>
    </section>}
  </>
}

function iconFor(category: string) {
  const value = category.toLowerCase()
  if (value.includes('laptop') || value.includes('computer')) return '▰'
  if (value.includes('mouse')) return '◉'
  if (value.includes('keyboard')) return '⌨'
  if (value.includes('monitor') || value.includes('display')) return '▣'
  if (value.includes('head')) return '◖'
  return '▧'
}

export default App
