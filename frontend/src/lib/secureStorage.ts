import { ProviderConfig } from '../types';

const STORAGE_CIPHER_KEY = 'resume_killer_enc_config_v2';
const LEGACY_STORAGE_KEY = 'resume_killer_provider_config';

const DEFAULT_CONFIG: ProviderConfig = {
  provider: 'deepseek',
  apiKey: '',
  baseUrl: 'https://api.deepseek.com/v1',
  modelName: 'deepseek-chat',
};

// 派生客户端设备局部混淆因子（不上传云端，仅用于本地 LocalStorage 防明文探测）
const CLIENT_SALT = new Uint8Array([
  0x72, 0x65, 0x73, 0x75, 0x6d, 0x65, 0x5f, 0x6b,
  0x69, 0x6c, 0x6c, 0x65, 0x72, 0x5f, 0x6b, 0x65,
]);

async function getDerivedKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
    return null;
  }
  try {
    const rawKeyMaterial = new TextEncoder().encode(
      'rk_local_vault_' + (window.location.hostname || 'localhost')
    );
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      rawKeyMaterial,
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: CLIENT_SALT,
        iterations: 10000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } catch (err) {
    console.warn('[SecureStorage] CryptoKey derive failed, fallback to obfuscated storage', err);
    return null;
  }
}

// 辅助二进制转 Base64
function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// 辅助 Base64 转 Uint8Array
function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// AES-GCM 加密存储
export async function saveSecureConfig(cfg: ProviderConfig): Promise<void> {
  if (typeof window === 'undefined') return;
  const jsonStr = JSON.stringify(cfg);

  try {
    const key = await getDerivedKey();
    if (key && window.crypto && window.crypto.getRandomValues) {
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(jsonStr);
      const cipherBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoded
      );

      const payload = {
        algo: 'AES-GCM-256',
        iv: arrayBufferToBase64(iv),
        data: arrayBufferToBase64(cipherBuffer),
        timestamp: Date.now(),
      };
      localStorage.setItem(STORAGE_CIPHER_KEY, JSON.stringify(payload));
      // 成功安全加密后，清除旧版明文存储
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return;
    }
  } catch (e) {
    console.warn('[SecureStorage] Encrypt failed, using safe fallback', e);
  }

  // 基础兜底混淆存储（防纯肉眼直视）
  try {
    const b64 = window.btoa(encodeURIComponent(jsonStr));
    localStorage.setItem(STORAGE_CIPHER_KEY, JSON.stringify({ algo: 'base64', data: b64 }));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (err) {
    console.error('[SecureStorage] Fallback save failed', err);
  }
}

// 同步优先读取（保证应用挂载瞬间即可获得配置）
export function getStoredConfigSync(): ProviderConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;

  // 1. 先尝试读取旧版明文（如果存在则作为初始状态，稍后异步迁移）
  try {
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {}

  // 2. 检查是否有 fallback 格式
  try {
    const rawEnc = localStorage.getItem(STORAGE_CIPHER_KEY);
    if (rawEnc) {
      const parsed = JSON.parse(rawEnc);
      if (parsed.algo === 'base64' && parsed.data) {
        const decoded = decodeURIComponent(window.atob(parsed.data));
        return { ...DEFAULT_CONFIG, ...JSON.parse(decoded) };
      }
    }
  } catch {}

  return DEFAULT_CONFIG;
}

// 异步高强度解密读取
export async function getStoredConfigAsync(): Promise<ProviderConfig> {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;

  try {
    const rawEnc = localStorage.getItem(STORAGE_CIPHER_KEY);
    if (!rawEnc) {
      // 尝试旧版迁移
      const legacy = getStoredConfigSync();
      if (legacy.apiKey) {
        await saveSecureConfig(legacy);
      }
      return legacy;
    }

    const payload = JSON.parse(rawEnc);
    if (payload.algo === 'AES-GCM-256' && payload.iv && payload.data) {
      const key = await getDerivedKey();
      if (key && window.crypto && window.crypto.subtle) {
        const ivBytes = base64ToUint8Array(payload.iv);
        const dataBytes = base64ToUint8Array(payload.data);
        const decryptedBuffer = await window.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
          key,
          dataBytes.buffer as ArrayBuffer
        );
        const decodedStr = new TextDecoder().decode(decryptedBuffer);
        return { ...DEFAULT_CONFIG, ...JSON.parse(decodedStr) };
      }
    } else if (payload.algo === 'base64' && payload.data) {
      const decoded = decodeURIComponent(window.atob(payload.data));
      return { ...DEFAULT_CONFIG, ...JSON.parse(decoded) };
    }
  } catch (err) {
    console.warn('[SecureStorage] Decrypt error, falling back to sync', err);
  }

  return getStoredConfigSync();
}

// 清除安全配置
export function clearStoredConfig(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_CIPHER_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
}
