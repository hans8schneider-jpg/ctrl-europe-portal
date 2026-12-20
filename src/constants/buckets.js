const DEFAULT_TEAM_BUCKETS = [
  'Finance', 'Národní koordinátoři', 'Kancelář prezidenta',
  'PR a komunikace', 'Sociální sítě', 'Marketing', 'Technologie',
]

const DEFAULT_SPECIAL_BUCKETS = ['Předsednictvo']

const DEFAULT_BUCKET_AV_CLS = {
  'Finance': 'bg-[rgb(var(--ctrl-success)/0.15)] border border-[rgb(var(--ctrl-success)/0.31)] text-ctrl-success',
  'Národní koordinátoři': 'bg-[rgba(0,201,255,0.15)] border border-[rgba(0,201,255,0.31)] text-[#00c9ff]',
  'Kancelář prezidenta': 'bg-[rgb(var(--ctrl-warning)/0.15)] border border-[rgb(var(--ctrl-warning)/0.31)] text-[#ffb800]',
  'Marketing': 'bg-[rgba(255,107,53,0.15)] border border-[rgba(255,107,53,0.31)] text-[#ff6b35]',
  'Technologie': 'bg-[rgba(0,212,255,0.15)] border border-[rgba(0,212,255,0.31)] text-ctrl-info',
  'PR a komunikace': 'bg-[rgb(var(--ctrl-accent)/0.15)] border border-[rgb(var(--ctrl-accent)/0.31)] text-[#3b74ff]',
  'Sociální sítě': 'bg-[rgb(var(--ctrl-warning)/0.15)] border border-[rgb(var(--ctrl-warning)/0.31)] text-[#ffb800]',
  'Podcast': 'bg-[rgba(180,79,255,0.15)] border border-[rgba(180,79,255,0.31)] text-[#b44fff]',
  'Research': 'bg-[rgba(0,201,255,0.15)] border border-[rgba(0,201,255,0.31)] text-[#00c9ff]',
  'Grafika': 'bg-[rgba(255,107,53,0.15)] border border-[rgba(255,107,53,0.31)] text-[#ff6b35]',
  'Video': 'bg-[rgb(var(--ctrl-danger)/0.15)] border border-[rgb(var(--ctrl-danger)/0.31)] text-ctrl-danger',
  'Mezinárodní': 'bg-[rgb(var(--ctrl-success)/0.15)] border border-[rgb(var(--ctrl-success)/0.31)] text-ctrl-success',
  'Eventy': 'bg-[rgb(var(--ctrl-success)/0.15)] border border-[rgb(var(--ctrl-success)/0.31)] text-ctrl-success',
  'TikTok': 'bg-[rgba(37,244,238,0.15)] border border-[rgba(37,244,238,0.31)] text-[#25f4ee]',
  'Developeři': 'bg-[rgba(0,212,255,0.15)] border border-[rgba(0,212,255,0.31)] text-ctrl-info',
  'Rada zástupců': 'bg-[rgb(var(--ctrl-warning)/0.15)] border border-[rgb(var(--ctrl-warning)/0.31)] text-[#ffb800]',
  'Předsednictvo': 'bg-[rgba(180,79,255,0.15)] border border-[rgba(180,79,255,0.31)] text-[#b44fff]',
}

const DEFAULT_BUCKET_DOT_CLS = {
  'Finance': 'bg-[#00e5a0]',
  'Národní koordinátoři': 'bg-[#00c9ff]',
  'Kancelář prezidenta': 'bg-[#ffb800]',
  'Marketing': 'bg-[#ff6b35]',
  'Technologie': 'bg-[#00d4ff]',
  'PR a komunikace': 'bg-[#3b74ff]',
  'Sociální sítě': 'bg-[#ffb800]',
  'Podcast': 'bg-[#b44fff]',
  'Research': 'bg-[#00c9ff]',
  'Grafika': 'bg-[#ff6b35]',
  'Video': 'bg-[#ff3366]',
  'Mezinárodní': 'bg-[#00e5a0]',
  'Eventy': 'bg-[#00e5a0]',
  'TikTok': 'bg-[#25f4ee]',
  'Developeři': 'bg-[#00d4ff]',
  'Rada zástupců': 'bg-[#ffb800]',
  'Předsednictvo': 'bg-[#b44fff]',
}

