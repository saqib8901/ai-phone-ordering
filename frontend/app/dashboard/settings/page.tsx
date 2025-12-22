'use client'

import React, { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import Toast from '@/components/ui/Toast'
import { useToast } from '@/hooks/useToast'
import api from '@/lib/api'

interface TenantSettings {
  business_name: string
  business_phone: string
  business_type: string
  escalation_phone?: string
  auto_escalate_threshold?: number
  min_confidence_threshold?: number
  language?: string
}

export default function SettingsPage() {
  const { data: session } = useSession()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const { toast, hideToast, success, error: showError } = useToast()

  const [settings, setSettings] = useState<TenantSettings>({
    business_name: '',
    business_phone: '',
    business_type: 'restaurant',
    escalation_phone: '',
    auto_escalate_threshold: 3,
    min_confidence_threshold: 0.7,
    language: 'en',
  })

  useEffect(() => {
    fetchSettings()
  }, [])

  const fetchSettings = async () => {
    try {
      setLoading(true)
      // Fetch tenant info from session or API
      const tenantId = (session?.user as any)?.tenantId
      if (tenantId) {
        const response = await api.get(`/tenants/${tenantId}`)
        const tenant = response.data.tenant

        setSettings({
          business_name: tenant.name || '',
          business_phone: tenant.phone || '',
          business_type: tenant.business_type || 'restaurant',
          escalation_phone: tenant.escalation_phone || '',
          auto_escalate_threshold: tenant.auto_escalate_threshold || 3,
          min_confidence_threshold: tenant.min_confidence_threshold || 0.7,
          language: tenant.language || 'en',
        })
      }
    } catch (err: any) {
      console.error('Failed to fetch settings:', err)
      showError('Failed to load settings')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      const tenantId = (session?.user as any)?.tenantId
      if (!tenantId) {
        throw new Error('Tenant ID not found')
      }

      await api.put(`/tenants/${tenantId}`, {
        name: settings.business_name,
        phone: settings.business_phone,
        business_type: settings.business_type,
        escalation_phone: settings.escalation_phone || null,
        auto_escalate_threshold: settings.auto_escalate_threshold,
        min_confidence_threshold: settings.min_confidence_threshold,
        language: settings.language,
      })

      success('Settings saved successfully')
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600 mt-1">Manage your business and system settings</p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Business Information */}
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Business Information</h2>
          <div className="space-y-4">
            <Input
              label="Business Name"
              value={settings.business_name}
              onChange={(e) =>
                setSettings({ ...settings, business_name: e.target.value })
              }
              required
              placeholder="e.g., Joe's Pizza"
            />

            <Input
              label="Business Phone"
              type="tel"
              value={settings.business_phone}
              onChange={(e) =>
                setSettings({ ...settings, business_phone: e.target.value })
              }
              required
              placeholder="+1234567890"
              helperText="This is the phone number customers will call"
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Business Type
              </label>
              <select
                value={settings.business_type}
                onChange={(e) =>
                  setSettings({ ...settings, business_type: e.target.value })
                }
                className="block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="restaurant">Restaurant</option>
                <option value="cafe">Cafe</option>
                <option value="bakery">Bakery</option>
                <option value="food_truck">Food Truck</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Language
              </label>
              <select
                value={settings.language}
                onChange={(e) =>
                  setSettings({ ...settings, language: e.target.value })
                }
                className="block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
              </select>
            </div>
          </div>
        </Card>

        {/* AI Configuration */}
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">AI Configuration</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Minimum Confidence Threshold
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.min_confidence_threshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    min_confidence_threshold: parseFloat(e.target.value),
                  })
                }
                className="w-full"
              />
              <div className="flex justify-between text-sm text-gray-600 mt-1">
                <span>Low (0%)</span>
                <span className="font-medium">
                  Current: {(settings.min_confidence_threshold! * 100).toFixed(0)}%
                </span>
                <span>High (100%)</span>
              </div>
              <p className="text-sm text-gray-500 mt-2">
                Calls below this confidence score may be escalated
              </p>
            </div>

            <Input
              label="Auto-Escalation Threshold"
              type="number"
              min="1"
              max="10"
              value={settings.auto_escalate_threshold}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  auto_escalate_threshold: parseInt(e.target.value),
                })
              }
              helperText="Number of confusion instances before auto-escalation"
            />
          </div>
        </Card>

        {/* Escalation Settings */}
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Escalation Settings</h2>
          <div className="space-y-4">
            <Input
              label="Escalation Phone Number"
              type="tel"
              value={settings.escalation_phone}
              onChange={(e) =>
                setSettings({ ...settings, escalation_phone: e.target.value })
              }
              placeholder="+1234567890"
              helperText="Phone number to transfer calls to when escalation is needed"
            />
          </div>
        </Card>

        {/* Save Button */}
        <div className="flex gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={fetchSettings}
            disabled={saving}
          >
            Reset
          </Button>
        </div>
      </form>

      {/* API Keys Section (Read-only for now) */}
      <Card>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">API Integration</h2>
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-sm text-gray-700">
            <strong>Note:</strong> API keys (OpenAI, ElevenLabs) are managed by the platform
            administrator. Contact support if you need custom API integrations.
          </p>
        </div>
      </Card>

      {/* Toast Notification */}
      <Toast
        message={toast.message}
        type={toast.type}
        isOpen={toast.isOpen}
        onClose={hideToast}
      />
    </div>
  )
}
