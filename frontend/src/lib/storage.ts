import { ProviderConfig } from '../types';
import {
  saveSecureConfig,
  getStoredConfigSync,
  getStoredConfigAsync,
  clearStoredConfig,
} from './secureStorage';

export { saveSecureConfig, getStoredConfigAsync, clearStoredConfig };

// 兼容原同步调用接口
export function getStoredConfig(): ProviderConfig {
  return getStoredConfigSync();
}

export function saveStoredConfig(cfg: ProviderConfig): void {
  // 触发异步持久化加密落盘
  saveSecureConfig(cfg).catch(err => {
    console.error('Failed to securely save config', err);
  });
}