const DEFAULT_BUCKET_MEMBER_AV_CLS = {
  'Finance': 'bg-[rgb(var(--ctrl-success)/0.13)] border border-[rgb(var(--ctrl-success)/0.27)] text-[#00e5a0]',
  'Národní koordinátoři': 'bg-[rgba(0,201,255,0.13)] border border-[rgba(0,201,255,0.27)] text-[#00c9ff]',
  'Kancelář prezidenta': 'bg-[rgb(var(--ctrl-warning)/0.13)] border border-[rgb(var(--ctrl-warning)/0.27)] text-[#ffb800]',
  'Marketing': 'bg-[rgba(255,107,53,0.13)] border border-[rgba(255,107,53,0.27)] text-[#ff6b35]',
  'Technologie': 'bg-[rgba(0,212,255,0.13)] border border-[rgba(0,212,255,0.27)] text-[#00d4ff]',
  'PR a komunikace': 'bg-[rgb(var(--ctrl-accent)/0.13)] border border-[rgb(var(--ctrl-accent)/0.27)] text-[#3b74ff]',
  'Sociální sítě': 'bg-[rgb(var(--ctrl-warning)/0.13)] border border-[rgb(var(--ctrl-warning)/0.27)] text-[#ffb800]',
  'Podcast': 'bg-[rgba(180,79,255,0.13)] border border-[rgba(180,79,255,0.27)] text-[#b44fff]',
  'Research': 'bg-[rgba(0,201,255,0.13)] border border-[rgba(0,201,255,0.27)] text-[#00c9ff]',
  'Grafika': 'bg-[rgba(255,107,53,0.13)] border border-[rgba(255,107,53,0.27)] text-[#ff6b35]',
  'Video': 'bg-[rgb(var(--ctrl-danger)/0.13)] border border-[rgb(var(--ctrl-danger)/0.27)] text-[#ff3366]',
  'Mezinárodní': 'bg-[rgb(var(--ctrl-success)/0.13)] border border-[rgb(var(--ctrl-success)/0.27)] text-[#00e5a0]',
  'Eventy': 'bg-[rgb(var(--ctrl-success)/0.13)] border border-[rgb(var(--ctrl-success)/0.27)] text-[#00e5a0]',
  'TikTok': 'bg-[rgba(37,244,238,0.13)] border border-[rgba(37,244,238,0.27)] text-[#25f4ee]',
  'Developeři': 'bg-[rgba(0,212,255,0.13)] border border-[rgba(0,212,255,0.27)] text-[#00d4ff]',
  'Rada zástupců': 'bg-[rgb(var(--ctrl-warning)/0.13)] border border-[rgb(var(--ctrl-warning)/0.27)] text-[#ffb800]',
  'Předsednictvo': 'bg-[rgba(180,79,255,0.13)] border border-[rgba(180,79,255,0.27)] text-[#b44fff]',
}

