import type { EChartsOption } from 'echarts'
import type { StatGroup } from '../types/mshd'

// Distinct yet refined palettes for all 3 charts
export const CATEGORY_COLORS: Record<string, string> = {
  '1': '#1E3A5F', // 震情 · 深岩蓝
  '2': '#B8423B', // 人员伤亡及失踪 · 深砖红
  '3': '#D48A1F', // 房屋破坏 · 琥珀金
  '4': '#1B7F79', // 生命线工程灾情 · 松石青
  '5': '#6C5B9E', // 次生灾害 · 靛岩紫
}

export const SOURCE_PALETTE = [
  '#1E3A5F', // 深岩蓝
  '#2E6B9E', // 钢海蓝
  '#1B7F79', // 松石青
  '#3F8A68', // 苔藓绿
  '#D48A1F', // 琥珀金
  '#C2593F', // 陶土赤
  '#6C5B9E', // 靛岩紫
  '#64748B', // 石板灰
] as const

export const CARRIER_PALETTE = [
  '#1E3A5F', // 文字 · 深岩蓝
  '#C2593F', // 图像 · 陶土赤
  '#D48A1F', // 音频 · 琥珀金
  '#1B7F79', // 视频 · 松石青
  '#6C5B9E', // 其他 · 靛岩紫
] as const

export const CARTO_MONO_FONT =
  '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export const CARTO_SANS_FONT =
  '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'

const DARK_TOOLTIP = {
  backgroundColor: '#0F172A',
  borderColor: '#334155',
  borderWidth: 1,
  borderRadius: 8,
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
    activeCode?: string
    labelWidth?: number
    colorMap?: Record<string, string>
    palette?: readonly string[]
  } = {},
): EChartsOption {
  const sorted = [...rows].sort((a, b) => a.count - b.count)
  const activeCode = options.activeCode || ''
  const palette = options.palette ?? SOURCE_PALETTE

  return {
    animationDuration: 260,
    animationDurationUpdate: 260,
    animationEasingUpdate: 'cubicOut',
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
        shadowStyle: { color: 'rgba(30, 58, 95, 0.05)' },
      },
      formatter: (params: unknown) => {
        const list = params as Array<{ name: string; value: number; data?: { code?: string } }>
        const item = list[0]
        if (!item) return ''
        const code = item.data?.code ?? ''
        const isSelected = Boolean(activeCode && activeCode === code)
        return `<div style="font-size:11px;color:#94A3B8;margin-bottom:2px">编码 <span style="font-family:${CARTO_MONO_FONT}">${code}</span></div>
          <div>${item.name}：<strong style="font-family:${CARTO_MONO_FONT}">${item.value}</strong> 条</div>
          <div style="font-size:11px;color:#CBD5E1;margin-top:3px">${isSelected ? '再次点击取消筛选' : '点击按此项筛选'}</div>`
      },
    },
    grid: {
      top: 8,
      right: 36,
      bottom: 20,
      left: 8,
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      minInterval: 1,
      axisLine: { show: true, lineStyle: { color: '#D5DCE4' } },
      axisTick: { show: false },
      splitLine: {
        lineStyle: {
          color: '#E2E8F0',
          type: 'dashed',
        },
      },
      axisLabel: {
        color: '#64748B',
        fontFamily: CARTO_MONO_FONT,
        fontSize: 11,
      },
    },
    yAxis: {
      type: 'category',
      data: sorted.map((r) => r.name),
      axisLine: { show: true, lineStyle: { color: '#D5DCE4' } },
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
          const rankIdx = sorted.length - 1 - idx
          const color = options.colorMap?.[r.code] ?? palette[rankIdx % palette.length]
          const isDimmed = Boolean(activeCode && activeCode !== r.code)
          return {
            value: r.count,
            code: r.code,
            itemStyle: {
              color,
              opacity: isDimmed ? 0.24 : 1,
              borderRadius: [0, 5, 5, 0],
            },
          }
        }),
        label: {
          show: true,
          position: 'right',
          color: '#334155',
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
    color: [...CARRIER_PALETTE],
    animationDuration: 260,
    animationDurationUpdate: 260,
    animationEasingUpdate: 'cubicOut',
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { name: string; value: number; percent: number; data?: { code?: string } }
        const code = p.data?.code ?? ''
        const isSelected = Boolean(active && active === code)
        return `<div style="font-size:11px;color:#94A3B8;margin-bottom:2px">载体码 <span style="font-family:${CARTO_MONO_FONT}">${code}</span></div>
          <div>${p.name}：<strong style="font-family:${CARTO_MONO_FONT}">${p.value}</strong> 条（${p.percent}%）</div>
          <div style="font-size:11px;color:#CBD5E1;margin-top:3px">${isSelected ? '再次点击取消筛选' : '点击按此载体筛选'}</div>`
      },
    },
    legend: {
      bottom: 2,
      icon: 'roundRect',
      itemWidth: 11,
      itemHeight: 11,
      itemGap: 14,
      textStyle: {
        color: '#475569',
        fontSize: 11.5,
        fontFamily: CARTO_SANS_FONT,
      },
    },
    series: [
      {
        type: 'pie',
        radius: ['48%', '71%'],
        center: ['50%', '43%'],
        cursor: 'pointer',
        avoidLabelOverlap: true,
        itemStyle: {
          borderColor: '#FFFFFF',
          borderWidth: 2.5,
          borderRadius: 6,
        },
        label: {
          show: true,
          formatter: '{b} {c}',
          fontSize: 11.5,
          fontFamily: CARTO_MONO_FONT,
          color: '#334155',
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
            color: CARRIER_PALETTE[i % CARRIER_PALETTE.length],
            opacity: active && active !== r.code ? 0.24 : 1,
          },
        })),
      },
    ],
  }
}
