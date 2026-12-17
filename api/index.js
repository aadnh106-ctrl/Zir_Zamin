const { handler } = require('../lib/server-core');

module.exports = function (req, res) {
  return handler(req, res);
};
