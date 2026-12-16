const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Avoid tslib@1.x's ESM wrapper (tslib/modules/index.js) which tries to destructure
// tslib.default from CJS ../tslib.js and throws in Metro/Hermes web bundles.
const tslibEs6Path = path.join(path.dirname(require.resolve('tslib')), 'tslib.es6.js');
const prevResolveRequest = config.resolver?.resolveRequest;

config.resolver = {
  ...config.resolver,
  resolveRequest: (context, moduleName, platform) => {
    if (moduleName === 'tslib' || moduleName === 'tslib/modules/index.js') {
      return {
        filePath: tslibEs6Path,
        type: 'sourceFile',
      };
    }
    if (prevResolveRequest) {
      return prevResolveRequest(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
  },
};

module.exports = config;
