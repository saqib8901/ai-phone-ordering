import React from 'react'
import Card from '../ui/Card'
import Badge from '../ui/Badge'
import Button from '../ui/Button'

interface MenuItem {
  id: number
  name: string
  description?: string
  price: number
  category: string
  is_available: boolean
}

interface MenuItemCardProps {
  item: MenuItem
  onEdit: (item: MenuItem) => void
  onDelete: (item: MenuItem) => void
  onToggleAvailability: (item: MenuItem) => void
}

export default function MenuItemCard({ item, onEdit, onDelete, onToggleAvailability }: MenuItemCardProps) {
  return (
    <Card>
      <div className="flex justify-between items-start mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-semibold text-gray-900">{item.name}</h3>
            <Badge variant={item.is_available ? 'success' : 'default'}>
              {item.is_available ? 'Available' : 'Unavailable'}
            </Badge>
          </div>
          <p className="text-sm text-gray-500 mb-1">{item.category}</p>
          {item.description && (
            <p className="text-sm text-gray-600 mt-2">{item.description}</p>
          )}
        </div>
        <p className="text-xl font-bold text-blue-600 ml-4">
          ${item.price.toFixed(2)}
        </p>
      </div>
      <div className="flex gap-2 mt-4 pt-4 border-t border-gray-200">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onEdit(item)}
        >
          Edit
        </Button>
        <Button
          size="sm"
          variant={item.is_available ? 'secondary' : 'success'}
          onClick={() => onToggleAvailability(item)}
        >
          {item.is_available ? 'Mark Unavailable' : 'Mark Available'}
        </Button>
        <Button
          size="sm"
          variant="danger"
          onClick={() => onDelete(item)}
        >
          Delete
        </Button>
      </div>
    </Card>
  )
}
