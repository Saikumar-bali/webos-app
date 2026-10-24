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

  function validateConfig(config) {
    if (!config || typeof config !== 'object') {
      return { code: 'E01' };
    }

    if (config.schemaVersion !== 1) {
      return { code: 'E02' };
    }

    if (typeof config.websiteUrl !== 'string') {
      return { code: 'E03' };
    }

    var target;
    try {
      target = new URL(config.websiteUrl);
    } catch (error) {
      return { code: 'E03' };
    }

    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return { code: 'E04' };
    }

    return { url: target.href };
  }

  return { validateConfig: validateConfig, MESSAGES: MESSAGES };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = LauncherCore;
}
