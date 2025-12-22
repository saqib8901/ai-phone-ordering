'use client'

import React, { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import Toast from '@/components/ui/Toast'
import StatCard from '@/components/dashboard/StatCard'
import { useToast } from '@/hooks/useToast'
import { formatDate, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'

interface Tenant {
  id: number
  name: string
  phone: string
  business_type: string
  created_at: string
  is_active: boolean
  escalation_phone?: string
  auto_escalate_threshold?: number
  min_confidence_threshold?: number
}

interface TenantStats {
  total_calls: number
  completed_calls: number
  total_revenue: number
  avg_confidence: number
}

export default function TenantDetailPage() {
  const router = useRouter()
  const params = useParams()
  const tenantId = params.id as string
  const [loading, setLoading] = useState(true)
  const [tenant, setTenant] = useState<Tenant | null>(null)
  const [stats, setStats] = useState<TenantStats | null>(null)
  const { toast, hideToast, success, error: showError } = useToast()

  useEffect(() => {
    if (tenantId) {
      fetchTenantDetails()
    }
  }, [tenantId])

  const fetchTenantDetails = async () => {
    try {
      setLoading(true)
      const [tenantResponse, statsResponse] = await Promise.all([
        api.get(`/tenants/${tenantId}`),
        api.get(`/tenants/${tenantId}/stats`).catch(() => ({ data: null })),
      ])

      setTenant(tenantResponse.data.tenant)
      if (statsResponse.data) {
        setStats(statsResponse.data)
      } else {
        // Fallback stats if endpoint doesn't exist
        setStats({
          total_calls: 0,
          completed_calls: 0,
          total_revenue: 0,
          avg_confidence: 0,
        })
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to load tenant details')
    } finally {
      setLoading(false)
    }
  }

  const handleToggleStatus = async () => {
    if (!tenant) return

    try {
      await api.put(`/tenants/${tenantId}`, {
        ...tenant,
        is_active: !tenant.is_active,
      })
      success(`Tenant ${!tenant.is_active ? 'activated' : 'deactivated'}`)
      fetchTenantDetails()
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to update tenant status')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    )
  }

  if (!tenant) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Tenant not found</p>
        <Button onClick={() => router.push('/admin/tenants')} className="mt-4">
          Back to Tenants
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">{tenant.name}</h1>
            <Badge variant={tenant.is_active ? 'success' : 'default'}>
              {tenant.is_active ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <p className="text-gray-600 mt-1">Tenant ID: {tenant.id}</p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={handleToggleStatus}
            variant={tenant.is_active ? 'danger' : 'success'}
          >
            {tenant.is_active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button onClick={() => router.push('/admin/tenants')} variant="secondary">
            Back
          </Button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Calls"
            value={stats.total_calls}
            subtitle={`${stats.completed_calls} completed`}
          />
          <StatCard
            title="Total Revenue"
            value={formatCurrency(stats.total_revenue)}
          />
          <StatCard
            title="Success Rate"
            value={`${stats.total_calls > 0 ? ((stats.completed_calls / stats.total_calls) * 100).toFixed(1) : 0}%`}
          />
          <StatCard
            title="Avg Confidence"
            value={`${(stats.avg_confidence * 100).toFixed(1)}%`}
          />
        </div>
      )}

      {/* Tenant Information */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Business Information</h2>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-600">Business Name</p>
              <p className="font-medium">{tenant.name}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Business Type</p>
              <p className="font-medium capitalize">{tenant.business_type}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Phone Number</p>
              <p className="font-medium">{tenant.phone}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Created</p>
              <p className="font-medium">{formatDate(tenant.created_at, true)}</p>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">AI Configuration</h2>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-600">Escalation Phone</p>
              <p className="font-medium">{tenant.escalation_phone || 'Not set'}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Auto-Escalation Threshold</p>
              <p className="font-medium">
                {tenant.auto_escalate_threshold || 3} confusion instances
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Min Confidence Threshold</p>
              <p className="font-medium">
                {((tenant.min_confidence_threshold || 0.7) * 100).toFixed(0)}%
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
            <p className="font-medium text-gray-900 mb-2">View Tenant Dashboard</p>
            <p className="text-sm text-gray-600 mb-3">
              Access this tenant's full dashboard and data
            </p>
            <Button size="sm" onClick={() => alert('Feature coming soon: Tenant impersonation')}>
              View Dashboard
            </Button>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
            <p className="font-medium text-gray-900 mb-2">Edit Settings</p>
            <p className="text-sm text-gray-600 mb-3">
              Modify tenant configuration and settings
            </p>
            <Button size="sm" variant="secondary" onClick={() => alert('Feature coming soon: Edit tenant settings')}>
              Edit Settings
            </Button>
          </div>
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
