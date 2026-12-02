import { useEffect, useRef } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';
import type { TelemetryPoint } from '../types/classroom';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler,
  Legend,
);

interface TelemetryChartProps {
  history: TelemetryPoint[];
}

export function TelemetryChart({ history }: TelemetryChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    chartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels: history.map((p) => p.time),
        datasets: [
          {
            label: 'Suhu (°C)',
            data: history.map((p) => p.temp),
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.12)',
            borderWidth: 2,
            tension: 0.32,
            pointRadius: 0,
            fill: true,
            yAxisID: 'yTemp',
          },
          {
            label: 'Cahaya (Lux)',
            data: history.map((p) => p.lux),
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.08)',
            borderWidth: 2,
            tension: 0.32,
            pointRadius: 0,
            fill: false,
            yAxisID: 'yLux',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: true,
            labels: {
              color: '#cbd5e1',
              boxWidth: 12,
              font: { size: 11, family: 'Plus Jakarta Sans, sans-serif' },
            },
          },
          tooltip: {
            backgroundColor: '#0f172a',
            titleColor: '#f8fafc',
            bodyColor: '#cbd5e1',
            borderColor: 'rgba(255,255,255,0.12)',
            borderWidth: 1,
          },
        },
        scales: {
          x: {
            ticks: { color: '#64748b', maxTicksLimit: 6, font: { size: 10 } },
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
          },
          yTemp: {
            type: 'linear',
            position: 'left',
            min: 16,
            max: 36,
            ticks: { color: '#38bdf8', font: { size: 10 } },
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
          },
          yLux: {
            type: 'linear',
            position: 'right',
            min: 0,
            max: 1000,
            ticks: { color: '#f59e0b', font: { size: 10 } },
            grid: { drawOnChartArea: false },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.data.labels = history.map((p) => p.time);
    chart.data.datasets[0].data = history.map((p) => p.temp);
    chart.data.datasets[1].data = history.map((p) => p.lux);
    chart.update('none');
  }, [history]);

  return (
    <div className="relative h-36 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
