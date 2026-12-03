import { createId } from '@/utils/id'
import { settingsStorage } from '@/utils/storage'

/** 本地备份最多保留的份数（超出后丢弃最旧的一份）。 */
export const MAX_BACKUPS = 5

export interface BackupEntry {
  id: string
  createdAt: number
  /** 快照 JSON 文本（与云端导出的文件内容一致）。 */
  snapshotText: string
}

/** 备份按账号隔离存储，避免不同用户在同一设备上互相看到对方数据。 */
function backupKey(userId: string): string {
  return `finance-online:backups:${userId}`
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
export async function readBackups(userId: string): Promise<BackupEntry[]> {
  const raw = await settingsStorage.get(backupKey(userId))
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

async function writeBackups(userId: string, entries: readonly BackupEntry[]): Promise<void> {
  await settingsStorage.set(backupKey(userId), JSON.stringify(entries))
}

/** 新建一份备份，返回更新后的列表。 */
export async function createBackup(userId: string, snapshotText: string): Promise<BackupEntry[]> {
  const existing = await readBackups(userId)
  const entry: BackupEntry = {
    id: createId('backup'),
    createdAt: Date.now(),
    snapshotText,
  }
  const next = mergeBackupEntries(existing, entry)
  await writeBackups(userId, next)
  return next
}

/** 删除指定备份，返回更新后的列表。 */
export async function removeBackup(userId: string, id: string): Promise<BackupEntry[]> {
  const existing = await readBackups(userId)
  const next = existing.filter((entry) => entry.id !== id)
  await writeBackups(userId, next)
  return next
}
