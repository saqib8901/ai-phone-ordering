'use client'

import React from 'react'
import Badge from '../ui/Badge'
import Table from '../ui/Table'

interface Call {
  call_sid: string
  customer_phone: string
  final_status: string
  confidence_score: number
  created_at: string
  duration?: number
}

interface CallsTableProps {
  calls: Call[]
  onCallClick?: (call: Call) => void
}

export default function CallsTable({ calls, onCallClick }: CallsTableProps) {
  const getStatusVariant = (status: string): 'success' | 'danger' | 'warning' | 'info' | 'default' => {
    switch (status) {
      case 'completed':
        return 'success'
      case 'failed':
        return 'danger'
      case 'escalated':
        return 'warning'
      case 'in-progress':
        return 'info'
      default:
        return 'default'
    }
  }

  const formatDuration = (seconds?: number) => {
    if (!seconds) return 'N/A'
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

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
        <span className={call.confidence_score >= 0.8 ? 'text-green-600' : call.confidence_score >= 0.5 ? 'text-yellow-600' : 'text-red-600'}>
          {(call.confidence_score * 100).toFixed(0)}%
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (call: Call) => formatDuration(call.duration),
    },
    {
      key: 'created_at',
      header: 'Date',
      render: (call: Call) => (
        <span className="text-gray-600">{formatDate(call.created_at)}</span>
      ),
    },
  ]

  return <Table data={calls} columns={columns} onRowClick={onCallClick} emptyMessage="No calls yet" />
}