const DEFAULT_BUCKET_LEADER_RING_CLS = {
  'Finance': 'border-[#00e5a0] shadow-[0_0_0_1px_rgb(var(--ctrl-success)/0.45)]',
  'Národní koordinátoři': 'border-[#00c9ff] shadow-[0_0_0_1px_rgba(0,201,255,0.45)]',
  'Kancelář prezidenta': 'border-[#ffb800] shadow-[0_0_0_1px_rgb(var(--ctrl-warning)/0.5)]',
  'Marketing': 'border-[#ff6b35] shadow-[0_0_0_1px_rgba(255,107,53,0.55)]',
  'Technologie': 'border-[#00d4ff] shadow-[0_0_0_1px_rgba(0,212,255,0.45)]',
  'PR a komunikace': 'border-[#3b74ff] shadow-[0_0_0_1px_rgb(var(--ctrl-accent)/0.5)]',
  'Sociální sítě': 'border-[#ffb800] shadow-[0_0_0_1px_rgb(var(--ctrl-warning)/0.5)]',
  'Podcast': 'border-[#b44fff] shadow-[0_0_0_1px_rgba(180,79,255,0.5)]',
  'Research': 'border-[#00c9ff] shadow-[0_0_0_1px_rgba(0,201,255,0.5)]',
  'Grafika': 'border-[#ff6b35] shadow-[0_0_0_1px_rgba(255,107,53,0.55)]',
  'Video': 'border-[#ff3366] shadow-[0_0_0_1px_rgb(var(--ctrl-danger)/0.5)]',
  'Mezinárodní': 'border-[#00e5a0] shadow-[0_0_0_1px_rgb(var(--ctrl-success)/0.45)]',
  'Eventy': 'border-[#00e5a0] shadow-[0_0_0_1px_rgb(var(--ctrl-success)/0.45)]',
  'TikTok': 'border-[#25f4ee] shadow-[0_0_0_1px_rgba(37,244,238,0.45)]',
  'Developeři': 'border-[#00d4ff] shadow-[0_0_0_1px_rgba(0,212,255,0.45)]',
  'Rada zástupců': 'border-[#ffb800] shadow-[0_0_0_1px_rgb(var(--ctrl-warning)/0.5)]',
  'Předsednictvo': 'border-[#b44fff] shadow-[0_0_0_1px_rgba(180,79,255,0.5)]',
}

const DEFAULT_BUCKET_ORGAN_BADGE_CLS = {
  'Finance': 'bg-[rgb(var(--ctrl-success)/0.13)] text-[#00e5a0]',
  'Národní koordinátoři': 'bg-[rgba(0,201,255,0.13)] text-[#00c9ff]',
  'Kancelář prezidenta': 'bg-[rgb(var(--ctrl-warning)/0.13)] text-[#ffb800]',
  'Marketing': 'bg-[rgba(255,107,53,0.13)] text-[#ff6b35]',
  'Technologie': 'bg-[rgba(0,212,255,0.13)] text-[#00d4ff]',
  'PR a komunikace': 'bg-[rgb(var(--ctrl-accent)/0.13)] text-[#3b74ff]',
  'Sociální sítě': 'bg-[rgb(var(--ctrl-warning)/0.13)] text-[#ffb800]',
  'Podcast': 'bg-[rgba(180,79,255,0.13)] text-[#b44fff]',
  'Research': 'bg-[rgba(0,201,255,0.13)] text-[#00c9ff]',
  'Grafika': 'bg-[rgba(255,107,53,0.13)] text-[#ff6b35]',
  'Video': 'bg-[rgb(var(--ctrl-danger)/0.13)] text-[#ff3366]',
  'Mezinárodní': 'bg-[rgb(var(--ctrl-success)/0.13)] text-[#00e5a0]',
  'Eventy': 'bg-[rgb(var(--ctrl-success)/0.13)] text-[#00e5a0]',
  'TikTok': 'bg-[rgba(37,244,238,0.13)] text-[#25f4ee]',
  'Developeři': 'bg-[rgba(0,212,255,0.13)] text-[#00d4ff]',
  'Rada zástupců': 'bg-[rgb(var(--ctrl-warning)/0.13)] text-[#ffb800]',
  'Předsednictvo': 'bg-[rgba(180,79,255,0.13)] text-[#b44fff]',
}

