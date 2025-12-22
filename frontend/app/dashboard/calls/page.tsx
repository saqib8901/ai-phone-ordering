'use client'

import React, { useState, useEffect } from 'react'
import Button from '@/components/ui/Button'
import Badge from '@/components/ui/Badge'
import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import Modal from '@/components/ui/Modal'
import Table from '@/components/ui/Table'
import { formatDate, formatDuration, getStatusVariant } from '@/lib/utils'
import api from '@/lib/api'

interface Call {
  call_sid: string
  customer_phone: string
  final_status: string
  confidence_score: number
  created_at: string
  duration?: number
  transcript?: string
  extracted_order?: any
  escalation_reason?: string
}

export default function CallsPage() {
  const [calls, setCalls] = useState<Call[]>([])
  const [activeCalls, setActiveCalls] = useState<Call[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCall, setSelectedCall] = useState<Call | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    fetchCalls()
    fetchActiveCalls()

    // Set up polling for active calls every 5 seconds
    const interval = setInterval(() => {
      fetchActiveCalls()
    }, 5000)

    return () => clearInterval(interval)
  }, [statusFilter])

  const fetchCalls = async () => {
    try {
      setLoading(true)
      let endpoint = '/calls'
      if (statusFilter !== 'all') {
        endpoint += `?status=${statusFilter}`
      }
      const response = await api.get(endpoint)
      setCalls(response.data.calls || [])
    } catch (err) {
      console.error('Failed to fetch calls:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchActiveCalls = async () => {
    try {
      const response = await api.get('/calls/active')
      setActiveCalls(response.data.calls || [])
    } catch (err) {
      console.error('Failed to fetch active calls:', err)
    }
  }

  const handleViewDetails = async (call: Call) => {
    try {
      const response = await api.get(`/calls/${call.call_sid}`)
      setSelectedCall(response.data.call)
    } catch (err) {
      console.error('Failed to fetch call details:', err)
    }
  }

  const filteredCalls = calls.filter(call => {
    if (searchQuery) {
      return call.customer_phone.includes(searchQuery)
    }
    return true
  })

  const columns = [
    {
      key: 'customer_phone',
      header: 'Customer',
      render: (call: Call) => (
        <span className="font-medium">{call.customer_phone}</span>
      ),
    },
    {
      key: 'final_status',
      header: 'Status',
      render: (call: Call) => (
        <Badge variant={getStatusVariant(call.final_status)}>
          {call.final_status}
        </Badge>
      ),
    },
    {
      key: 'confidence_score',
      header: 'Confidence',
      render: (call: Call) => (
        <span
          className={
            call.confidence_score >= 0.8
              ? 'text-green-600 font-medium'
              : call.confidence_score >= 0.5
              ? 'text-yellow-600 font-medium'
              : 'text-red-600 font-medium'
          }
        >
          {(call.confidence_score * 100).toFixed(0)}%
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (call: Call) => formatDuration(call.duration || 0),
    },
    {
      key: 'created_at',
      header: 'Date',
      render: (call: Call) => (
        <span className="text-gray-600">{formatDate(call.created_at)}</span>
      ),
    },
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Call History</h1>
        <p className="text-gray-600 mt-1">View and analyze your AI phone calls</p>
      </div>

      {/* Active Calls Section */}
      {activeCalls.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <h2 className="text-lg font-semibold text-gray-900">
              Active Calls ({activeCalls.length})
            </h2>
          </div>
          <div className="space-y-2">
            {activeCalls.map(call => (
              <div
                key={call.call_sid}
                className="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200"
              >
                <div>
                  <p className="font-medium text-gray-900">{call.customer_phone}</p>
                  <p className="text-sm text-gray-600">In progress...</p>
                </div>
                <Badge variant="info">Live</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search by phone number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="escalated">Escalated</option>
        </select>
        <Button onClick={fetchCalls} variant="secondary">
          Refresh
        </Button>
      </div>

      {/* Calls Table */}
      <Card padding={false}>
        <Table
          data={filteredCalls}
          columns={columns}
          onRowClick={handleViewDetails}
          emptyMessage="No calls found"
        />
      </Card>

      {/* Call Details Modal */}
      <Modal
        isOpen={!!selectedCall}
        onClose={() => setSelectedCall(null)}
        title="Call Details"
        size="lg"
      >
        {selectedCall && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Customer Phone</p>
                <p className="font-medium">{selectedCall.customer_phone}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Status</p>
                <Badge variant={getStatusVariant(selectedCall.final_status)}>
                  {selectedCall.final_status}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-gray-600">Confidence Score</p>
                <p className="font-medium">{(selectedCall.confidence_score * 100).toFixed(0)}%</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Duration</p>
                <p className="font-medium">{formatDuration(selectedCall.duration || 0)}</p>
              </div>
              <div className="col-span-2">
                <p className="text-sm text-gray-600">Date</p>
                <p className="font-medium">{formatDate(selectedCall.created_at)}</p>
              </div>
            </div>

            {selectedCall.escalation_reason && (
              <div>
                <p className="text-sm text-gray-600 mb-1">Escalation Reason</p>
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm text-gray-900">{selectedCall.escalation_reason}</p>
                </div>
              </div>
            )}

            {selectedCall.extracted_order && (
              <div>
                <p className="text-sm text-gray-600 mb-2">Extracted Order</p>
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                  <pre className="text-sm text-gray-900 whitespace-pre-wrap">
                    {JSON.stringify(selectedCall.extracted_order, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {selectedCall.transcript && (
              <div>
                <p className="text-sm text-gray-600 mb-2">Transcript</p>
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg max-h-96 overflow-y-auto">
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">
                    {selectedCall.transcript}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
