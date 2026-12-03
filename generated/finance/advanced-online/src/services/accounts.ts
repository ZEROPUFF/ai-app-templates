import type { Account, MoneyCents, Transaction, Transfer } from '@/types'

export interface AccountBalance {
  accountId: string
  /** 初始余额 + 收入 - 支出 + 转入 - 转出。 */
  balanceCents: MoneyCents
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  transferInCents: MoneyCents
  transferOutCents: MoneyCents
}

export interface AccountBalancesResult {
  balances: AccountBalance[]
  /** 所有账户余额之和（总资产）。 */
  totalCents: MoneyCents
}

/**
 * 账户余额计算：转账只影响转出 / 转入两端账户，绝不计入收入或支出。
 * 结果顺序与传入的 accounts 顺序一致。
 */
export function computeAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
): AccountBalancesResult {
  const map = new Map<string, AccountBalance>()
  for (const account of accounts) {
    map.set(account.id, {
      accountId: account.id,
      balanceCents: account.initialBalanceCents,
      incomeCents: 0,
      expenseCents: 0,
      transferInCents: 0,
      transferOutCents: 0,
    })
  }

  for (const transaction of transactions) {
    const balance = map.get(transaction.accountId)
    if (!balance) {
      continue
    }
    if (transaction.type === 'income') {
      balance.incomeCents += transaction.amountCents
      balance.balanceCents += transaction.amountCents
    } else {
      balance.expenseCents += transaction.amountCents
      balance.balanceCents -= transaction.amountCents
    }
  }

  for (const transfer of transfers) {
    const from = map.get(transfer.fromAccountId)
    if (from) {
      from.transferOutCents += transfer.amountCents
      from.balanceCents -= transfer.amountCents
    }
    const to = map.get(transfer.toAccountId)
    if (to) {
      to.transferInCents += transfer.amountCents
      to.balanceCents += transfer.amountCents
    }
  }

  const balances = accounts.map(
    (account) =>
      map.get(account.id) ?? {
        accountId: account.id,
        balanceCents: account.initialBalanceCents,
        incomeCents: 0,
        expenseCents: 0,
        transferInCents: 0,
        transferOutCents: 0,
      },
  )

  return {
    balances,
    totalCents: balances.reduce((sum, balance) => sum + balance.balanceCents, 0),
  }
}

/** 单个账户余额，未找到时按 0 处理。 */
export function balanceOfAccount(result: AccountBalancesResult, accountId: string): MoneyCents {
  return result.balances.find((balance) => balance.accountId === accountId)?.balanceCents ?? 0
}

/** 统计某个账户被多少条账单 / 转账引用（删除账户前的完整性校验）。 */
export function countAccountReferences(
  accountId: string,
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
): { transactions: number; transfers: number } {
  return {
    transactions: transactions.filter((transaction) => transaction.accountId === accountId).length,
    transfers: transfers.filter(
      (transfer) =>
        transfer.fromAccountId === accountId || transfer.toAccountId === accountId,
    ).length,
  }
}
