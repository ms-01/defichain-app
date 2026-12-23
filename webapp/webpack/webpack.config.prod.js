import TerserJSPlugin from 'terser-webpack-plugin';

import * as plugins from './plugins';

export default {
  devtool: 'nosources-source-map',
  mode: 'production',
  output: {
    clean: {
      keep: /profile\.json$/,
    },
  },
  optimization: {
    minimize: true,
    minimizer: [new TerserJSPlugin({})],
  },
  plugins: [plugins.miniCssExtractPlugin],
  performance: {
    hints: false,
    maxEntrypointSize: 512000,
    maxAssetSize: 512000,
  },
};
