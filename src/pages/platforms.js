export const PRESET_PLATFORMS = [
  { value: 'tiktok', label: 'TikTok' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'x', label: 'X' },
  { value: 'facebook', label: 'Facebook' },
]

export const MAX_PLATFORMS = 10
export const MAX_PLATFORM_LENGTH = 30

export function platformLabel(value) {
  return PRESET_PLATFORMS.find((p) => p.value === value)?.label ?? value
}
