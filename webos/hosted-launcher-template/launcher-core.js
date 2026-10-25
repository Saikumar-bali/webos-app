var LauncherCore = (function () {
  var MESSAGES = {
    E01: 'Configuration is not an object.',
    E02: 'Configuration schema version is not supported.',
    E03: 'Configured URL is not valid.',
    E04: 'Configured URL is not HTTP or HTTPS.',
    E10: 'Configuration service did not respond in time.',
    E11: 'Configuration service returned an error.',
    E12: 'Configuration response is too large.'
  };

  var CACHE_KEY = 'launcher.lastGood';

  function parseUrl(value) {
    if (typeof value !== 'string') {
      return { code: 'E03' };
    }

    var target;
    try {
      target = new URL(value);
    } catch (error) {
      return { code: 'E03' };
    }

    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return { code: 'E04' };
    }

    return { url: target.href };
  }

  function validateConfig(config) {
    if (!config || typeof config !== 'object') {
      return { code: 'E01' };
    }

    if (config.schemaVersion !== 1) {
      return { code: 'E02' };
    }

    return parseUrl(config.websiteUrl);
  }

  function readCache(storage) {
    try {
      var raw = storage.getItem(CACHE_KEY);
      if (!raw) {
        return null;
      }

      var parsed = JSON.parse(raw);
      var checked = parseUrl(parsed && parsed.url);
      return checked.url ? { url: checked.url } : null;
    } catch (error) {
      return null;
    }
  }

  function writeCache(storage, url) {
    try {
      storage.setItem(CACHE_KEY, JSON.stringify({ url: url }));
    } catch (error) {
      // Storage is optional: without it the app still runs, it just cannot
      // survive an unreachable configuration service.
    }
  }

  return {
    validateConfig: validateConfig,
    readCache: readCache,
    writeCache: writeCache,
    MESSAGES: MESSAGES
  };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = LauncherCore;
}
