import React, { useState } from 'react';
import {
  Crown,
  Check,
  CreditCard,
  Download,
  ShieldCheck,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { Button, Card, Modal } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

export function SubscriptionsPage() {
  const {
    plans,
    currentPlanId,
    subscriptionStatus,
    invoices,
    settings,
    changeSubscriptionPlan,
    toggleSubscriptionCancellation,
    setCurrencyRegion,
    addToast,
  } = useEpoStore();

  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(false);

  const region = settings.localization.currencyRegion;
  const currentPlan = plans.find((p) => p.id === currentPlanId) ?? { name: '—', priceInr: 0, priceEur: 0, features: [] };

  const formatPlanPrice = (plan: typeof currentPlan) =>
    region === 'IN' ? `₹${plan.priceInr}` : `€${plan.priceEur}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Subscriptions</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage your EPO plan and billing</p>
        </div>

        {/* Regional Currency Switcher (India INR / EU EUR) */}
        <div className="inline-flex items-center p-1 rounded-xl bg-white border border-slate-200 shadow-2xs">
          <button
            onClick={() => setCurrencyRegion('IN')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
              region === 'IN'
                ? 'bg-[#0E7C55] text-white'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            ₹ INR (India)
          </button>
          <button
            onClick={() => setCurrencyRegion('EU')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
              region === 'EU'
                ? 'bg-[#0E7C55] text-white'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            € EUR (European Union)
          </button>
        </div>
      </div>

      {/* Main Grid: Current Plan Hero Card (5 cols) + Billing & History (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Current Plan Card (Matches Bottom-Right Reference Image!) */}
        <Card className="p-6 lg:col-span-5 space-y-5">
          <h2 className="text-sm font-bold text-slate-800">Current Plan</h2>

          {/* Plan Banner */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-[#EBF8F2] via-[#E2F5EC] to-[#D1F0E2] border border-emerald-200/80 flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-100/90 border border-amber-300/60 flex items-center justify-center text-amber-600 shadow-2xs">
                <Crown className="w-6 h-6 fill-amber-500 text-amber-600" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{currentPlan.name}</h3>
                <p className="text-sm font-bold text-slate-700">
                  {formatPlanPrice(currentPlan)} / month
                </p>
              </div>
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border',
                subscriptionStatus === 'Active'
                  ? 'bg-white text-[#0E7C55] border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              )}
            >
              <span
                className={cn(
                  'w-2 h-2 rounded-full',
                  subscriptionStatus === 'Active' ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              {subscriptionStatus ?? '—'}
            </span>
          </div>

          {/* Features Checklist */}
          <ul className="space-y-3 py-1">
            {currentPlan.features.map((feat) => (
              <li key={feat} className="flex items-center gap-3 text-sm font-medium text-slate-700">
                <Check className="w-4 h-4 text-[#0E7C55] shrink-0 stroke-[2.5]" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-2">
            <Button
              variant="emerald"
              size="lg"
              onClick={() => setUpgradeModalOpen(true)}
              className="w-full font-bold"
            >
              Upgrade Plan
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => setBillingModalOpen(true)}
              className="w-full font-bold"
            >
              Manage Billing
            </Button>
          </div>
        </Card>

        {/* Right Column: Plan Comparison & Payment History (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Available Tiers */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Available EPO Care Tiers</h2>
                <p className="text-xs text-slate-500">
                  Switch plans anytime with instant sensor &amp; resident provisioning
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C55]">
                <Globe className="w-3.5 h-3.5" /> GST (India) &amp; EU VAT compliant
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {plans.map((plan) => {
                const isCurrent = plan.id === currentPlanId;
                return (
                  <div
                    key={plan.id}
                    className={cn(
                      'p-4 rounded-2xl border flex flex-col justify-between transition-all',
                      isCurrent
                        ? 'border-[#0E7C55] bg-emerald-50/30 ring-2 ring-[#0E7C55]/15'
                        : 'border-slate-200 bg-white'
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-slate-900">{plan.name}</h3>
                        {isCurrent && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0E7C55] text-white">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-xl font-extrabold text-slate-900 mt-2">
                        {formatPlanPrice(plan)}
                        <span className="text-xs font-medium text-slate-500"> / mo</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {plan.tagline}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <Button
                        variant={isCurrent ? 'outline' : 'emerald'}
                        size="sm"
                        disabled={isCurrent}
                        onClick={() => changeSubscriptionPlan(plan.id)}
                        className="w-full"
                      >
                        {isCurrent ? 'Active Plan' : 'Select Plan'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Payment History Table */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Payment &amp; Invoice History</h2>
                <p className="text-xs text-slate-500">
                  {invoices.length > 0
                    ? `Latest payment method: ${invoices[0].paymentMethod}`
                    : 'No payment method configured yet'}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setBillingModalOpen(true)}>
                <CreditCard className="w-3.5 h-3.5" /> Update Card / UPI
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                    <th className="py-3 px-3">Invoice</th>
                    <th className="py-3 px-3">Billing Date</th>
                    <th className="py-3 px-3">Plan</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                        No billing invoices yet. Invoices will appear here after your first plan
                        payment.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-bold text-slate-800">{inv.id}</td>
                        <td className="py-3 px-3 text-xs text-slate-600">{inv.date}</td>
                        <td className="py-3 px-3 text-xs font-medium text-slate-800">
                          {inv.planName}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          {region === 'IN' ? `₹${inv.amountInr}` : `€${inv.amountEur}`}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#0E7C55]">
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() =>
                              addToast({
                                title: `Downloaded ${inv.id}.pdf`,
                                description: `Tax invoice for ${inv.planName} saved.`,
                                variant: 'success',
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C55] hover:underline cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      {/* Upgrade Plan Modal */}
      <Modal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        title="Upgrade or Switch EPO Subscription Plan"
        subtitle="Instant activation across all connected EPO Sense radar nodes"
      >
        <div className="space-y-4">
          {plans.map((p) => (
            <div
              key={p.id}
              className={cn(
                'p-4 rounded-xl border flex items-center justify-between',
                p.id === currentPlanId
                  ? 'border-[#0E7C55] bg-emerald-50/40'
                  : 'border-slate-200'
              )}
            >
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {p.name} — {formatPlanPrice(p)}/month
                </p>
                <p className="text-xs text-slate-500">{p.tagline}</p>
              </div>
              <Button
                variant={p.id === currentPlanId ? 'outline' : 'emerald'}
                size="sm"
                disabled={p.id === currentPlanId}
                onClick={() => {
                  changeSubscriptionPlan(p.id);
                  setUpgradeModalOpen(false);
                }}
              >
                {p.id === currentPlanId ? 'Current' : 'Switch'}
              </Button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Manage Billing & Cancellation Modal */}
      <Modal
        open={billingModalOpen}
        onClose={() => setBillingModalOpen(false)}
        title="Manage Billing & Cancellation"
        subtitle="Payment methods, GST/VAT tax details, and subscription status"
      >
        <div className="space-y-4 text-xs sm:text-sm">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-900">Primary Payment Method</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {invoices.length > 0
                  ? invoices[0].paymentMethod
                  : 'No payment method linked yet (Razorpay India / Stripe EU)'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                addToast({
                  title: 'Mandate verification is unavailable on this backend.',
                  variant: 'warning',
                })
              }
            >
              Verify Mandate
            </Button>
          </div>

          <div className="p-4 rounded-xl border border-red-200 bg-red-50/30 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-600" />
                {subscriptionStatus === 'Active'
                  ? 'Cancel Subscription at Period End'
                  : 'Reactivate EPO Home Pro Coverage'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {subscriptionStatus === 'Active'
                  ? 'Emergency SMS & voice dispatch will downgrade to basic app alerts at the end of the current billing period.'
                  : 'Resume uninterrupted 24/7 fall monitoring and caregiver escalation.'}
              </p>
            </div>

            <Button
              variant={subscriptionStatus === 'Active' ? 'coral' : 'emerald'}
              size="sm"
              onClick={() => {
                toggleSubscriptionCancellation();
                setBillingModalOpen(false);
              }}
            >
              {subscriptionStatus === 'Active' ? 'Schedule Cancel' : 'Reactivate Plan'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