const DEFAULT_BUCKET_STAT_TEXT_CLS = {
  'Finance': 'text-[#00e5a0]',
  'Národní koordinátoři': 'text-[#00c9ff]',
  'Kancelář prezidenta': 'text-[#ffb800]',
  'Marketing': 'text-[#ff6b35]',
  'Technologie': 'text-[#00d4ff]',
  'PR a komunikace': 'text-[#3b74ff]',
  'Sociální sítě': 'text-[#ffb800]',
  'Podcast': 'text-[#b44fff]',
  'Research': 'text-[#00c9ff]',
  'Grafika': 'text-[#ff6b35]',
  'Video': 'text-[#ff3366]',
  'Mezinárodní': 'text-[#00e5a0]',
  'Eventy': 'text-[#00e5a0]',
  'TikTok': 'text-[#25f4ee]',
  'Developeři': 'text-[#00d4ff]',
  'Rada zástupců': 'text-[#ffb800]',
  'Předsednictvo': 'text-[#b44fff]',
}

export const BUCKET_COLOR_PRESETS = [
  {
    id: 'blue',
    label: 'Modrá',
    av_cls: DEFAULT_BUCKET_AV_CLS['PR a komunikace'],
    dot_cls: DEFAULT_BUCKET_DOT_CLS['PR a komunikace'],
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS['PR a komunikace'],
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS['PR a komunikace'],
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS['PR a komunikace'],
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS['PR a komunikace'],
  },
  {
    id: 'green',
    label: 'Zelená',
    av_cls: DEFAULT_BUCKET_AV_CLS.Finance,
    dot_cls: DEFAULT_BUCKET_DOT_CLS.Finance,
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS.Finance,
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS.Finance,
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS.Finance,
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS.Finance,
  },
  {
    id: 'cyan',
    label: 'Azurová',
    av_cls: DEFAULT_BUCKET_AV_CLS['Národní koordinátoři'],
    dot_cls: DEFAULT_BUCKET_DOT_CLS['Národní koordinátoři'],
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS['Národní koordinátoři'],
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS['Národní koordinátoři'],
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS['Národní koordinátoři'],
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS['Národní koordinátoři'],
  },
  {
    id: 'amber',
    label: 'Žlutá',
    av_cls: DEFAULT_BUCKET_AV_CLS['Kancelář prezidenta'],
    dot_cls: DEFAULT_BUCKET_DOT_CLS['Kancelář prezidenta'],
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS['Kancelář prezidenta'],
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS['Kancelář prezidenta'],
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS['Kancelář prezidenta'],
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS['Kancelář prezidenta'],
  },
  {
    id: 'orange',
    label: 'Oranžová',
    av_cls: DEFAULT_BUCKET_AV_CLS.Marketing,
    dot_cls: DEFAULT_BUCKET_DOT_CLS.Marketing,
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS.Marketing,
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS.Marketing,
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS.Marketing,
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS.Marketing,
  },
  {
    id: 'purple',
    label: 'Fialová',
    av_cls: DEFAULT_BUCKET_AV_CLS.Podcast,
    dot_cls: DEFAULT_BUCKET_DOT_CLS.Podcast,
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS.Podcast,
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS.Podcast,
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS.Podcast,
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS.Podcast,
  },
  {
    id: 'pink',
    label: 'Růžová',
    av_cls: DEFAULT_BUCKET_AV_CLS.Video,
    dot_cls: DEFAULT_BUCKET_DOT_CLS.Video,
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS.Video,
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS.Video,
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS.Video,
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS.Video,
  },
  {
    id: 'teal',
    label: 'Tyrkysová',
    av_cls: DEFAULT_BUCKET_AV_CLS.TikTok,
    dot_cls: DEFAULT_BUCKET_DOT_CLS.TikTok,
    member_av_cls: DEFAULT_BUCKET_MEMBER_AV_CLS.TikTok,
    leader_ring_cls: DEFAULT_BUCKET_LEADER_RING_CLS.TikTok,
    organ_badge_cls: DEFAULT_BUCKET_ORGAN_BADGE_CLS.TikTok,
    stat_text_cls: DEFAULT_BUCKET_STAT_TEXT_CLS.TikTok,
  },
  {
    id: 'red',
    label: 'Červená',
    av_cls: 'bg-[rgba(255,59,48,0.15)] border border-[rgba(255,59,48,0.31)] text-[#ff3b30]',
    dot_cls: 'bg-[#ff3b30]',
    member_av_cls: 'bg-[rgba(255,59,48,0.13)] border border-[rgba(255,59,48,0.27)] text-[#ff3b30]',
    leader_ring_cls: 'border-[#ff3b30] shadow-[0_0_0_1px_rgba(255,59,48,0.5)]',
    organ_badge_cls: 'bg-[rgba(255,59,48,0.13)] text-[#ff3b30]',
    stat_text_cls: 'text-[#ff3b30]',
  },
  {
    id: 'lime',
    label: 'Limetková',
    av_cls: 'bg-[rgba(198,245,49,0.15)] border border-[rgba(198,245,49,0.31)] text-[#c6f531]',
    dot_cls: 'bg-[#c6f531]',
    member_av_cls: 'bg-[rgba(198,245,49,0.13)] border border-[rgba(198,245,49,0.27)] text-[#c6f531]',
    leader_ring_cls: 'border-[#c6f531] shadow-[0_0_0_1px_rgba(198,245,49,0.5)]',
    organ_badge_cls: 'bg-[rgba(198,245,49,0.13)] text-[#c6f531]',
    stat_text_cls: 'text-[#c6f531]',
  },
  {
    id: 'magenta',
    label: 'Purpurová',
    av_cls: 'bg-[rgba(255,45,149,0.15)] border border-[rgba(255,45,149,0.31)] text-[#ff2d95]',
    dot_cls: 'bg-[#ff2d95]',
    member_av_cls: 'bg-[rgba(255,45,149,0.13)] border border-[rgba(255,45,149,0.27)] text-[#ff2d95]',
    leader_ring_cls: 'border-[#ff2d95] shadow-[0_0_0_1px_rgba(255,45,149,0.5)]',
    organ_badge_cls: 'bg-[rgba(255,45,149,0.13)] text-[#ff2d95]',
    stat_text_cls: 'text-[#ff2d95]',
  },
  {
    id: 'bronze',
    label: 'Bronzová',
    av_cls: 'bg-[rgba(224,161,90,0.15)] border border-[rgba(224,161,90,0.31)] text-[#e0a15a]',
    dot_cls: 'bg-[#e0a15a]',
    member_av_cls: 'bg-[rgba(224,161,90,0.13)] border border-[rgba(224,161,90,0.27)] text-[#e0a15a]',
    leader_ring_cls: 'border-[#e0a15a] shadow-[0_0_0_1px_rgba(224,161,90,0.5)]',
    organ_badge_cls: 'bg-[rgba(224,161,90,0.13)] text-[#e0a15a]',
    stat_text_cls: 'text-[#e0a15a]',
  },
]

