'use client'

import React, { useState, useEffect } from 'react'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Modal from '@/components/ui/Modal'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import Toast from '@/components/ui/Toast'
import { useToast } from '@/hooks/useToast'
import api from '@/lib/api'

interface MenuItem {
  id: number
  name: string
  description?: string
  price: number
  category: string
  is_available: boolean
}

interface MenuFormData {
  name: string
  description: string
  price: string
  category: string
  is_available: boolean
}

export default function MenuPage() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const { toast, hideToast, success, error: showError } = useToast()

  const [formData, setFormData] = useState<MenuFormData>({
    name: '',
    description: '',
    price: '',
    category: '',
    is_available: true,
  })

  const categories = ['all', 'appetizer', 'main', 'dessert', 'beverage', 'side']

  useEffect(() => {
    fetchMenuItems()
  }, [])

  const fetchMenuItems = async () => {
    try {
      setLoading(true)
      const response = await api.get('/menu')
      setMenuItems(response.data.items || [])
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to load menu items')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenModal = (item?: MenuItem) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        name: item.name,
        description: item.description || '',
        price: item.price.toString(),
        category: item.category,
        is_available: item.is_available,
      })
    } else {
      setEditingItem(null)
      setFormData({
        name: '',
        description: '',
        price: '',
        category: 'main',
        is_available: true,
      })
    }
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingItem(null)
    setFormData({
      name: '',
      description: '',
      price: '',
      category: '',
      is_available: true,
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const payload = {
      name: formData.name,
      description: formData.description || undefined,
      price: parseFloat(formData.price),
      category: formData.category,
      is_available: formData.is_available,
    }

    try {
      if (editingItem) {
        await api.put(`/menu/${editingItem.id}`, payload)
        success('Menu item updated successfully')
      } else {
        await api.post('/menu', payload)
        success('Menu item created successfully')
      }
      handleCloseModal()
      fetchMenuItems()
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to save menu item')
    }
  }

  const handleDelete = async (item: MenuItem) => {
    if (!confirm(`Are you sure you want to delete "${item.name}"?`)) return

    try {
      await api.delete(`/menu/${item.id}`)
      success('Menu item deleted successfully')
      fetchMenuItems()
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to delete menu item')
    }
  }

  const handleToggleAvailability = async (item: MenuItem) => {
    try {
      await api.put(`/menu/${item.id}`, {
        ...item,
        is_available: !item.is_available,
      })
      success(`Item marked as ${!item.is_available ? 'available' : 'unavailable'}`)
      fetchMenuItems()
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to update availability')
    }
  }

  const filteredItems = selectedCategory === 'all'
    ? menuItems
    : menuItems.filter(item => item.category === selectedCategory)

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Menu Management</h1>
          <p className="text-gray-600 mt-1">Manage your restaurant menu items</p>
        </div>
        <Button onClick={() => handleOpenModal()}>
          Add Menu Item
        </Button>
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {categories.map(category => (
          <button
            key={category}
            onClick={() => setSelectedCategory(category)}
            className={`px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition-colors ${
              selectedCategory === category
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {category.charAt(0).toUpperCase() + category.slice(1)}
          </button>
        ))}
      </div>

      {/* Menu Items Grid */}
      {filteredItems.length === 0 ? (
        <Card>
          <p className="text-center text-gray-500 py-12">
            No menu items found. Click "Add Menu Item" to get started.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map(item => (
            <Card key={item.id}>
              <div className="flex justify-between items-start mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-lg font-semibold text-gray-900">{item.name}</h3>
                    <Badge variant={item.is_available ? 'success' : 'default'}>
                      {item.is_available ? 'Available' : 'Unavailable'}
                    </Badge>
                  </div>
                  <p className="text-sm text-gray-500">{item.category}</p>
                  {item.description && (
                    <p className="text-sm text-gray-600 mt-2">{item.description}</p>
                  )}
                </div>
                <p className="text-xl font-bold text-blue-600 ml-4">
                  ${item.price.toFixed(2)}
                </p>
              </div>
              <div className="flex gap-2 mt-4 pt-4 border-t border-gray-200">
                <Button size="sm" variant="secondary" onClick={() => handleOpenModal(item)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant={item.is_available ? 'secondary' : 'success'}
                  onClick={() => handleToggleAvailability(item)}
                >
                  {item.is_available ? 'Hide' : 'Show'}
                </Button>
                <Button size="sm" variant="danger" onClick={() => handleDelete(item)}>
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Item Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            placeholder="e.g., Margherita Pizza"
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={3}
              placeholder="Optional description"
            />
          </div>

          <Input
            label="Price"
            type="number"
            step="0.01"
            min="0"
            value={formData.price}
            onChange={(e) => setFormData({ ...formData, price: e.target.value })}
            required
            placeholder="0.00"
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Category
            </label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">Select category</option>
              {categories.filter(c => c !== 'all').map(category => (
                <option key={category} value={category}>
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_available"
              checked={formData.is_available}
              onChange={(e) => setFormData({ ...formData, is_available: e.target.checked })}
              className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
            />
            <label htmlFor="is_available" className="ml-2 text-sm text-gray-700">
              Available for ordering
            </label>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="submit" className="flex-1">
              {editingItem ? 'Update Item' : 'Create Item'}
            </Button>
            <Button type="button" variant="secondary" onClick={handleCloseModal} className="flex-1">
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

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
