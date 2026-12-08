'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { apiFetch } from '@/lib/api';

export default function AdminConsolePage() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [tab, setTab] = useState('payments');
  const [busy, setBusy] = useState(true);
  const [savingId, setSavingId] = useState('');

  const [plans, setPlans] = useState([]);
  const [featureMeta, setFeatureMeta] = useState([]);
  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [reports, setReports] = useState([]);
  const [forms, setForms] = useState([]);
  const [expandedUsers, setExpandedUsers] = useState({});
  const [payConfig, setPayConfig] = useState({
    upiId: '',
    payeeName: '',
    notePrefix: '',
    instructions: '',
  });
  const [appConfig, setAppConfig] = useState({ autoApproveNewUsers: true });
  const [userSearch, setUserSearch] = useState('');
  const [formSearch, setFormSearch] = useState('');

  const loadAll = useCallback(async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/overview');
      setPlans(res.plans || []);
      setFeatureMeta(res.featureMeta || []);
      setUsers(res.users || []);
      setPayments(res.payments || []);
      setReports(res.reports || []);
      setForms(res.forms || []);
      if (res.paymentConfig) setPayConfig(res.paymentConfig);
      if (res.appConfig) setAppConfig(res.appConfig);
    } catch (e) {
      toast(e.message || 'Could not load admin console.', 'error');
    } finally {
      setBusy(false);
    }
  }, [toast]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (profile && !profile.isAdmin) {
      router.replace('/dashboard');
      return;
    }
    if (profile?.isAdmin) loadAll();
  }, [loading, user, profile, router, loadAll]);

  async function reviewPayment(requestId, action) {
    const adminNote =
      action === 'reject' ? window.prompt('Reason for rejecting (optional):') || '' : '';
    setSavingId(requestId);
    try {
      await apiFetch('/api/admin/payments', {
        method: 'POST',
        body: { requestId, action, adminNote },
      });
      toast(`Payment ${action === 'approve' ? 'approved & plan activated' : 'rejected'}!`, 'success');
      await loadAll();
      await refreshProfile();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function handleAbuseReport(reportId, action) {
    if (action === 'delete_form' && !window.confirm('Delete this reported form and all its responses permanently?')) {
      return;
    }
    setSavingId(`rep_${reportId}`);
    try {
      await apiFetch('/api/admin/reports', {
        method: 'POST',
        body: { reportId, action },
      });
      toast('Report updated!', 'success');
      await loadAll();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  function updatePlanField(planIdx, patch) {
    setPlans((prev) =>
      prev.map((p, idx) => (idx === planIdx ? { ...p, ...patch } : p))
    );
  }

  function updatePlanFeature(planIdx, key, val) {
    setPlans((prev) =>
      prev.map((p, idx) =>
        idx === planIdx ? { ...p, features: { ...(p.features || {}), [key]: val } } : p
      )
    );
  }

  async function savePlan(plan) {
    setSavingId(`plan_${plan.id}`);
    try {
      await apiFetch('/api/admin/plans', {
        method: 'PUT',
        body: plan,
      });
      toast(`${plan.name} plan saved!`, 'success');
      await refreshProfile();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function handleAbuseReport(reportId, action) {
    if (action === 'delete_form' && !window.confirm('Delete this reported form and all its responses permanently?')) {
      return;
    }
    setSavingId(`rep_${reportId}`);
    try {
      await apiFetch('/api/admin/reports', {
        method: 'POST',
        body: { reportId, action },
      });
      toast('Report updated!', 'success');
      await loadAll();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function updateUser(uid, patch) {
    setSavingId(`user_${uid}`);
    try {
      await apiFetch('/api/admin/users', {
        method: 'PATCH',
        body: { uid, ...patch },
      });
      toast('User updated!', 'success');
      await loadAll();
      await refreshProfile();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function savePayConfig(e) {
    e.preventDefault();
    setSavingId('pay_cfg');
    try {
      await apiFetch('/api/admin/config', {
        method: 'PUT',
        body: { ...payConfig, autoApproveNewUsers: appConfig.autoApproveNewUsers !== false },
      });
      toast('Settings saved!', 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function toggleAutoApprove(nextVal) {
    setSavingId('auto_approve');
    try {
      await apiFetch('/api/admin/config', {
        method: 'PUT',
        body: { autoApproveNewUsers: nextVal },
      });
      setAppConfig((prev) => ({ ...prev, autoApproveNewUsers: nextVal }));
      toast(
        nextVal
          ? 'Auto-approve ON: New users join on Free plan and access dashboard immediately.'
          : 'Auto-approve OFF: New users wait for Admin approval.',
        'success'
      );
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  async function handleAdminForm(formId, action) {
    if (action === 'delete' && !window.confirm('Delete this form and all its stored responses permanently?')) {
      return;
    }
    setSavingId(`frm_${formId}`);
    try {
      await apiFetch('/api/admin/forms', {
        method: 'POST',
        body: { formId, action },
      });
      toast(action === 'delete' ? 'Form deleted.' : action === 'close' ? 'Form closed.' : 'Form reopened.', 'success');
      await loadAll();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingId('');
    }
  }

  function toggleUserForms(uid) {
    setExpandedUsers((prev) => ({ ...prev, [uid]: !prev[uid] }));
  }

  if (loading || !user || !profile?.isAdmin) {
    return (
      <>
        <Navbar variant="app" />
        <div className="center-screen"><div className="spinner" /></div>
      </>
    );
  }

  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const formsByUser = forms.reduce((acc, f) => {
    const k = f.ownerId || 'unknown';
    (acc[k] = acc[k] || []).push(f);
    return acc;
  }, {});
  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    const uid = u.uid || u.id;
    const uForms = formsByUser[uid] || [];
    return (
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(uid || '').toLowerCase().includes(q) ||
      uForms.some((f) => String(f.title || '').toLowerCase().includes(q))
    );
  });
  const filteredForms = forms.filter((f) => {
    const q = formSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(f.title || '').toLowerCase().includes(q) ||
      String(f.id || '').toLowerCase().includes(q) ||
      String(f.ownerName || '').toLowerCase().includes(q) ||
      String(f.ownerEmail || '').toLowerCase().includes(q)
    );
  });

  return (
    <>
      <Navbar variant="app" />
      <main className="container page">
        <div className="page-head">
          <div>
            <h1>Admin Console</h1>
            <p className="muted">
              Approve UPI payments, customize Free / Silver / Gold / Platinum facilities, and manage users.
            </p>
          </div>
          <button className="btn btn-ghost" onClick={loadAll} disabled={busy}>
            Refresh
          </button>
        </div>

        <div className="stats" style={{ marginBottom: 22 }}>
          <div className="stat">
            <span>Pending Payments</span>
            <b>{pendingPayments.length}</b>
          </div>
          <div className="stat">
            <span>Total Users</span>
            <b>{users.length}</b>
          </div>
          <div className="stat">
            <span>Paid Users</span>
            <b>{users.filter((u) => u.plan && u.plan !== 'free').length}</b>
          </div>
          <div className="stat">
            <span>Total Forms</span>
            <b>{forms.length}</b>
          </div>
          <div className="stat">
            <span>Open Abuse Reports</span>
            <b>{openReports.length}</b>
          </div>
        </div>

        <div className="btn-row" style={{ marginBottom: 22 }}>
          {[
            ['payments', `Payments (${pendingPayments.length} pending)`],
            ['reports', `Abuse Reports (${openReports.length} open)`],
            ['plans', 'Plan Facilities & Prices'],
            ['users', `Users (${users.length})`],
            ['forms', `All Forms (${forms.length})`],
            ['upi', 'UPI QR Settings'],
          ].map(([k, label]) => (
            <button
              key={k}
              className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>

        {busy ? (
          <div className="center-screen small"><div className="spinner" /></div>
        ) : tab === 'payments' ? (
          <div style={{ display: 'grid', gap: 14 }}>
            {payments.length === 0 ? (
              <div className="empty"><h3>No payment requests yet</h3></div>
            ) : (
              payments.map((p) => (
                <div key={p.id} className="form-card" style={{ padding: 18 }}>
                  <div className="form-card-top" style={{ marginBottom: 8 }}>
                    <div>
                      <b>{p.userName || 'User'}</b>{' '}
                      <span className="muted">({p.userEmail || p.uid})</span>
                    </div>
                    <span
                      className={`badge ${
                        p.status === 'approved'
                          ? 'badge-ok'
                          : p.status === 'rejected'
                          ? 'badge-off'
                          : ''
                      }`}
                    >
                      {p.status.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: 14, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                    <span>Plan: <b>{p.planName}</b></span>
                    <span>Amount: <b>₹{p.amountInr}</b></span>
                    <span>Transaction ID: <b>{p.transactionId}</b></span>
                    <span className="muted">
                      {p.createdAt ? new Date(p.createdAt).toLocaleString() : ''}
                    </span>
                  </div>
                  {p.note && <p className="muted" style={{ marginTop: 6, fontSize: 13 }}>Note: {p.note}</p>}
                  {p.status === 'pending' && (
                    <div className="btn-row" style={{ marginTop: 12 }}>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={savingId === p.id}
                        onClick={() => reviewPayment(p.id, 'approve')}
                      >
                        {savingId === p.id ? 'Processing…' : 'Approve & Activate Plan'}
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={savingId === p.id}
                        onClick={() => reviewPayment(p.id, 'reject')}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : tab === 'reports' ? (
          <div style={{ display: 'grid', gap: 14 }}>
            {reports.length === 0 ? (
              <div className="empty"><h3>No abuse reports yet</h3></div>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="form-card" style={{ padding: 18 }}>
                  <div className="form-card-top" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <b>{r.formTitle || 'Untitled form'}</b>{' '}
                      <a href={`/f/${r.formId}`} target="_blank" rel="noreferrer" className="link-btn" style={{ fontSize: 13 }}>
                        Open form ↗
                      </a>
                    </div>
                    <span
                      className={`badge ${
                        r.status === 'action_taken'
                          ? 'badge-ok'
                          : r.status === 'dismissed'
                          ? 'badge-off'
                          : ''
                      }`}
                    >
                      {String(r.status || 'open').toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                    <span>Reason: <b>{r.reason}</b></span>
                    <span>Owner: <b>{r.ownerEmail || r.ownerName || r.ownerId || 'Unknown'}</b></span>
                    {r.reporterEmail && <span>Reporter: <b>{r.reporterEmail}</b></span>}
                    <span className="muted">
                      {r.createdAt ? new Date(r.createdAt).toLocaleString() : ''}
                    </span>
                  </div>
                  {r.details && (
                    <p style={{ marginTop: 8, fontSize: 13.5 }} className="pre-line">
                      {r.details}
                    </p>
                  )}
                  <div className="btn-row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
                    {r.status === 'open' && (
                      <>
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={savingId === `rep_${r.id}`}
                          onClick={() => handleAbuseReport(r.id, 'close_form')}
                        >
                          Close Form
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={savingId === `rep_${r.id}`}
                          onClick={() => handleAbuseReport(r.id, 'delete_form')}
                        >
                          Delete Form
                        </button>
                        {r.ownerId && (
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={savingId === `rep_${r.id}`}
                            onClick={() => handleAbuseReport(r.id, 'block_owner')}
                          >
                            Block Owner
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={savingId === `rep_${r.id}`}
                          onClick={() => handleAbuseReport(r.id, 'dismiss')}
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : tab === 'plans' ? (
          <div style={{ display: 'grid', gap: 20 }}>
            {plans.map((p, idx) => (
              <div key={p.id} className="form-card" style={{ padding: 22 }}>
                <div className="form-card-top" style={{ marginBottom: 14 }}>
                  <h2 style={{ fontSize: 20 }}>{p.name} Plan ({p.id})</h2>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={savingId === `plan_${p.id}`}
                    onClick={() => savePlan(p)}
                  >
                    {savingId === `plan_${p.id}` ? 'Saving…' : 'Save Plan Changes'}
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 14 }}>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span className="label">Display Name</span>
                    <input
                      className="input input-sm"
                      value={p.name || ''}
                      onChange={(e) => updatePlanField(idx, { name: e.target.value })}
                    />
                  </label>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span className="label">Price (₹ INR)</span>
                    <input
                      className="input input-sm"
                      type="number"
                      min={0}
                      value={p.priceInr ?? 0}
                      onChange={(e) => updatePlanField(idx, { priceInr: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span className="label">Duration (days)</span>
                    <input
                      className="input input-sm"
                      type="number"
                      min={0}
                      value={p.durationDays ?? 30}
                      onChange={(e) => updatePlanField(idx, { durationDays: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span className="label">Badge</span>
                    <input
                      className="input input-sm"
                      value={p.badge || ''}
                      onChange={(e) => updatePlanField(idx, { badge: e.target.value })}
                    />
                  </label>
                </div>

                <label className="field" style={{ marginBottom: 14 }}>
                  <span className="label">Description</span>
                  <input
                    className="input input-sm"
                    value={p.description || ''}
                    onChange={(e) => updatePlanField(idx, { description: e.target.value })}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                  {featureMeta.map((m) => (
                    <div
                      key={m.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--line)',
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{m.label}</span>
                      {m.type === 'bool' ? (
                        <button
                          type="button"
                          className={`toggle ${p.features?.[m.key] ? 'on' : ''}`}
                          onClick={() => updatePlanFeature(idx, m.key, !p.features?.[m.key])}
                        >
                          <span />
                        </button>
                      ) : (
                        <input
                          className="input input-sm"
                          style={{ width: 88 }}
                          type="number"
                          value={p.features?.[m.key] ?? 0}
                          onChange={(e) => updatePlanFeature(idx, m.key, Number(e.target.value))}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : tab === 'users' ? (
          <div style={{ display: 'grid', gap: 14 }}>
            <div
              className="form-card"
              style={{
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <b>Auto-approve new users on Free plan</b>
                <div className="muted" style={{ fontSize: 13 }}>
                  When ON, new users are approved automatically on Free plan so they can access Website &amp; App Dashboard right away.
                </div>
              </div>
              <button
                type="button"
                disabled={savingId === 'auto_approve'}
                className={`toggle ${appConfig.autoApproveNewUsers !== false ? 'on' : ''}`}
                onClick={() => toggleAutoApprove(!(appConfig.autoApproveNewUsers !== false))}
              >
                <span />
              </button>
            </div>
            <input
              className="input"
              placeholder="Search user by name, email, UID, or form title…"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
            {filteredUsers.map((u) => {
              const uid = u.uid || u.id;
              const uForms = formsByUser[uid] || [];
              const isOpen = !!expandedUsers[uid] || (!!userSearch.trim() && uForms.some((f) => String(f.title || '').toLowerCase().includes(userSearch.trim().toLowerCase())));
              return (
                <div key={uid} className="form-card" style={{ padding: 16 }}>
                  <div className="form-card-top" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <b>{u.name || 'User'}</b>{' '}
                      <span className="muted">({u.email || u.uid})</span>
                      {u.isAdmin && <span className="badge" style={{ marginLeft: 8 }}>ADMIN</span>}
                      {u.approved === false && !u.rejected && (
                        <span className="badge" style={{ marginLeft: 8, background: '#FEF3C7', color: '#92400E' }}>
                          PENDING
                        </span>
                      )}
                      <span className="badge" style={{ marginLeft: 8 }}>
                        {uForms.length} {uForms.length === 1 ? 'Form' : 'Forms'}
                      </span>
                    </div>
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => toggleUserForms(uid)}
                      >
                        {isOpen ? `Hide Forms (${uForms.length})` : `View Forms (${uForms.length})`}
                      </button>
                      {u.approved === false && !u.rejected && (
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={savingId === `user_${uid}`}
                          onClick={() => updateUser(uid, { approved: true, rejected: false })}
                        >
                          Approve
                        </button>
                      )}
                      <select
                        className="select input-sm"
                        style={{ width: 140 }}
                        value={u.plan || 'free'}
                        disabled={savingId === `user_${uid}`}
                        onChange={(e) => updateUser(uid, { plan: e.target.value })}
                      >
                        <option value="free">Free</option>
                        <option value="silver">Silver</option>
                        <option value="gold">Gold</option>
                        <option value="platinum">Platinum</option>
                      </select>
                      <button
                        className="btn btn-ghost btn-sm"
                        disabled={savingId === `user_${uid}`}
                        onClick={() => updateUser(uid, { isAdmin: !u.isAdmin })}
                      >
                        {u.isAdmin ? 'Remove Admin' : 'Make Admin'}
                      </button>
                      <button
                        className={`btn btn-sm ${u.rejected ? 'btn-primary' : 'btn-danger'}`}
                        disabled={savingId === `user_${uid}`}
                        onClick={() => updateUser(uid, { rejected: !u.rejected })}
                      >
                        {u.rejected ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px solid var(--line)',
                        display: 'grid',
                        gap: 8,
                      }}
                    >
                      {uForms.length === 0 ? (
                        <span className="muted" style={{ fontSize: 13 }}>No forms created by this user yet.</span>
                      ) : (
                        uForms.map((f) => (
                          <div
                            key={f.id}
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 10,
                              background: 'var(--bg-soft, #f8fafc)',
                              border: '1px solid var(--line)',
                            }}
                          >
                            <div style={{ minWidth: 200 }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                                <b>{f.title || 'Untitled form'}</b>
                                <span className={`badge ${f.acceptResponses ? 'badge-ok' : 'badge-off'}`}>
                                  {f.acceptResponses ? 'Open' : 'Closed'}
                                </span>
                                <span className="badge">
                                  {f.storageMode === 'sheet' ? 'Sheet' : 'Cloud'}
                                </span>
                                {f.hasPayment && <span className="badge">💳 Payment</span>}
                              </div>
                              <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                                {f.fieldCount} questions · {f.responseCount} responses · ID: <code>{f.id}</code>
                                {f.updatedAt ? ` · Updated ${new Date(f.updatedAt).toLocaleDateString()}` : ''}
                              </div>
                            </div>
                            <div className="btn-row">
                              <a
                                href={`/f/${f.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-ghost btn-sm"
                              >
                                Open Form ↗
                              </a>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={savingId === `frm_${f.id}`}
                                onClick={() => handleAdminForm(f.id, f.acceptResponses ? 'close' : 'reopen')}
                              >
                                {f.acceptResponses ? 'Close' : 'Reopen'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={savingId === `frm_${f.id}`}
                                onClick={() => handleAdminForm(f.id, 'delete')}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : tab === 'forms' ? (
          <div style={{ display: 'grid', gap: 14 }}>
            <input
              className="input"
              placeholder="Search forms by title, form ID, owner name, or owner email…"
              value={formSearch}
              onChange={(e) => setFormSearch(e.target.value)}
            />
            {filteredForms.length === 0 ? (
              <div className="empty"><h3>No forms found</h3></div>
            ) : (
              filteredForms.map((f) => (
                <div key={f.id} className="form-card" style={{ padding: 16 }}>
                  <div className="form-card-top" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                        <b>{f.title || 'Untitled form'}</b>
                        <span className={`badge ${f.acceptResponses ? 'badge-ok' : 'badge-off'}`}>
                          {f.acceptResponses ? 'Open' : 'Closed'}
                        </span>
                        <span className="badge">{f.storageMode === 'sheet' ? 'Sheet' : 'Cloud'}</span>
                        {f.hasPayment && <span className="badge">💳 Collects Payment</span>}
                        {f.ownerIsAdmin && <span className="badge">Admin Form</span>}
                      </div>
                      <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                        Owner: <b>{f.ownerName || 'User'}</b> ({f.ownerEmail || f.ownerId}) · {f.fieldCount} questions · {f.responseCount} responses
                        {f.updatedAt ? ` · Updated ${new Date(f.updatedAt).toLocaleString()}` : ''}
                      </div>
                    </div>
                    <div className="btn-row">
                      <a
                        href={`/f/${f.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-ghost btn-sm"
                      >
                        Open Form ↗
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={savingId === `frm_${f.id}`}
                        onClick={() => handleAdminForm(f.id, f.acceptResponses ? 'close' : 'reopen')}
                      >
                        {f.acceptResponses ? 'Close' : 'Reopen'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={savingId === `frm_${f.id}`}
                        onClick={() => handleAdminForm(f.id, 'delete')}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <form className="form-card" style={{ padding: 22, maxWidth: 580 }} onSubmit={savePayConfig}>
            <h2 style={{ fontSize: 20, marginBottom: 14 }}>Runtime UPI QR Settings</h2>
            <label className="field">
              <span className="label">Merchant UPI ID</span>
              <input
                className="input"
                required
                value={payConfig.upiId || ''}
                onChange={(e) => setPayConfig({ ...payConfig, upiId: e.target.value })}
                placeholder="yourname@okaxis"
              />
            </label>
            <label className="field">
              <span className="label">Payee / Business Name</span>
              <input
                className="input"
                required
                value={payConfig.payeeName || ''}
                onChange={(e) => setPayConfig({ ...payConfig, payeeName: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="label">Payment Note Prefix</span>
              <input
                className="input"
                value={payConfig.notePrefix || ''}
                onChange={(e) => setPayConfig({ ...payConfig, notePrefix: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="label">Instructions Shown Under QR</span>
              <textarea
                className="textarea"
                value={payConfig.instructions || ''}
                onChange={(e) => setPayConfig({ ...payConfig, instructions: e.target.value })}
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={savingId === 'pay_cfg'}>
              {savingId === 'pay_cfg' ? 'Saving…' : 'Save UPI Settings'}
            </button>
          </form>
        )}
      </main>
    </>
  );
}
