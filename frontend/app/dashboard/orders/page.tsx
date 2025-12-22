'use client'

import React, { useState, useEffect } from 'react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import Modal from '@/components/ui/Modal'
import { formatDate, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'

interface OrderItem {
  name: string
  quantity: number
  price: number
  modifiers?: string[]
}

interface Order {
  call_sid: string
  customer_phone: string
  customer_name?: string
  items: OrderItem[]
  total_amount: number
  delivery_method: 'pickup' | 'delivery'
  delivery_address?: string
  created_at: string
  final_status: string
  confidence_score: number
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [dateFilter, setDateFilter] = useState('all')
  const [deliveryFilter, setDeliveryFilter] = useState('all')

  useEffect(() => {
    fetchOrders()
  }, [])

  const fetchOrders = async () => {
    try {
      setLoading(true)
      // Fetch completed calls that have orders
      const response = await api.get('/calls')
      const allCalls = response.data.calls || []

      // Filter calls that have extracted orders and are completed
      const ordersData = allCalls
        .filter((call: any) => call.extracted_order && call.final_status === 'completed')
        .map((call: any) => ({
          call_sid: call.call_sid,
          customer_phone: call.customer_phone,
          customer_name: call.extracted_order.customer_name,
          items: call.extracted_order.items || [],
          total_amount: call.extracted_order.total_amount || 0,
          delivery_method: call.extracted_order.delivery_method || 'pickup',
          delivery_address: call.extracted_order.delivery_address,
          created_at: call.created_at,
          final_status: call.final_status,
          confidence_score: call.confidence_score,
        }))

      setOrders(ordersData)
    } catch (err) {
      console.error('Failed to fetch orders:', err)
    } finally {
      setLoading(false)
    }
  }

  const getFilteredOrders = () => {
    let filtered = [...orders]

    // Date filter
    if (dateFilter !== 'all') {
      const now = new Date()
      const filterDate = new Date()

      if (dateFilter === 'today') {
        filterDate.setHours(0, 0, 0, 0)
      } else if (dateFilter === 'week') {
        filterDate.setDate(now.getDate() - 7)
      } else if (dateFilter === 'month') {
        filterDate.setMonth(now.getMonth() - 1)
      }

      filtered = filtered.filter(order => new Date(order.created_at) >= filterDate)
    }

    // Delivery method filter
    if (deliveryFilter !== 'all') {
      filtered = filtered.filter(order => order.delivery_method === deliveryFilter)
    }

    return filtered
  }

  const filteredOrders = getFilteredOrders()

  // Calculate stats
  const totalRevenue = filteredOrders.reduce((sum, order) => sum + order.total_amount, 0)
  const averageOrder = filteredOrders.length > 0 ? totalRevenue / filteredOrders.length : 0
  const deliveryCount = filteredOrders.filter(o => o.delivery_method === 'delivery').length
  const pickupCount = filteredOrders.filter(o => o.delivery_method === 'pickup').length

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
        <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
        <p className="text-gray-600 mt-1">View and manage completed orders</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-sm text-gray-600">Total Orders</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{filteredOrders.length}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Total Revenue</p>
          <p className="text-3xl font-bold text-green-600 mt-1">{formatCurrency(totalRevenue)}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Average Order</p>
          <p className="text-3xl font-bold text-blue-600 mt-1">{formatCurrency(averageOrder)}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-600">Delivery / Pickup</p>
          <p className="text-3xl font-bold text-purple-600 mt-1">
            {deliveryCount} / {pickupCount}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="week">Last 7 Days</option>
          <option value="month">Last 30 Days</option>
        </select>
        <select
          value={deliveryFilter}
          onChange={(e) => setDeliveryFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="all">All Methods</option>
          <option value="delivery">Delivery Only</option>
          <option value="pickup">Pickup Only</option>
        </select>
      </div>

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <Card>
          <p className="text-center text-gray-500 py-12">
            No orders found. Orders will appear here when customers complete calls successfully.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredOrders.map(order => (
            <div
              key={order.call_sid}
              className="cursor-pointer"
              onClick={() => setSelectedOrder(order)}
            >
              <Card className="hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    {order.customer_name || order.customer_phone}
                  </h3>
                  <p className="text-sm text-gray-500">{formatDate(order.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold text-blue-600">
                    {formatCurrency(order.total_amount)}
                  </p>
                  <Badge variant={order.delivery_method === 'delivery' ? 'info' : 'default'}>
                    {order.delivery_method}
                  </Badge>
                </div>
              </div>

              <div className="space-y-2">
                {order.items.map((item, index) => (
                  <div key={index} className="flex justify-between text-sm">
                    <div className="flex-1">
                      <span className="font-medium">
                        {item.quantity}x {item.name}
                      </span>
                      {item.modifiers && item.modifiers.length > 0 && (
                        <p className="text-gray-500 text-xs ml-4">
                          + {item.modifiers.join(', ')}
                        </p>
                      )}
                    </div>
                    <span className="text-gray-600">{formatCurrency(item.price)}</span>
                  </div>
                ))}
              </div>

              {order.delivery_address && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <p className="text-sm text-gray-600">
                    <span className="font-medium">Delivery to:</span> {order.delivery_address}
                  </p>
                </div>
              )}
              </Card>
            </div>
          ))}
        </div>
      )}

      {/* Order Details Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title="Order Details"
        size="lg"
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Customer</p>
                <p className="font-medium">
                  {selectedOrder.customer_name || selectedOrder.customer_phone}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Phone</p>
                <p className="font-medium">{selectedOrder.customer_phone}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Order Date</p>
                <p className="font-medium">{formatDate(selectedOrder.created_at)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Delivery Method</p>
                <Badge variant={selectedOrder.delivery_method === 'delivery' ? 'info' : 'default'}>
                  {selectedOrder.delivery_method}
                </Badge>
              </div>
              {selectedOrder.delivery_address && (
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Delivery Address</p>
                  <p className="font-medium">{selectedOrder.delivery_address}</p>
                </div>
              )}
            </div>

            <div className="border-t border-gray-200 pt-4">
              <h3 className="font-semibold text-gray-900 mb-3">Order Items</h3>
              <div className="space-y-3">
                {selectedOrder.items.map((item, index) => (
                  <div key={index} className="flex justify-between">
                    <div className="flex-1">
                      <p className="font-medium">
                        {item.quantity}x {item.name}
                      </p>
                      {item.modifiers && item.modifiers.length > 0 && (
                        <p className="text-sm text-gray-500 ml-4">
                          + {item.modifiers.join(', ')}
                        </p>
                      )}
                    </div>
                    <p className="font-medium text-gray-900">{formatCurrency(item.price)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 flex justify-between items-center">
              <p className="text-lg font-semibold text-gray-900">Total</p>
              <p className="text-2xl font-bold text-blue-600">
                {formatCurrency(selectedOrder.total_amount)}
              </p>
            </div>

            <div className="border-t border-gray-200 pt-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">Confidence Score</span>
                <span className="font-medium">
                  {(selectedOrder.confidence_score * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
