"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Send, CheckCircle, AlertTriangle, Loader2 } from "lucide-react";
import { apiPost } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { STATES_OF_INDIA, TYPE_LABELS } from "../lib/constants";

const CATEGORIES = [
  { value: "digital_arrest", label: "Digital Arrest Scam" },
  { value: "upi_banking_fraud", label: "UPI/Banking Fraud" },
  { value: "telecom_fraud", label: "Telecom Fraud" },
  { value: "investment_scam", label: "Investment Scam" },
  { value: "online_shopping_fraud", label: "Online Shopping Fraud" },
  { value: "identity_theft", label: "Identity Theft" },
  { value: "sextortion", label: "Sextortion" },
  { value: "job_scam", label: "Job Scam" },
  { value: "lottery_scam", label: "Lottery Scam" },
  { value: "other", label: "Other" },
];

interface FormData {
  complainant_name: string;
  phone_number: string;
  email: string;
  category: string;
  description: string;
  amount_involved: string;
  suspect_phone: string;
  suspect_upi_id: string;
  suspect_account_number: string;
  state: string;
  district: string;
  incident_id: string;
}

const INITIAL_FORM: FormData = {
  complainant_name: "",
  phone_number: "",
  email: "",
  category: "",
  description: "",
  amount_involved: "",
  suspect_phone: "",
  suspect_upi_id: "",
  suspect_account_number: "",
  state: "",
  district: "",
  incident_id: "",
};

export default function ComplaintPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { token } = useAuth();
  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [complaintId, setComplaintId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const incidentId = searchParams.get("incident_id");
    if (incidentId) {
      setForm((prev) => ({ ...prev, incident_id: incidentId }));
    }
  }, [searchParams]);

  function updateField(field: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validate(): boolean {
    const errs: Partial<Record<keyof FormData, string>> = {};
    if (!form.complainant_name.trim()) errs.complainant_name = "Name is required";
    if (!form.phone_number.trim()) errs.phone_number = "Phone number is required";
    if (!form.category) errs.category = "Category is required";
    if (!form.description.trim()) errs.description = "Description is required";
    if (!form.state) errs.state = "State is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload: Record<string, any> = {
        complainant_name: form.complainant_name.trim(),
        complainant_phone: form.phone_number.trim(),
        complainant_email: form.email.trim() || undefined,
        category: form.category,
        summary: form.description.trim().substring(0, 200),
        detailed_description: form.description.trim(),
        state: form.state,
        district: form.district.trim() || undefined,
      };

      if (form.amount_involved) payload.amount_involved = parseFloat(form.amount_involved);
      if (form.suspect_phone.trim()) payload.suspect_phone = form.suspect_phone.trim();
      if (form.suspect_upi_id.trim()) payload.suspect_upi_id = form.suspect_upi_id.trim();
      if (form.suspect_account_number.trim()) payload.suspect_account_number = form.suspect_account_number.trim();
      if (form.incident_id.trim()) payload.incident_id = form.incident_id.trim();

      const result = await apiPost("/complaints/", payload, token || undefined);
      setComplaintId(result.id || result.complaint_id || "unknown");
      setSuccess(true);
    } catch (err: any) {
      setSubmitError(err.message || "Failed to submit complaint. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        <div className="card p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-green-500" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">Complaint Submitted</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            Your complaint has been submitted to the Cyber Crime Department.
          </p>
          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 mb-6 border border-slate-200 dark:border-slate-700">
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Complaint ID</p>
            <p className="text-lg font-bold text-primary-600 dark:text-primary-400 font-mono">{complaintId}</p>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-6">
            Save this ID to track your complaint status. You will be contacted by the Cyber Crime Department.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/" className="btn-primary">
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.back()}
          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">File a Complaint</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Submit to the Cyber Crime Department</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Personal Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Complainant Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.complainant_name}
                onChange={(e) => updateField("complainant_name", e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none ${
                  errors.complainant_name ? "border-red-500" : "border-slate-200 dark:border-slate-700"
                }`}
                placeholder="Full name"
              />
              {errors.complainant_name && <p className="text-xs text-red-500 mt-1">{errors.complainant_name}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Phone Number <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={form.phone_number}
                onChange={(e) => updateField("phone_number", e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none ${
                  errors.phone_number ? "border-red-500" : "border-slate-200 dark:border-slate-700"
                }`}
                placeholder="10-digit mobile number"
              />
              {errors.phone_number && <p className="text-xs text-red-500 mt-1">{errors.phone_number}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Email (Optional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="email@example.com"
              />
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Incident Details</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={form.category}
                onChange={(e) => updateField("category", e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none ${
                  errors.category ? "border-red-500" : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <option value="">Select category</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>{cat.label}</option>
                ))}
              </select>
              {errors.category && <p className="text-xs text-red-500 mt-1">{errors.category}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Description of Incident <span className="text-red-500">*</span>
              </label>
              <textarea
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                rows={4}
                className={`w-full px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none resize-none ${
                  errors.description ? "border-red-500" : "border-slate-200 dark:border-slate-700"
                }`}
                placeholder="Describe what happened in detail..."
              />
              {errors.description && <p className="text-xs text-red-500 mt-1">{errors.description}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Amount Involved (INR, Optional)</label>
              <input
                type="number"
                value={form.amount_involved}
                onChange={(e) => updateField("amount_involved", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="0"
                min="0"
              />
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Suspect Information (Optional)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Suspect Phone Number</label>
              <input
                type="tel"
                value={form.suspect_phone}
                onChange={(e) => updateField("suspect_phone", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="Phone number"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Suspect UPI ID</label>
              <input
                type="text"
                value={form.suspect_upi_id}
                onChange={(e) => updateField("suspect_upi_id", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="e.g. name@upi"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Suspect Account Number</label>
              <input
                type="text"
                value={form.suspect_account_number}
                onChange={(e) => updateField("suspect_account_number", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="Account number"
              />
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Location</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                State <span className="text-red-500">*</span>
              </label>
              <select
                value={form.state}
                onChange={(e) => updateField("state", e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none ${
                  errors.state ? "border-red-500" : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <option value="">Select state</option>
                {STATES_OF_INDIA.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {errors.state && <p className="text-xs text-red-500 mt-1">{errors.state}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">District</label>
              <input
                type="text"
                value={form.district}
                onChange={(e) => updateField("district", e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none"
                placeholder="District name"
              />
            </div>
          </div>
        </div>

        {form.incident_id && (
          <div className="card p-4">
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Linked Incident ID: <span className="font-mono text-primary-600 dark:text-primary-400">{form.incident_id}</span>
            </p>
          </div>
        )}

        {submitError && (
          <div className="card p-4 border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              <p className="text-sm text-red-600 dark:text-red-400">{submitError}</p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Submit Complaint
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
