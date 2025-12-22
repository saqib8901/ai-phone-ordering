import React from 'react'
import Card from '../ui/Card'
import Badge from '../ui/Badge'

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
  status?: string
}

interface OrderCardProps {
  order: Order
  onViewDetails?: (order: Order) => void
}

export default function OrderCard({ order, onViewDetails }: OrderCardProps) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return (
    <div className={onViewDetails ? 'cursor-pointer' : ''} onClick={() => onViewDetails?.(order)}>
      <Card className={onViewDetails ? 'hover:shadow-md transition-shadow' : ''}>
        <div className="flex justify-between items-start mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {order.customer_name || order.customer_phone}
            </h3>
            <p className="text-sm text-gray-500">{formatDate(order.created_at)}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-blue-600">${order.total_amount.toFixed(2)}</p>
            <Badge variant={order.delivery_method === 'delivery' ? 'info' : 'default'}>
              {order.delivery_method}
            </Badge>
          </div>
        </div>

        <div className="space-y-2">
          {order.items.map((item, index) => (
            <div key={index} className="flex justify-between text-sm">
              <div className="flex-1">
                <span className="font-medium">{item.quantity}x {item.name}</span>
                {item.modifiers && item.modifiers.length > 0 && (
                  <p className="text-gray-500 text-xs ml-4">+ {item.modifiers.join(', ')}</p>
                )}
              </div>
              <span className="text-gray-600">${item.price.toFixed(2)}</span>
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
  )
}
