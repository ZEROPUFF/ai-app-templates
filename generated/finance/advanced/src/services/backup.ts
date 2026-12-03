import { BACKUP_KEY } from '@/constants/finance'
import { createId } from '@/utils/id'
import { settingsStorage } from '@/utils/storage'

/** 本地备份最多保留的份数（超出后丢弃最旧的一份）。 */
export const MAX_BACKUPS = 5

export interface BackupEntry {
  id: string
  createdAt: number
  /** 快照 JSON 文本（与导出的文件内容一致）。 */
  snapshotText: string
}

export function mergeBackupEntries(
  existing: readonly BackupEntry[],
  entry: BackupEntry,
  limit: number = MAX_BACKUPS,
): BackupEntry[] {
  return [entry, ...existing]
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, limit)
}

/** 读取本地备份列表（损坏的数据直接忽略，不阻塞页面）。 */
export async function readBackups(): Promise<BackupEntry[]> {
  const raw = await settingsStorage.get(BACKUP_KEY)
  if (!raw) {
    return []
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.filter((entry): entry is BackupEntry => {
      if (typeof entry !== 'object' || entry === null) {
        return false
      }
      const record = entry as Record<string, unknown>
      return (
        typeof record.id === 'string' &&
        typeof record.createdAt === 'number' &&
        typeof record.snapshotText === 'string'
      )
    })
  } catch {
    return []
  }
}

async function writeBackups(entries: readonly BackupEntry[]): Promise<void> {
  await settingsStorage.set(BACKUP_KEY, JSON.stringify(entries))
}

/** 新建一份备份，返回更新后的列表。 */
export async function createBackup(snapshotText: string): Promise<BackupEntry[]> {
  const existing = await readBackups()
  const entry: BackupEntry = {
    id: createId('backup'),
    createdAt: Date.now(),
    snapshotText,
  }
  const next = mergeBackupEntries(existing, entry)
  await writeBackups(next)
  return next
}

/** 删除指定备份，返回更新后的列表。 */
export async function removeBackup(id: string): Promise<BackupEntry[]> {
  const existing = await readBackups()
  const next = existing.filter((entry) => entry.id !== id)
  await writeBackups(next)
  return next
}
