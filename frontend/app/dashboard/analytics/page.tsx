'use client'

import React, { useState, useEffect } from 'react'
import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import LineChart from '@/components/charts/LineChart'
import PieChart from '@/components/charts/PieChart'
import BarChart from '@/components/charts/BarChart'
import { formatCurrency, groupBy } from '@/lib/utils'
import api from '@/lib/api'

interface AnalyticsData {
  calls: any[]
  orders: any[]
  revenue: number
  totalCalls: number
  successRate: number
  averageConfidence: number
}

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [dateRange, setDateRange] = useState('30') // days

  useEffect(() => {
    fetchAnalytics()
  }, [dateRange])

  const fetchAnalytics = async () => {
    try {
      setLoading(true)
      const response = await api.get('/calls')
      const allCalls = response.data.calls || []

      // Filter by date range
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - parseInt(dateRange))
      const filteredCalls = allCalls.filter(
        (call: any) => new Date(call.created_at) >= cutoffDate
      )

      // Extract orders
      const orders = filteredCalls
        .filter((call: any) => call.extracted_order && call.final_status === 'completed')
        .map((call: any) => ({
          ...call.extracted_order,
          created_at: call.created_at,
        }))

      // Calculate metrics
      const revenue = orders.reduce(
        (sum: number, order: any) => sum + (order.total_amount || 0),
        0
      )
      const successRate = filteredCalls.length > 0
        ? (filteredCalls.filter((c: any) => c.final_status === 'completed').length /
            filteredCalls.length) *
          100
        : 0
      const averageConfidence = filteredCalls.length > 0
        ? filteredCalls.reduce((sum: number, c: any) => sum + c.confidence_score, 0) /
          filteredCalls.length
        : 0

      setData({
        calls: filteredCalls,
        orders,
        revenue,
        totalCalls: filteredCalls.length,
        successRate,
        averageConfidence,
      })
    } catch (err) {
      console.error('Failed to fetch analytics:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    )
  }

  // Prepare chart data
  const prepareCallVolumeData = () => {
    const grouped = groupBy(data.calls, 'created_at')
    const dates: { [key: string]: number } = {}

    data.calls.forEach((call: any) => {
      const date = new Date(call.created_at).toLocaleDateString()
      dates[date] = (dates[date] || 0) + 1
    })

    const sortedDates = Object.keys(dates).sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    )

    return {
      labels: sortedDates.slice(-14), // Last 14 days
      datasets: [
        {
          label: 'Calls',
          data: sortedDates.slice(-14).map(date => dates[date]),
        },
      ],
    }
  }

  const prepareRevenueData = () => {
    const dates: { [key: string]: number } = {}

    data.orders.forEach((order: any) => {
      const date = new Date(order.created_at).toLocaleDateString()
      dates[date] = (dates[date] || 0) + (order.total_amount || 0)
    })

    const sortedDates = Object.keys(dates).sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    )

    return {
      labels: sortedDates.slice(-14),
      datasets: [
        {
          label: 'Revenue ($)',
          data: sortedDates.slice(-14).map(date => dates[date]),
        },
      ],
    }
  }

  const prepareStatusDistribution = () => {
    const statusCounts: { [key: string]: number } = {}

    data.calls.forEach((call: any) => {
      const status = call.final_status || 'unknown'
      statusCounts[status] = (statusCounts[status] || 0) + 1
    })

    return {
      labels: Object.keys(statusCounts),
      data: Object.values(statusCounts),
    }
  }

  const prepareCategoryBreakdown = () => {
    const categories: { [key: string]: number } = {}

    data.orders.forEach((order: any) => {
      order.items?.forEach((item: any) => {
        const category = item.category || 'other'
        categories[category] = (categories[category] || 0) + 1
      })
    })

    return {
      labels: Object.keys(categories),
      data: Object.values(categories),
    }
  }

  const prepareConfidenceDistribution = () => {
    const ranges = {
      'High (80-100%)': 0,
      'Medium (50-79%)': 0,
      'Low (0-49%)': 0,
    }

    data.calls.forEach((call: any) => {
      const score = call.confidence_score * 100
      if (score >= 80) ranges['High (80-100%)']++
      else if (score >= 50) ranges['Medium (50-79%)']++
      else ranges['Low (0-49%)']++
    })

    return {
      labels: Object.keys(ranges),
      data: Object.values(ranges),
    }
  }

  // Customer insights
  const getRepeatCustomers = () => {
    const phoneCount: { [key: string]: number } = {}
    data.calls.forEach((call: any) => {
      phoneCount[call.customer_phone] = (phoneCount[call.customer_phone] || 0) + 1
    })
    return Object.values(phoneCount).filter(count => count > 1).length
  }

  const callVolumeData = prepareCallVolumeData()
  const revenueData = prepareRevenueData()
  const statusData = prepareStatusDistribution()
  const categoryData = prepareCategoryBreakdown()
  const confidenceData = prepareConfidenceDistribution()

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-gray-600 mt-1">Insights and metrics for your business</p>
        </div>
        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="7">Last 7 Days</option>
          <option value="30">Last 30 Days</option>
          <option value="90">Last 90 Days</option>
          <option value="365">Last Year</option>
        </select>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-sm text-gray-600">Total Revenue</p>
          <p className="text-3xl font-bold text-green-600 mt-1">
            {formatCurrency(data.revenue)}
          </p>
          <p className="text-sm text-gray-500 mt-2">
            {data.orders.length} orders
          </p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Total Calls</p>
          <p className="text-3xl font-bold text-blue-600 mt-1">{data.totalCalls}</p>
          <p className="text-sm text-gray-500 mt-2">
            {data.orders.length > 0 ? formatCurrency(data.revenue / data.orders.length) : '$0.00'} avg order
          </p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Success Rate</p>
          <p className="text-3xl font-bold text-purple-600 mt-1">
            {data.successRate.toFixed(1)}%
          </p>
          <p className="text-sm text-gray-500 mt-2">
            {data.calls.filter((c: any) => c.final_status === 'completed').length} completed
          </p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Repeat Customers</p>
          <p className="text-3xl font-bold text-orange-600 mt-1">{getRepeatCustomers()}</p>
          <p className="text-sm text-gray-500 mt-2">
            {((getRepeatCustomers() / data.totalCalls) * 100).toFixed(1)}% retention
          </p>
        </Card>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Call Volume Trends</h2>
          <LineChart
            labels={callVolumeData.labels}
            datasets={callVolumeData.datasets}
            yAxisLabel="Number of Calls"
          />
        </Card>
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Revenue Trends</h2>
          <LineChart
            labels={revenueData.labels}
            datasets={revenueData.datasets}
            yAxisLabel="Revenue ($)"
          />
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Call Status Distribution</h2>
          <PieChart labels={statusData.labels} data={statusData.data} />
        </Card>
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Confidence Score Distribution</h2>
          <PieChart labels={confidenceData.labels} data={confidenceData.data} />
        </Card>
      </div>

      {/* Charts Row 3 */}
      {categoryData.labels.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Order Items by Category
          </h2>
          <BarChart
            labels={categoryData.labels}
            datasets={[{ label: 'Items Ordered', data: categoryData.data }]}
            yAxisLabel="Number of Items"
          />
        </Card>
      )}

      {/* Customer Insights */}
      <Card>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Customer Insights</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-gray-600">Average Confidence Score</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">
              {(data.averageConfidence * 100).toFixed(1)}%
            </p>
          </div>
          <div className="p-4 bg-green-50 rounded-lg">
            <p className="text-sm text-gray-600">Average Order Value</p>
            <p className="text-2xl font-bold text-green-600 mt-1">
              {data.orders.length > 0
                ? formatCurrency(data.revenue / data.orders.length)
                : '$0.00'}
            </p>
          </div>
          <div className="p-4 bg-purple-50 rounded-lg">
            <p className="text-sm text-gray-600">Customer Retention</p>
            <p className="text-2xl font-bold text-purple-600 mt-1">
              {((getRepeatCustomers() / data.totalCalls) * 100).toFixed(1)}%
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}
