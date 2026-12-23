require('@babel/register')({
  presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
  ignore: [/node_modules/],
  extensions: ['.js'],
  cache: false,
});

module.exports = require('./webpack.config.babel.js').default;
