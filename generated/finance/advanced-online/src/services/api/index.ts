/** API 层统一出口。 */

export { ApiError, apiRequest, configureAuthBridge, errorMessage } from './client'
export { API_BASE_URL, isApiConfigured, isSecureApiUrl } from './config'
export { authApi } from './auth'
export {
  accountsApi,
  analyticsApi,
  backupApi,
  budgetsApi,
  categoriesApi,
  recurringApi,
  transactionsApi,
  transfersApi,
  type PageResult,
  type TransactionQuery,
} from './finance'
