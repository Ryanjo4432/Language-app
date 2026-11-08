// Expo config plugin: build the Android native code with a newer CMake (its bundled ninja handles long Windows paths).
// Only active when the environment variable ANDROID_CMAKE_VERSION is set (e.g. 3.31.6), so cloud builds are unaffected.
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withCmakeVersion(config) {
  const version = process.env.ANDROID_CMAKE_VERSION;
  if (!version) return config;
  return withAppBuildGradle(config, (c) => {
    const src = c.modResults.contents;
    if (c.modResults.language !== 'groovy' || src.includes('// lexi-cmake-version')) return c;
    c.modResults.contents = src.replace(
      /android\s*\{/,
      `android {\n    // lexi-cmake-version\n    externalNativeBuild { cmake { version "${version}" } }`,
    );
    return c;
  });
};
