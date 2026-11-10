import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// In-memory fallback for web or environments where hardware keystore is unavailable
const memoryStore = new Map<string, string>();

function sanitizeKey(key: string): string {
  // SecureStore keys only accept alphanumeric characters, '.', '-', and '_'
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export const safeStorage = {
  async getItem(key: string): Promise<string | null> {
    const cleanKey = sanitizeKey(key);
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          return localStorage.getItem(cleanKey);
        }
        return memoryStore.get(cleanKey) ?? null;
      }
      return await SecureStore.getItemAsync(cleanKey);
    } catch {
      return memoryStore.get(cleanKey) ?? null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const cleanKey = sanitizeKey(key);
    memoryStore.set(cleanKey, value);
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(cleanKey, value);
        }
        return;
      }
      await SecureStore.setItemAsync(cleanKey, value);
    } catch {
      // Memory fallback retains the value
    }
  },

  async removeItem(key: string): Promise<void> {
    const cleanKey = sanitizeKey(key);
    memoryStore.delete(cleanKey);
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(cleanKey);
        }
        return;
      }
      await SecureStore.deleteItemAsync(cleanKey);
    } catch {
      // Memory fallback clears the value
    }
  },
};
