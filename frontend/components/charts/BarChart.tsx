'use client'

import React from 'react'
import { Bar } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
)

interface BarChartProps {
  labels: string[]
  datasets: {
    label: string
    data: number[]
    backgroundColor?: string
    borderColor?: string
  }[]
  title?: string
  yAxisLabel?: string
  horizontal?: boolean
}

export default function BarChart({ labels, datasets, title, yAxisLabel, horizontal = false }: BarChartProps) {
  const data = {
    labels,
    datasets: datasets.map((dataset, index) => ({
      ...dataset,
      backgroundColor: dataset.backgroundColor || `rgba(59, 130, 246, ${0.8 - index * 0.2})`,
      borderColor: dataset.borderColor || 'rgb(59, 130, 246)',
      borderWidth: 1,
    })),
  }

  const options = {
    indexAxis: horizontal ? ('y' as const) : ('x' as const),
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: !!title,
        text: title,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        title: {
          display: !!yAxisLabel,
          text: yAxisLabel,
        },
      },
    },
  }

  return (
    <div className="w-full h-80">
      <Bar data={data} options={options} />
    </div>
  )
}
