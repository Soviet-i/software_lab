import type { EChartsOption } from 'echarts'
import type { StatGroup } from '../types/mshd'

export const CARTO_PALETTE = [
  '#0F2942',
  '#B91C1C',
  '#D97706',
  '#0F766E',
  '#5B21B6',
] as const

export const CARTO_MONO_FONT =
  '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export const CARTO_SANS_FONT =
  '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'

const DARK_TOOLTIP = {
  backgroundColor: '#0F172A',
  borderColor: '#1E293B',
  borderWidth: 1,
  borderRadius: 2,
  padding: [8, 12] as [number, number],
  textStyle: {
    color: '#F8FAFC',
    fontSize: 12,
    fontFamily: CARTO_SANS_FONT,
  },
}

export function buildHorizontalBarOption(
  rows: StatGroup[],
  options: {
    barColor: string
    activeCode?: string
    usePalette?: boolean
    labelWidth?: number
  },
): EChartsOption {
  const sorted = [...rows].sort((a, b) => a.count - b.count)
  const activeCode = options.activeCode || ''

  return {
    color: [...CARTO_PALETTE],
    animationDuration: 260,
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
        shadowStyle: { color: 'rgba(15, 41, 66, 0.05)' },
      },
      formatter: (params: unknown) => {
        const list = params as Array<{ name: string; value: number; data?: { code?: string } }>
        const item = list[0]
        if (!item) return ''
        const code = item.data?.code ?? ''
        return `<div style="font-family:${CARTO_MONO_FONT};font-size:11px;color:#94A3B8;margin-bottom:2px">CODE ${code}</div>
          <div>${item.name}：<strong style="font-family:${CARTO_MONO_FONT}">${item.value}</strong> 条</div>
          <div style="font-size:11px;color:#CBD5E1;margin-top:3px">点击联动筛选条件</div>`
      },
    },
    grid: {
      top: 8,
      right: 38,
      bottom: 20,
      left: 8,
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      minInterval: 1,
      axisLine: { show: true, lineStyle: { color: '#CBD5E1' } },
      axisTick: { show: false },
      splitLine: {
        lineStyle: {
          color: '#E2E8F0',
          type: 'dashed',
        },
      },
      axisLabel: {
        color: '#475569',
        fontFamily: CARTO_MONO_FONT,
        fontSize: 11,
      },
    },
    yAxis: {
      type: 'category',
      data: sorted.map((r) => r.name),
      axisLine: { show: true, lineStyle: { color: '#CBD5E1' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#0F172A',
        fontFamily: CARTO_SANS_FONT,
        fontSize: 12,
        width: options.labelWidth ?? 116,
        overflow: 'truncate',
      },
    },
    series: [
      {
        type: 'bar',
        barWidth: 16,
        cursor: 'pointer',
        data: sorted.map((r, idx) => {
          const baseColor = options.usePalette
            ? CARTO_PALETTE[(sorted.length - 1 - idx) % CARTO_PALETTE.length]
            : options.barColor
          const isDimmed = Boolean(activeCode && activeCode !== r.code)
          return {
            value: r.count,
            code: r.code,
            itemStyle: {
              color: baseColor,
              opacity: isDimmed ? 0.28 : 1,
              borderRadius: [0, 2, 2, 0],
            },
          }
        }),
        label: {
          show: true,
          position: 'right',
          color: '#0F172A',
          fontFamily: CARTO_MONO_FONT,
          fontWeight: 600,
          fontSize: 11.5,
        },
      },
    ],
  }
}

export function buildCarrierDonutOption(
  rows: StatGroup[],
  activeCode?: string,
): EChartsOption {
  const active = activeCode || ''
  return {
    color: [...CARTO_PALETTE],
    animationDuration: 260,
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { name: string; value: number; percent: number; data?: { code?: string } }
        const code = p.data?.code ?? ''
        return `<div style="font-family:${CARTO_MONO_FONT};font-size:11px;color:#94A3B8;margin-bottom:2px">CARRIER ${code}</div>
          <div>${p.name}：<strong style="font-family:${CARTO_MONO_FONT}">${p.value}</strong> 条 (${p.percent}%)</div>
          <div style="font-size:11px;color:#CBD5E1;margin-top:3px">点击联动筛选条件</div>`
      },
    },
    legend: {
      bottom: 2,
      icon: 'rect',
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 12,
      textStyle: {
        color: '#475569',
        fontSize: 11.5,
        fontFamily: CARTO_SANS_FONT,
      },
    },
    series: [
      {
        type: 'pie',
        radius: ['48%', '70%'],
        center: ['50%', '43%'],
        cursor: 'pointer',
        avoidLabelOverlap: true,
        itemStyle: {
          borderColor: '#FFFFFF',
          borderWidth: 2,
          borderRadius: 2,
        },
        label: {
          show: true,
          formatter: '{b} {c}',
          fontSize: 11.5,
          fontFamily: CARTO_MONO_FONT,
          color: '#0F172A',
        },
        labelLine: {
          length: 10,
          length2: 8,
          lineStyle: { color: '#94A3B8' },
        },
        data: rows.map((r, i) => ({
          name: r.name,
          value: r.count,
          code: r.code,
          itemStyle: {
            color: CARTO_PALETTE[i % CARTO_PALETTE.length],
            opacity: active && active !== r.code ? 0.28 : 1,
          },
        })),
      },
    ],
  }
}
