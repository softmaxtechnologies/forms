'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import QrCodeSvg from '@/components/QrCodeSvg';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { apiFetch } from '@/lib/api';

function buildClientUpiUri({ upiId, payeeName, amountInr, note }) {
  const params = new URLSearchParams({
    pa: String(upiId || 'softmaxforms@upi').trim(),
    pn: String(payeeName || 'Softmax Forms').trim(),
    am: Number(amountInr || 0).toFixed(2),
    cu: 'INR',
    tn: String(note || 'Softmax Plan').trim().slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

const PLAN_VISUALS = {
  free: {
    icon: '🔒',
    accent: '#64748B',
    softBg: 'linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 45%)',
    border: '#CBD5E1',
    badgeBg: '#E2E8F0',
    badgeText: '#475569',
  },
  silver: {
    icon: '🥈',
    accent: '#0284C7',
    softBg: 'linear-gradient(180deg, #EFF6FF 0%, #FFFFFF 45%)',
    border: '#93C5FD',
    badgeBg: '#DBEAFE',
    badgeText: '#0369A1',
  },
  gold: {
    icon: '👑',
    accent: '#D97706',
    softBg: 'linear-gradient(180deg, #FEF3C7 0%, #FFFFFF 45%)',
    border: '#FCD34D',
    badgeBg: '#FDE68A',
    badgeText: '#92400E',
  },
  platinum: {
    icon: '💎',
    accent: '#6C4CF5',
    softBg: 'linear-gradient(180deg, #F3E8FF 0%, #FFFFFF 45%)',
    border: '#C4B5FD',
    badgeBg: '#EDE9FE',
    badgeText: '#5B21B6',
  },
};

export default function PlansPage() {
  const { user, profile, activePlan, loading } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [plans, setPlans] = useState([]);
  const [featureMeta, setFeatureMeta] = useState([]);
  const [payConfig, setPayConfig] = useState(null);
  const [requests, setRequests] = useState([]);
  const [fetching, setFetching] = useState(true);

  const [selectedPlan, setSelectedPlan] = useState(null);
  const [qrUri, setQrUri] = useState('');
  const [txnId, setTxnId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setFetching(true);
    try {
      const pub = await fetch('/api/plans').then((r) => r.json());
      setPlans(pub.plans || []);
      setFeatureMeta(pub.featureMeta || []);
      setPayConfig(pub.paymentConfig || null);
      if (user) {
        const my = await apiFetch('/api/payments');
        setRequests(my.requests || []);
      }
    } catch (e) {
      toast(e.message || 'Could not load plans.', 'error');
    } finally {
      setFetching(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (!loading) loadData();
  }, [loading, loadData]);

  function openQrPay(plan) {
    if (!user) {
      router.push('/login');
      return;
    }
    const refNote = `${payConfig?.notePrefix || 'SoftmaxPlan'}-${plan.name}-${user.uid.slice(0, 6)}`;
    const uri = buildClientUpiUri({
      upiId: payConfig?.upiId,
      payeeName: payConfig?.payeeName,
      amountInr: plan.priceInr,
      note: refNote,
    });
    setSelectedPlan(plan);
    setQrUri(uri);
    setTxnId('');
    setNote('');
  }

  async function submitPayment(e) {
    e.preventDefault();
    if (!selectedPlan) return;
    if (txnId.trim().length < 6) {
      toast('Please enter a valid Transaction ID / UTR (at least 6 characters).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/payments', {
        method: 'POST',
        body: {
          planId: selectedPlan.id,
          transactionId: txnId.trim(),
          note: note.trim(),
        },
      });
      toast('Transaction ID submitted! Admin will approve your plan shortly.', 'success');
      setSelectedPlan(null);
      await loadData();
    } catch (err) {
      toast(err.message || 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Navbar variant={user ? 'app' : 'site'} />
      <main className="container page">
        <div className="page-head">
          <div>
            <h1>Choose Your Plan</h1>
            <p className="muted">
              Current plan:{' '}
              <b>{activePlan?.name || (profile?.plan ? profile.plan.toUpperCase() : 'Free')}</b>
              {profile?.planExpiresAt && profile?.plan !== 'free'
                ? ` · Valid until ${new Date(profile.planExpiresAt).toLocaleDateString()}`
                : ''}
            </p>
          </div>
        </div>

        {fetching ? (
          <div className="center-screen small"><div className="spinner" /></div>
        ) : (
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))' }}>
            {plans.map((p) => {
              const isCurrent = (profile?.plan || 'free') === p.id;
              const vis = PLAN_VISUALS[p.id] || PLAN_VISUALS.free;
              return (
                <div
                  key={p.id}
                  className="form-card"
                  style={{
                    padding: 22,
                    background: vis.softBg,
                    border: isCurrent ? `2.5px solid ${vis.accent}` : `1.5px solid ${vis.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 16,
                  }}
                >
                  <div>
                    <div className="form-card-top" style={{ marginBottom: 10 }}>
                      <span
                        className="badge"
                        style={{ background: vis.badgeBg, color: vis.badgeText }}
                      >
                        {vis.icon} {p.badge || p.name}
                      </span>
                      {isCurrent && (
                        <span
                          className="badge"
                          style={{ background: vis.accent, color: '#fff' }}
                        >
                          Active
                        </span>
                      )}
                    </div>
                    <h2 style={{ fontSize: 22 }}>{p.name}</h2>
                    <div style={{ fontSize: 28, fontWeight: 800, margin: '8px 0', color: vis.accent }}>
                      {p.priceInr === 0 ? '₹0' : `₹${p.priceInr}`}
                      {p.priceInr > 0 && (
                        <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>
                          {' '} / {p.durationDays || 30} days
                        </span>
                      )}
                    </div>
                    <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
                      {p.description}
                    </p>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 7, fontSize: 13 }}>
                      {featureMeta.map((m) => {
                        const val = p.features?.[m.key];
                        const ok = m.type === 'bool' ? !!val : val !== 0;
                        const text = m.type === 'bool'
                          ? m.label
                          : `${m.label.replace(' (-1 = unlimited)', '')}: ${val === -1 ? 'Unlimited' : val}`;
                        return (
                          <li key={m.key} style={{ display: 'flex', gap: 8, opacity: ok ? 1 : 0.48 }}>
                            <span>{ok ? '✅' : '🔒'}</span>
                            <span>{text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {p.priceInr > 0 ? (
                    <button
                      className="btn btn-block"
                      style={{
                        background: vis.accent,
                        color: '#fff',
                        borderColor: vis.accent,
                      }}
                      onClick={() => openQrPay(p)}
                    >
                      Pay ₹{p.priceInr} via QR
                    </button>
                  ) : (
                    <button className="btn btn-ghost btn-block" disabled>
                      {isCurrent ? 'Current Plan' : 'Default Locked Plan'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {user && requests.length > 0 && (
          <section style={{ marginTop: 36 }}>
            <h2 className="section-title">Your Payment Requests</h2>
            <div className="form-grid">
              {requests.map((r) => (
                <div key={r.id} className="form-card" style={{ padding: 18 }}>
                  <div className="form-card-top">
                    <b>{r.planName} · ₹{r.amountInr}</b>
                    <span
                      className={`badge ${
                        r.status === 'approved'
                          ? 'badge-ok'
                          : r.status === 'rejected'
                          ? 'badge-off'
                          : ''
                      }`}
                    >
                      {r.status.toUpperCase()}
                    </span>
                  </div>
                  <p style={{ marginTop: 8, fontSize: 13.5 }}>
                    Transaction ID: <b>{r.transactionId}</b>
                  </p>
                  {r.adminNote && (
                    <p className="muted" style={{ marginTop: 4, fontSize: 12.5 }}>
                      Note: {r.adminNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <Modal
          open={!!selectedPlan}
          onClose={() => !submitting && setSelectedPlan(null)}
          title={selectedPlan ? `Upgrade to ${selectedPlan.name} (₹${selectedPlan.priceInr}/mo)` : ''}
        >
          {selectedPlan && (
            <form onSubmit={submitPayment} style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'grid', placeItems: 'center', gap: 10 }}>
                <QrCodeSvg value={qrUri} size={220} />
                <div style={{ textAlign: 'center', fontSize: 13.5 }}>
                  <div><b>Pay ₹{selectedPlan.priceInr}</b> to <b>{payConfig?.upiId}</b></div>
                  <div className="muted">{payConfig?.instructions}</div>
                </div>
                <a className="btn btn-ghost btn-sm" href={qrUri}>
                  Open UPI App
                </a>
              </div>

              <label className="field" style={{ marginBottom: 0 }}>
                <span className="label">Transaction ID / UTR Number</span>
                <input
                  className="input"
                  required
                  minLength={6}
                  maxLength={100}
                  value={txnId}
                  onChange={(e) => setTxnId(e.target.value)}
                  placeholder="Enter 12-digit UTR or Transaction ID"
                />
              </label>

              <label className="field" style={{ marginBottom: 0 }}>
                <span className="label">Note (optional)</span>
                <input
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Paid via GPay"
                />
              </label>

              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSelectedPlan(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Transaction ID'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      </main>
    </>
  );
}