export let TEAM_BUCKETS = [...DEFAULT_TEAM_BUCKETS]
export let SPECIAL_BUCKETS = [...DEFAULT_SPECIAL_BUCKETS]
export let ALL_BUCKETS = [...TEAM_BUCKETS, ...SPECIAL_BUCKETS]
export let BUCKET_AV_CLS = { ...DEFAULT_BUCKET_AV_CLS }
export let BUCKET_DOT_CLS = { ...DEFAULT_BUCKET_DOT_CLS }
export let BUCKET_MEMBER_AV_CLS = { ...DEFAULT_BUCKET_MEMBER_AV_CLS }
export let BUCKET_LEADER_RING_CLS = { ...DEFAULT_BUCKET_LEADER_RING_CLS }
export let BUCKET_ORGAN_BADGE_CLS = { ...DEFAULT_BUCKET_ORGAN_BADGE_CLS }
export let BUCKET_STAT_TEXT_CLS = { ...DEFAULT_BUCKET_STAT_TEXT_CLS }

const asBucketName = (value) => (typeof value === 'string' ? value.trim() : '')

const normalizeBucketRow = (row) => {
  const name = asBucketName(row?.name)
  if (!name) return null
  return {
    name,
    kind: row?.kind === 'special' ? 'special' : 'team',
    sortOrder: Number.isFinite(Number(row?.sort_order)) ? Number(row.sort_order) : 9999,
    active: row?.is_active !== false,
    avCls: row?.av_cls || DEFAULT_BUCKET_AV_CLS[name],
    dotCls: row?.dot_cls || DEFAULT_BUCKET_DOT_CLS[name],
    memberAvCls: row?.member_av_cls || DEFAULT_BUCKET_MEMBER_AV_CLS[name],
    leaderRingCls: row?.leader_ring_cls || DEFAULT_BUCKET_LEADER_RING_CLS[name],
    organBadgeCls: row?.organ_badge_cls || DEFAULT_BUCKET_ORGAN_BADGE_CLS[name],
    statTextCls: row?.stat_text_cls || DEFAULT_BUCKET_STAT_TEXT_CLS[name],
  }
}

