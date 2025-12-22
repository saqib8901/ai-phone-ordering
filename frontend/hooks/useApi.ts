'use client'

import { useState, useEffect } from 'react'
import api from '@/lib/api'

interface UseApiOptions {
  skip?: boolean
  onSuccess?: (data: any) => void
  onError?: (error: any) => void
}

export function useApi<T = any>(
  endpoint: string,
  options: UseApiOptions = {}
) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState<boolean>(!options.skip)
  const [error, setError] = useState<string | null>(null)

  const fetchData = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await api.get(endpoint)
      setData(response.data)
      options.onSuccess?.(response.data)
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || err.message || 'An error occurred'
      setError(errorMessage)
      options.onError?.(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!options.skip) {
      fetchData()
    }
  }, [endpoint, options.skip])

  const refetch = () => {
    fetchData()
  }

  return { data, loading, error, refetch }
}

export function useApiMutation<T = any>() {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const mutate = async (
    method: 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    payload?: any
  ) => {
    try {
      setLoading(true)
      setError(null)
      const response = await api({
        method,
        url: endpoint,
        data: payload,
      })
      setData(response.data)
      return response.data
    } catch (err: any) {
      const errorMessage = err.response?.data?.message || err.message || 'An error occurred'
      setError(errorMessage)
      throw err
    } finally {
      setLoading(false)
    }
  }

  return { data, loading, error, mutate }
}
