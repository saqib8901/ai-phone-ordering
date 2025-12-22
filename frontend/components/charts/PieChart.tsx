'use client'

import React from 'react'
import { Pie } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  Title,
} from 'chart.js'

ChartJS.register(ArcElement, Tooltip, Legend, Title)

interface PieChartProps {
  labels: string[]
  data: number[]
  title?: string
  colors?: string[]
}

export default function PieChart({ labels, data, title, colors }: PieChartProps) {
  const defaultColors = [
    'rgb(59, 130, 246)',
    'rgb(16, 185, 129)',
    'rgb(245, 158, 11)',
    'rgb(239, 68, 68)',
    'rgb(168, 85, 247)',
    'rgb(236, 72, 153)',
  ]

  const chartData = {
    labels,
    datasets: [
      {
        data,
        backgroundColor: colors || defaultColors,
        borderColor: 'white',
        borderWidth: 2,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right' as const,
      },
      title: {
        display: !!title,
        text: title,
      },
    },
  }

  return (
    <div className="w-full h-80">
      <Pie data={chartData} options={options} />
    </div>
  )
}