const applyNormalizedBuckets = (normalizedRows) => {
  TEAM_BUCKETS = normalizedRows.filter(r => r.kind === 'team').map(r => r.name)
  SPECIAL_BUCKETS = normalizedRows.filter(r => r.kind === 'special').map(r => r.name)
  ALL_BUCKETS = [...TEAM_BUCKETS, ...SPECIAL_BUCKETS]
  BUCKET_AV_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.avCls]).filter(([, v]) => !!v))
  BUCKET_DOT_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.dotCls]).filter(([, v]) => !!v))
  BUCKET_MEMBER_AV_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.memberAvCls]).filter(([, v]) => !!v))
  BUCKET_LEADER_RING_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.leaderRingCls]).filter(([, v]) => !!v))
  BUCKET_ORGAN_BADGE_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.organBadgeCls]).filter(([, v]) => !!v))
  BUCKET_STAT_TEXT_CLS = Object.fromEntries(normalizedRows.map(r => [r.name, r.statTextCls]).filter(([, v]) => !!v))
}

export const applyBucketRows = (rows) => {
  if (!Array.isArray(rows)) return
  const normalized = rows
    .map(normalizeBucketRow)
    .filter(Boolean)
    .filter(r => r.active)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'cs'))
  if (!normalized.length) return
  applyNormalizedBuckets(normalized)
}

export const bucketAvCls = (bucket) =>
  BUCKET_AV_CLS[bucket] || 'bg-[rgb(var(--ctrl-accent)/0.15)] border border-[rgb(var(--ctrl-accent)/0.31)] text-ctrl-accent'

export const bucketDotCls = (bucket) => BUCKET_DOT_CLS[bucket] || 'bg-ctrl-accent'
export const bucketBarCls = (bucket) => BUCKET_DOT_CLS[bucket] || 'bg-ctrl-accent'

export const bucketMemberAvCls = (bucket) =>
  BUCKET_MEMBER_AV_CLS[bucket] || 'bg-[rgb(var(--ctrl-accent)/0.13)] border border-[rgb(var(--ctrl-accent)/0.27)] text-ctrl-accent'

export const bucketLeaderRingCls = (bucket) =>
  BUCKET_LEADER_RING_CLS[bucket] || 'border-ctrl-accent shadow-[0_0_0_1px_rgb(var(--ctrl-accent)/0.5)]'

export const bucketOrganBadgeCls = (bucket) =>
  BUCKET_ORGAN_BADGE_CLS[bucket] || 'bg-[rgb(var(--ctrl-accent)/0.13)] text-ctrl-accent'

export const bucketStatTextCls = (bucket) => BUCKET_STAT_TEXT_CLS[bucket] || 'text-ctrl-accent'
