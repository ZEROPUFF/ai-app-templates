import { describe, expect, it } from 'vitest'

import { MAX_BACKUPS, mergeBackupEntries, type BackupEntry } from '@/services/backup'

function entry(id: string, createdAt: number): BackupEntry {
  return { id, createdAt, snapshotText: '{"version":1}' }
}

describe('mergeBackupEntries', () => {
  it('按时间倒序保留最新备份', () => {
    const existing = [entry('a', 100), entry('b', 300)]
    const merged = mergeBackupEntries(existing, entry('c', 200))
    expect(merged.map((item) => item.id)).toEqual(['b', 'c', 'a'])
  })

  it('超过上限时丢弃最旧的备份', () => {
    const existing = [entry('1', 10), entry('2', 20), entry('3', 30), entry('4', 40), entry('5', 50)]
    const merged = mergeBackupEntries(existing, entry('6', 60))
    expect(merged).toHaveLength(MAX_BACKUPS)
    expect(merged[0]?.id).toBe('6')
    expect(merged.some((item) => item.id === '1')).toBe(false)
  })
})
