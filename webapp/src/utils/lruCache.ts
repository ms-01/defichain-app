import * as log from './electronLogger';
import { LRUCache } from 'lru-cache';
class LruCache {
  private readonly cache: LRUCache<string, any>;

  constructor() {
    // setting ttl to 2 min
    this.cache = new LRUCache<string, any>({
      max: 50000,
      ttl: 1000 * 60 * 2,
    });
  }

  /**
   * @param key {string} of item with 'network' prefixed
   * @return {string | null}
   */
  public get(key: string): any {
    return this.cache.get(key);
  }

  /**
   * @param key {string} of item with 'network' prefixed
   * @param value {any} to set
   * @param ttl {number} TTL
   */
  put(key: string, value: any, ttl?: number): void {
    this.cache.set(key, value, { ttl });
  }

  public delete(key: string): void {
    this.cache.delete(key);
  }

  public deleteByPrefix(prefix: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  public clear(): void {
    log.info(`Clearing local cache!`);
    this.cache.clear();
  }
}

export default new LruCache();
